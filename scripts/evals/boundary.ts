import { shop, dishes } from './catalogue.js'
import assert from 'node:assert/strict'
import { issue, post, base } from './shared.js'
import { run, type Scenario } from './assistant.js'

for (const [id, qty, other, n, total] of [
  ['D0101', 10, 'D0106', 5, 2000],
  ['D0001', 5, 'D0002', 1, 2001],
] as const) {
  await run(
    { city: shop(dishes.find((d) => d.id === id)!.restaurant_id).city },
    (function* (): Scenario {
      yield ['add_to_cart', { dish_id: id, quantity: qty }]
      yield ['add_to_cart', { dish_id: other, quantity: n }]
      const q = yield ['preview_order']
      assert.equal(q.total_paise, total * 100)
      assert.equal(q.requires_second_ack, total > 2000)
      const args = { confirmation_id: q.confirmation_id, confirmed: true }
      if (total > 2000) yield ['place_order', args, 'SECOND_ACK']
      const placed = yield ['place_order', { ...args, second_ack: total > 2000 }]
      assert.equal(placed.status, 'PLACED')
      console.log('PASS', total, placed.status)
    })(),
  )
}
const bad = await fetch(base + '/mcp', {
  method: 'POST',
  headers: { authorization: 'Bearer invalid' },
})
assert.equal(bad.status, 401)
const token = await issue({ city: 'Bengaluru', diet: 'veg', allergens: [] })
let state = ''
async function chat(message: string) {
  const r = await post('/genie', { message, state }, token)
  const events = (await r.text())
    .trim()
    .split('\n\n')
    .map((s) => JSON.parse(s.slice(6)))
  const end = events.at(-1)
  assert(end.done)
  state = end.state
  console.log(
    message,
    events.filter((e) => e.delta).length,
    'chunks',
    events.filter((e) => e.tool).map((e) => e.tool),
    end.cart.items.map((i: any) => i.id),
  )
  return end
}
assert((await chat('D0604')).preview)
assert((await chat('yes')).order)
state = ''
const usual = await chat('Order my usual')
console.log(
  'G2 repeat after clearing chat',
  usual.cart.items[0]?.id === 'D0604' ? 'matched, check provenance' : 'FAIL',
)
