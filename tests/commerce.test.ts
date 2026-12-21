import { expect, test, beforeEach, afterEach } from 'vitest'
import { openDatabase, type DB } from '../src/db.js'
import { eligible, travel, catalogue } from '../src/catalogue.js'
import { commerce } from '../src/commerce.js'
import { createUser, authenticate } from '../src/auth.js'

let db: DB
let now = Date.now()
const profile: import('../src/auth.js').Profile = {
  diet: 'veg' as const,
  city: 'Bengaluru',
  allergens: ['gluten'],
  budget: 5000,
}
function service() {
  const user = authenticate(db, createUser(db, profile))
  return commerce(db, user, () => now, 60)
}
beforeEach(() => {
  db = openDatabase(':memory:')
})
afterEach(() => db.close())

test('diet matrix and unknown data', () => {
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
test('distance, filters and budget', () => {
  expect(travel({ lat: 0, lng: 0 }, { lat: 0, lng: 0.01 })).toBe(4)
  const rows = catalogue(db, profile, {
    restaurant_id: 'R001',
    max_price: 343,
    min_rating: 4.7,
    cuisine: 'South Indian',
  })
  const item = rows[0].dishes.find((d) => d.id === 'D0001')!
  expect(item.eta_minutes).toBeGreaterThan(10)
  expect(rows[0].dishes.some((d) => ['D0002', 'D0003'].includes(d.id))).toBe(false)
  expect(catalogue(db, profile, { max_eta: 1 })).toEqual([])
  expect(catalogue(db, profile, { max_price: 91 })).toEqual([])
  expect(catalogue(db, profile, { min_rating: 5 })).toEqual([])
  expect(catalogue(db, profile, { city: 'Pune' })).toEqual([])
  expect(() => service().edit('D0001', 15)).toThrow(/budget/i)
})
test('ownership, edits, expiry, retry and cancellation', () => {
  const a = service(),
    b = service()
  expect(a.edit('D0001', 2).total_paise).toBe(68600)
  expect(b.cart().items).toEqual([])
  expect(() => b.edit('D0001', 0)).toThrow()
  expect(() => a.edit('D0003', 1)).toThrow()
  expect(() => a.edit('D0002', 1)).toThrow()
  const first = a.preview().confirmation_id
  expect(() => b.place(first)).toThrow()
  a.edit('D0001', 1)
  a.edit('D0001', 2)
  expect(() => a.place(first)).toThrow()
  const second = a.preview().confirmation_id
  now += 600000
  expect(() => a.place(second)).toThrow()
  expect(() => a.place('')).toThrow()
  const id = a.preview().confirmation_id
  const placed = a.place(id, false, 'retry')
  expect(placed.status).toBe('PLACED')
  expect(a.place(id, false, 'retry').order_id).toBe(placed.order_id)
  expect(() => a.place(id)).toThrow()
  expect(() => b.track(placed.order_id)).toThrow()
  expect(() => b.cancel(placed.order_id)).toThrow()
  now += 60000
  expect(a.track(placed.order_id).status).toBe('ACCEPTED')
  expect(a.cancel(placed.order_id).status).toBe('CANCELLED')
  now += 600000
  expect(a.track(placed.order_id).status).toBe('CANCELLED')
})
test('large orders require two steps and advance by elapsed time', () => {
  const a = service()
  a.edit('D0001', 6)
  const quote = a.preview()
  expect(quote.requires_second_ack).toBe(true)
  expect(() => a.place(quote.confirmation_id, true)).toThrow(/initial/)
  expect(() => a.place(quote.confirmation_id, true)).toThrow(/initial/)
  expect(() => a.place(quote.confirmation_id)).toThrow(/again/i)
  const order = a.place(quote.confirmation_id, true)
  for (const state of ['ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED']) {
    now += 60000
    expect(a.track(order.order_id).status).toBe(state)
    if (state !== 'ACCEPTED') expect(() => a.cancel(order.order_id)).toThrow()
  }
})
test('recheck price and restaurant availability', () => {
  const a = service()
  a.edit('D0001', 1)
  const id = a.preview().confirmation_id
  db.exec("UPDATE dishes SET price_paise=1000 WHERE id='D0001'")
  expect(() => a.place(id)).toThrow()
  const next = a.preview().confirmation_id
  db.exec("UPDATE restaurants SET details=json_set(details,'$.is_open',json('false')) WHERE id='R001'")
  expect(() => a.place(next)).toThrow()
  expect(() => a.edit('D0001', 2)).toThrow()
  expect(catalogue(db, profile, { restaurant_id: 'R001' })).toEqual([])
  expect(a.edit('D0001', 0).items).toEqual([])
})

test('cart rejects other restaurants and enforces exact high-value boundary', () => {
  const a = service()
  const other = catalogue(db, profile).find((r) => r.id !== 'R001')!
  db.exec("UPDATE dishes SET price_paise=200000 WHERE id='D0001'")
  a.edit('D0001', 1)
  expect(() => a.edit(other.dishes[0].id, 1)).toThrow(/switching/)
  expect(a.preview().requires_second_ack).toBe(false)
  db.exec("UPDATE dishes SET price_paise=200001 WHERE id='D0001'")
  expect(a.preview().requires_second_ack).toBe(true)
  expect(a.clear().total_paise).toBe(0)
  expect(() => a.preview()).toThrow()
})
