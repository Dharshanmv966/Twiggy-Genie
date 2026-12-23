import type { z } from 'zod'
import { randomUUID } from 'node:crypto'
import { Problem, type User } from './auth.js'
import { catalogue, eligible, type filters } from './catalogue.js'
import type { DB, SQL } from './db.js'

export const states = ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'] as const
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
  // Lock one user's row across all cart and checkout mutations, even on different instances.
  function change<T>(fn: (tx: SQL) => Promise<T>) {
    return db.transaction(async (tx) => {
      await tx.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [owner])
      return fn(tx)
    })
  }
  async function lines(db: SQL) {
    return (
      await db.query(
        `SELECT dish_id,quantity,restaurant_id FROM cart JOIN dishes ON dish_id=dishes.id
      WHERE user_id=$1 ORDER BY dish_id`,
        [owner],
      )
    ).rows as { dish_id: string; quantity: number; restaurant_id: string }[]
  }
  async function cart(tx: SQL = db) {
    const rows = await lines(tx)
    const restaurant_id = rows.at(0)?.restaurant_id ?? null
    const shop = restaurant_id ? (await catalogue(tx, profile, { restaurant_id }))[0] : undefined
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
  const edit = (
    dishId: string,
    quantity: number,
    add = false,
    replace?: string,
    limits?: z.infer<typeof filters>,
  ) =>
    change(async (tx) => {
      const rows = await lines(tx)
      const line = rows.find((i) => i.dish_id === dishId)
      if (replace) {
        if (!rows.some((i) => i.dish_id === replace) || line || quantity === 0)
          throw new Problem('MISSING', 'Choose a current item and a different replacement.')
        await tx.query('DELETE FROM cart WHERE user_id=$1 AND dish_id=$2', [owner, replace])
      }
      if (add) quantity += line?.quantity ?? 0
      if (!Number.isInteger(quantity) || quantity < 0 || quantity > 99)
        throw new Problem('QUANTITY', 'Choose 0 to 99.')
      if (quantity === 0) {
        if (!line) throw new Problem('MISSING', 'Choose an item already in your cart.', 404)
        await tx.query('DELETE FROM cart WHERE user_id=$1 AND dish_id=$2', [owner, dishId])
      } else {
        const dish = (await tx.query('SELECT restaurant_id FROM dishes WHERE id=$1', [dishId])).rows[0]
          ?.restaurant_id
        if (!dish) throw new Problem('DISH', 'Choose an existing dish.', 404)
        if (rows.length && rows[0].restaurant_id !== dish)
          throw new Problem('MIXED', 'Empty the cart before switching restaurants.')
        await tx.query(
          'INSERT INTO cart VALUES ($1,$2,$3) ON CONFLICT(user_id,dish_id) DO UPDATE SET quantity=excluded.quantity',
          [owner, dishId, quantity],
        )
      }
      await tx.query('DELETE FROM previews WHERE user_id=$1', [owner])
      const updated = await cart(tx)
      if (limits && quantity > 0) {
        if (limits.max_price !== undefined && updated.total_paise > Math.round(limits.max_price * 100))
          throw new Problem('BUDGET', 'That quantity exceeds your requested budget.')
        if (
          updated.eta_minutes > (limits.max_eta ?? Infinity) ||
          updated.items.some(
            (item) =>
              !eligible(item, { diet: limits.diet ?? 'nonveg', allergens: limits.allergens ?? [] }),
          )
        )
          throw new Problem('UNAVAILABLE', 'The cart conflicts with your delivery or dietary limits.')
      }
      return updated
    })
  const preview = () =>
    change(async (tx) => {
      const quote = await cart(tx)
      if (!quote.items.length) throw new Problem('EMPTY', 'Add an item before previewing.')
      const confirmation_id = randomUUID()
      const expires = new Date(clock() + 600000).toISOString()
      await tx.query(
        'INSERT INTO previews(user_id,id,quote,expires) VALUES ($1,$2,$3,$4) ON CONFLICT(user_id) DO UPDATE SET id=excluded.id,quote=excluded.quote,expires=excluded.expires,prompted=0',
        [owner, confirmation_id, JSON.stringify(quote), expires],
      )
      return { ...quote, confirmation_id, expires }
    })
  async function track(id: string, tx: SQL = db) {
    const row = (await tx.query('SELECT * FROM orders WHERE id=$1 AND user_id=$2', [id, owner]))
      .rows[0] as OrderRow | undefined
    if (!row) throw new Problem('ORDER', 'Check your order ID.', 404)
    const elapsed = Math.max(0, clock() - Date.parse(row.placed_at))
    const status: (typeof states)[number] | 'CANCELLED' = row.cancelled_at
      ? 'CANCELLED'
      : states[Math.min(4, Math.floor(elapsed / (row.step_seconds * 1000)))]
    return {
      order_id: id,
      status,
      placed_at: row.placed_at,
      quote: JSON.parse(row.quote) as Awaited<ReturnType<typeof cart>>,
    } as const
  }
  async function place(id: string, ack = false, key?: string) {
    const orderId = await change(async (tx) => {
      if (key) {
        const previous = (
          await tx.query('SELECT id,confirmation FROM orders WHERE user_id=$1 AND retry_key=$2', [
            owner,
            key,
          ])
        ).rows[0] as Pick<OrderRow, 'id' | 'confirmation'> | undefined
        if (previous) {
          if (previous.confirmation !== id) throw new Problem('RETRY', 'Choose a new idempotency key.')
          return previous.id
        }
      }
      const row = (await tx.query('SELECT * FROM previews WHERE user_id=$1 AND id=$2', [owner, id]))
        .rows[0] as Preview | undefined
      if (!row || Date.parse(row.expires) <= clock() || JSON.stringify(await cart(tx)) !== row.quote)
        throw new Problem('PREVIEW', 'Preview the current cart and confirm again.', 409)
      if (JSON.parse(row.quote).requires_second_ack && (!row.prompted || !ack)) {
        if (ack && !row.prompted)
          throw new Problem('EARLY_ACK', 'Confirm the initial preview first.', 409)
        await tx.query('UPDATE previews SET prompted=1 WHERE user_id=$1', [owner])
        return null
      }
      const order = randomUUID()
      await tx.query('INSERT INTO orders VALUES ($1,$2,$3,$4,$5,NULL,$6,$7)', [
        order,
        owner,
        row.quote,
        new Date(clock()).toISOString(),
        stepSeconds,
        id,
        key ?? null,
      ])
      await tx.query('DELETE FROM previews WHERE user_id=$1', [owner])
      await tx.query('DELETE FROM cart WHERE user_id=$1', [owner])
      return order
    })

    // Commit the prompt before returning an error so a new request can acknowledge it.
    if (!orderId) throw new Problem('SECOND_ACK', 'Ask again for explicit approval above ₹2,000.', 409)
    return track(orderId)
  }
  const cancel = (id: string) =>
    change(async (tx) => {
      if (!['PLACED', 'ACCEPTED'].includes((await track(id, tx)).status))
        throw new Problem('TOO_LATE', 'Only PLACED or ACCEPTED orders can be cancelled.', 409)
      await tx.query('UPDATE orders SET cancelled_at=$1 WHERE user_id=$2 AND id=$3', [
        new Date(clock()).toISOString(),
        owner,
        id,
      ])
      return track(id, tx)
    })
  const clear = () =>
    change(async (tx) => {
      await tx.query('DELETE FROM cart WHERE user_id=$1', [owner])
      await tx.query('DELETE FROM previews WHERE user_id=$1', [owner])
      return cart(tx)
    })
  return { cart, edit, clear, preview, place, track, cancel }
}
