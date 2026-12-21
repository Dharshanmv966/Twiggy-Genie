import { randomUUID } from 'node:crypto'
import { Problem, type User } from './auth.js'
import { catalogue } from './catalogue.js'
import type { DB } from './db.js'

const states = ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED']
type OrderRow = {
  id: string
  placed_at: string
  step_seconds: number
  cancelled_at: string | null
  quote: string
  confirmation: string
}
type Preview = { quote: string; expires: string; prompted: number }

export function commerce(db: DB, user: User, clock = Date.now, stepSeconds = 60) {
  const owner = user.id
  const profile = user.profile
  function lines() {
    return db
      .prepare(
        `SELECT dish_id,quantity,restaurant_id FROM cart JOIN dishes ON dish_id=dishes.id
      WHERE user_id=? ORDER BY dish_id`,
      )
      .all(owner) as { dish_id: string; quantity: number; restaurant_id: string }[]
  }
  function cart() {
    const rows = lines()
    const restaurant_id = rows[0]?.restaurant_id ?? null
    const shop = restaurant_id ? catalogue(db, profile, { restaurant_id })[0] : undefined
    const items = rows.map((row) => {
      const item = shop?.dishes.find((d) => d.id === row.dish_id)
      if (!item)
        throw new Problem(
          'UNAVAILABLE',
          'Check opening status, budget, diet and allergen information. Remove unavailable dishes.',
        )
      return { ...item, quantity: row.quantity }
    })
    const total_paise = items.reduce((sum, i) => sum + i.quantity * i.price_paise, 0)
    if (total_paise > Math.round(profile.budget * 100))
      throw new Problem('BUDGET', 'Reduce quantity to meet your budget.')
    return {
      restaurant_id,
      items,
      total_paise,
      eta_minutes: Math.max(0, ...items.map((i) => i.eta_minutes)),
      constraints: profile,
      requires_second_ack: total_paise > 200000,
    }
  }
  const edit = db.transaction((dishId: string, quantity: number, add = false) => {
    const rows = lines()
    const line = rows.find((i) => i.dish_id === dishId)
    if (add) quantity += line?.quantity ?? 0
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 99)
      throw new Problem('QUANTITY', 'Choose 0 to 99.')
    if (quantity === 0) {
      if (!line) throw new Problem('MISSING', 'Choose an item already in your cart.', 404)
      db.prepare('DELETE FROM cart WHERE user_id=? AND dish_id=?').run(owner, dishId)
    } else {
      const dish = db.prepare('SELECT restaurant_id FROM dishes WHERE id=?').pluck().get(dishId)
      if (!dish) throw new Problem('DISH', 'Choose an existing dish.', 404)
      if (rows.length && rows[0].restaurant_id !== dish)
        throw new Problem('MIXED', 'Empty the cart before switching restaurants.')
      db.prepare('INSERT OR REPLACE INTO cart VALUES (?,?,?)').run(owner, dishId, quantity)
    }
    db.prepare('DELETE FROM previews WHERE user_id=?').run(owner)
    return cart()
  })
  const preview = db.transaction(() => {
    const quote = cart()
    if (!quote.items.length) throw new Problem('EMPTY', 'Add an item before previewing.')
    const confirmation_id = randomUUID()
    const expires = new Date(clock() + 600000).toISOString()
    db.prepare('INSERT OR REPLACE INTO previews(user_id,id,quote,expires) VALUES (?,?,?,?)').run(
      owner,
      confirmation_id,
      JSON.stringify(quote),
      expires,
    )
    return { ...quote, confirmation_id, expires }
  })
  function track(id: string) {
    const row = db.prepare('SELECT * FROM orders WHERE id=? AND user_id=?').get(id, owner) as
      OrderRow | undefined
    if (!row) throw new Problem('ORDER', 'Check your order ID.', 404)
    const elapsed = Math.max(0, clock() - Date.parse(row.placed_at))
    const status = row.cancelled_at
      ? 'CANCELLED'
      : states[Math.min(4, Math.floor(elapsed / (row.step_seconds * 1000)))]
    return {
      order_id: id,
      status,
      placed_at: row.placed_at,
      quote: JSON.parse(row.quote) as ReturnType<typeof cart>,
    }
  }
  function place(id: string, ack = false, key?: string) {
    const orderId = db
      .transaction(() => {
        if (key) {
          const previous = db
            .prepare('SELECT id,confirmation FROM orders WHERE user_id=? AND retry_key=?')
            .get(owner, key) as Pick<OrderRow, 'id' | 'confirmation'> | undefined
          if (previous) {
            if (previous.confirmation !== id) throw new Problem('RETRY', 'Choose a new idempotency key.')
            return previous.id
          }
        }
        const row = db.prepare('SELECT * FROM previews WHERE user_id=? AND id=?').get(owner, id) as
          Preview | undefined
        if (!row || Date.parse(row.expires) <= clock() || JSON.stringify(cart()) !== row.quote)
          throw new Problem('PREVIEW', 'Preview the current cart and confirm again.', 409)
        if (JSON.parse(row.quote).requires_second_ack && (!row.prompted || !ack)) {
          if (ack && !row.prompted)
            throw new Problem('EARLY_ACK', 'Confirm the initial preview first.', 409)
          db.prepare('UPDATE previews SET prompted=1 WHERE user_id=?').run(owner)
          return null
        }
        const order = randomUUID()
        db.prepare('INSERT INTO orders VALUES (?,?,?,?,?,NULL,?,?)').run(
          order,
          owner,
          row.quote,
          new Date(clock()).toISOString(),
          stepSeconds,
          id,
          key ?? null,
        )
        db.prepare('DELETE FROM previews WHERE user_id=?').run(owner)
        db.prepare('DELETE FROM cart WHERE user_id=?').run(owner)
        return order
      })
      .immediate()
    // Commit the prompt before returning an error so a new request can acknowledge it.
    if (!orderId) throw new Problem('SECOND_ACK', 'Ask again for explicit approval above ₹2,000.', 409)
    return track(orderId)
  }
  const cancel = db.transaction((id: string) => {
    if (!['PLACED', 'ACCEPTED'].includes(track(id).status))
      throw new Problem('TOO_LATE', 'Only PLACED or ACCEPTED orders can be cancelled.', 409)
    db.prepare('UPDATE orders SET cancelled_at=? WHERE user_id=? AND id=?').run(
      new Date(clock()).toISOString(),
      owner,
      id,
    )
    return track(id)
  })
  const clear = db.transaction(() => {
    db.prepare('DELETE FROM cart WHERE user_id=?').run(owner)
    db.prepare('DELETE FROM previews WHERE user_id=?').run(owner)
    return cart()
  })
  return { cart, edit, clear, preview, place, track, cancel }
}
