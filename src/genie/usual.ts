import { authenticate } from '../auth.js'
import type { DB } from '../db.js'
import type { Cart } from './client.js'

// One vote per order. Map insertion order breaks ties in favour of recent meals.
export async function usual(db: DB, token: string) {
  const user = await authenticate(db, token)
  const { rows } = await db.query(
    `SELECT quote FROM orders WHERE user_id=$1 AND cancelled_at IS NULL
     ORDER BY placed_at DESC, id DESC LIMIT 20`,
    [user.id],
  )
  const votes = new Map<string, { count: number; quantity: number; restaurant: string }>()
  for (const row of rows) {
    const quote: Cart = JSON.parse(String(row.quote))
    for (const item of quote.items) {
      const vote = votes.get(item.id)
      if (vote) vote.count++
      else votes.set(item.id, { count: 1, quantity: item.quantity, restaurant: item.restaurant_id })
    }
  }
  const best = [...votes].sort((a, b) => b[1].count - a[1].count)[0]
  if (best) return { id: best[0], ...best[1] }
}
