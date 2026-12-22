import { expect, test, beforeEach, afterEach } from 'vitest'
import { openDatabase } from './database.js'
import { eligible, travel, catalogue } from '../src/catalogue.js'
import { commerce } from '../src/commerce.js'
import { createUser, authenticate } from '../src/auth.js'

let db: import('../src/db.js').DB
let now = Date.now()
const profile: import('../src/auth.js').Profile = {
  diet: 'veg' as const,
  city: 'Bengaluru',
  allergens: ['gluten'],
  budget: 5000,
}
async function service() {
  const user = await authenticate(db, await createUser(db, profile))
  return commerce(db, user, () => now, 60)
}
beforeEach(async () => {
  db = await openDatabase()
})
afterEach(async () => await db.close())

test('diet matrix and unknown data', async () => {
  const veg = { veg_type: 'veg', jain_friendly: false, allergens: [] }
  const egg = { ...veg, veg_type: 'egg', allergens: ['egg'] }
  expect(eligible(veg, profile)).toBe(true)
  expect(eligible(egg, profile)).toBe(false)
  expect(eligible(egg, { ...profile, diet: 'eggetarian' })).toBe(true)
  expect(eligible({ ...veg, veg_type: 'nonveg' }, { ...profile, diet: 'eggetarian' })).toBe(false)
  expect(eligible({ ...veg, veg_type: 'nonveg' }, { ...profile, diet: 'nonveg' })).toBe(true)
  expect(eligible(veg, { ...profile, diet: 'jain' })).toBe(false)
  expect(eligible({ ...veg, jain_friendly: true }, { ...profile, diet: 'jain' })).toBe(true)
  for (const allergens of [null, undefined, 'gluten', ['gluten'], [5], ['invalid']])
    expect(eligible({ ...veg, allergens }, profile)).toBe(false)
  expect(eligible({ ...veg, veg_type: undefined }, profile)).toBe(false)
})
test('distance, filters and budget', async () => {
  expect(travel({ lat: 0, lng: 0 }, { lat: 0, lng: 0.01 })).toBe(4)
  const rows = await catalogue(db, profile, {
    restaurant_id: 'R001',
    max_price: 343,
    min_rating: 4.7,
    cuisine: 'South Indian',
  })
  const item = rows[0].dishes.find((d) => d.id === 'D0001')!
  expect(item.eta_minutes).toBeGreaterThan(10)
  expect(rows[0].dishes.some((d) => ['D0002', 'D0003'].includes(d.id))).toBe(false)
  expect(await catalogue(db, profile, { max_eta: 1 })).toEqual([])
  expect(await catalogue(db, profile, { max_price: 91 })).toEqual([])
  expect(await catalogue(db, profile, { min_rating: 5 })).toEqual([])
  expect(await catalogue(db, profile, { city: 'Pune' })).toEqual([])
  await expect((await service()).edit('D0001', 15)).rejects.toThrow(/budget/i)
})
test('ownership, edits, expiry, retry and cancellation', async () => {
  const a = await service(),
    b = await service()
  expect((await a.edit('D0001', 2)).total_paise).toBe(68600)
  expect((await b.cart()).items).toEqual([])
  await expect(b.edit('D0001', 0)).rejects.toThrow()
  await expect(a.edit('D0003', 1)).rejects.toThrow()
  await expect(a.edit('D0002', 1)).rejects.toThrow()
  const first = (await a.preview()).confirmation_id
  await expect(b.place(first)).rejects.toThrow()
  await a.edit('D0001', 1)
  await a.edit('D0001', 2)
  await expect(a.place(first)).rejects.toThrow()
  const second = (await a.preview()).confirmation_id
  now += 600000
  await expect(a.place(second)).rejects.toThrow()
  await expect(a.place('')).rejects.toThrow()
  const id = (await a.preview()).confirmation_id
  const placed = await a.place(id, false, 'retry')
  expect(placed.status).toBe('PLACED')
  expect((await a.place(id, false, 'retry')).order_id).toBe(placed.order_id)
  await expect(a.place(id)).rejects.toThrow()
  await expect(b.track(placed.order_id)).rejects.toThrow()
  await expect(b.cancel(placed.order_id)).rejects.toThrow()
  now += 60000
  expect((await a.track(placed.order_id)).status).toBe('ACCEPTED')
  expect((await a.cancel(placed.order_id)).status).toBe('CANCELLED')
  now += 600000
  expect((await a.track(placed.order_id)).status).toBe('CANCELLED')
})
test('large orders require two steps and advance by elapsed time', async () => {
  const a = await service()
  await a.edit('D0001', 6)
  const quote = await a.preview()
  expect(quote.requires_second_ack).toBe(true)
  await expect(a.place(quote.confirmation_id, true)).rejects.toThrow(/initial/)
  await expect(a.place(quote.confirmation_id, true)).rejects.toThrow(/initial/)
  await expect(a.place(quote.confirmation_id)).rejects.toThrow(/again/i)
  const order = await a.place(quote.confirmation_id, true)
  for (const state of ['ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED']) {
    now += 60000
    expect((await a.track(order.order_id)).status).toBe(state)
    if (state !== 'ACCEPTED') await expect(a.cancel(order.order_id)).rejects.toThrow()
  }
})
test('recheck price and restaurant availability', async () => {
  const a = await service()
  await a.edit('D0001', 1)
  const id = (await a.preview()).confirmation_id
  await db.query("UPDATE dishes SET price_paise=1000 WHERE id='D0001'")
  await expect(a.place(id)).rejects.toThrow()
  const next = (await a.preview()).confirmation_id
  await db.query(
    "UPDATE restaurants SET details=jsonb_set(details::jsonb,'{is_open}','false')::text WHERE id='R001'",
  )
  await expect(a.place(next)).rejects.toThrow()
  await expect(a.edit('D0001', 2)).rejects.toThrow()
  expect(await catalogue(db, profile, { restaurant_id: 'R001' })).toEqual([])
  expect((await a.edit('D0001', 0)).items).toEqual([])
})

test('cart rejects other restaurants and enforces exact high-value boundary', async () => {
  const a = await service()
  const other = (await catalogue(db, profile)).find((r) => r.id !== 'R001')!
  await db.query("UPDATE dishes SET price_paise=200000 WHERE id='D0001'")
  await a.edit('D0001', 1)
  await expect(a.edit(other.dishes[0].id, 1)).rejects.toThrow(/switching/)
  expect((await a.preview()).requires_second_ack).toBe(false)
  await db.query("UPDATE dishes SET price_paise=200001 WHERE id='D0001'")
  expect((await a.preview()).requires_second_ack).toBe(true)
  expect((await a.clear()).total_paise).toBe(0)
  await expect(a.preview()).rejects.toThrow()
})

test('repeated seed preserves a preview and simultaneous placement consumes it once', async () => {
  const a = await service()
  await a.edit('D0001', 1)
  const { confirmation_id } = await a.preview()
  const { seed } = await import('../scripts/migrate.js')
  await seed(db)
  const attempts = await Promise.allSettled([a.place(confirmation_id), a.place(confirmation_id)])
  expect(attempts.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
  expect((await db.query('SELECT id FROM orders')).rows).toHaveLength(1)
})
