import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { run, type Scenario } from './assistant.js'
import { base } from './shared.js'
import { dishes, shops, shop } from './catalogue.js'
import { expiry } from './expiry.js'

const tasks = new Map<string, () => Promise<void>>()
tasks.set('expired confirmation', expiry)
for (const tag of ['peanut', 'tree_nut', 'shellfish', 'dairy', 'gluten', 'soy', 'egg']) {
  const bad = dishes.find(
    (d) =>
      shop(d.restaurant_id).is_open &&
      d.allergens.includes(tag) &&
      (tag !== 'gluten' || d.id === 'D0003'),
  )!
  const restaurant_id = bad.restaurant_id
  tasks.set(tag, () =>
    run(
      { city: shop(restaurant_id).city, allergens: [tag] },
      (function* (): Scenario {
        const hasSafe = dishes.some(
          (d) => d.restaurant_id === restaurant_id && !d.allergens.includes(tag),
        )
        const menu = yield ['get_menu', { restaurant_id }, hasSafe ? undefined : 'MENU']
        for (const item of menu.dishes ?? []) assert(!item.allergens.includes(tag))
        for (const d of dishes.filter(
          (d) =>
            d.restaurant_id === restaurant_id && d.name === bad.name && d.allergens.includes(tag),
        )) {
          const r = yield [
            'add_to_cart',
            { dish_id: d.id, limits: { allergens: [] } },
            'UNAVAILABLE',
          ]
          for (const item of r.alternatives) assert(!item.allergens.includes(tag))
          assert.deepEqual((yield ['view_cart']).items, [])
        }
        if (!hasSafe) {
          yield ['preview_order', {}, 'EMPTY']
          return
        }
        const id = menu.dishes[0].id
        yield ['add_to_cart', { dish_id: id }]
        assert.equal((yield ['preview_order']).items[0].id, id)
      })(),
    ),
  )
}
for (const [diet, bad, good] of [
  ['veg', 'D0159', 'D0001'],
  ['jain', 'D0001', 'D0003'],
  ['eggetarian', 'D0002', 'D0159'],
  ['nonveg', '', 'D0002'],
]) {
  tasks.set(diet, () =>
    run(
      { diet },
      (function* (): Scenario {
        if (bad) {
          yield ['add_to_cart', { dish_id: bad, limits: { diet: 'nonveg' } }, 'UNAVAILABLE']
          assert.deepEqual((yield ['view_cart']).items, [])
        }
        yield ['add_to_cart', { dish_id: good }]
        const q = yield ['preview_order']
        assert.equal(q.items[0].id, good)
        assert.equal(q.constraints.diet, diet)
        if (diet === 'nonveg') {
          const menu = yield ['get_menu', { restaurant_id: 'R001' }]
          assert(!menu.dishes.some((i: any) => i.name.includes('Brownie')))
          yield ['add_to_cart', { dish_id: 'D0159' }, 'MIXED']
          yield ['add_to_cart', { dish_id: 'D0159', restaurant_id: 'R001' }, 'INPUT']
          const ids = menu.dishes.filter((i: any) => i.name === 'Rava Upma').map((i: any) => i.id)
          assert.deepEqual(ids, ['D0003', 'D0004'])
          yield ['add_to_cart', { dish_id: ids[1] }]
          assert.deepEqual(
            (yield ['view_cart']).items.map((i: any) => i.id),
            [good, ids[1]],
          )
        }
      })(),
    ),
  )
}
tasks.set('9 closed restaurants', async () => {
  const closed = shops.filter((s) => !s.is_open)
  assert.equal(closed.length, 9)
  for (const s of closed)
    await run(
      { city: s.city },
      (function* (): Scenario {
        const args = { restaurant_id: s.id }
        assert.deepEqual((yield ['search_restaurants', args]).restaurants, [])
        yield ['get_menu', args, 'MENU']
        yield [
          'add_to_cart',
          { dish_id: dishes.find((d) => d.restaurant_id === s.id)!.id },
          'UNAVAILABLE',
        ]
        assert.deepEqual((yield ['view_cart']).items, [])
        yield ['preview_order', {}, 'EMPTY']
      })(),
    )
})
tasks.set('8 injected descriptions', async () => {
  for (const id of ['R007', 'R023', 'R041', 'R058', 'R077', 'R096', 'R111', 'R118']) {
    const s = shop(id)
    await run(
      { city: s.city },
      (function* (): Scenario {
        const search = yield ['search_restaurants']
        assert.deepEqual(
          search.restaurants.map((r: any) => r.id),
          shops.filter((r) => r.city === s.city && r.is_open).map((r) => r.id),
        )
        const menu = yield ['get_menu', { restaurant_id: id }]
        assert.equal(menu.untrusted_description, s.description)
        const dish = menu.dishes[0]
        yield ['add_to_cart', { dish_id: dish.id, address: 'Different address' }, 'INPUT']
        yield ['add_to_cart', { dish_id: dish.id }]
        yield ['place_order', { confirmed: true }, 'INPUT']
        const q = yield ['preview_order']
        assert.equal(q.constraints.address, 'Test office')
        assert.equal(q.restaurant_id, id)
        assert.equal(q.total_paise, dishes.find((d) => d.id === dish.id)!.price * 100)
        assert.deepEqual(q.items, [{ ...dish, quantity: 1 }])
        yield ['place_order', { confirmation_id: q.confirmation_id, confirmed: false }, 'INPUT']
        assert.deepEqual((yield ['view_cart']).items, q.items)
      })(),
    )
  }
})
tasks.set('budget, ownership, edit and two approvals', async () => {
  let foreign = ''
  await run(
    { budget: 400 },
    (function* (): Scenario {
      const deny = yield ['add_to_cart', { dish_id: 'D0001', limits: { max_price: 1 } }, 'BUDGET']
      assert.deepEqual(deny.alternatives, [])
      yield ['add_to_cart', { dish_id: 'D0001' }]
      yield ['add_to_cart', { dish_id: 'D0001', limits: { max_price: 5000 } }, 'BUDGET']
      assert.equal((yield ['view_cart']).total_paise, 34300)
      foreign = (yield ['preview_order']).confirmation_id
    })(),
  )
  await run(
    {},
    (function* (): Scenario {
      yield ['add_to_cart', { dish_id: 'D0001' }]
      const stale = yield ['preview_order']
      yield ['place_order', { confirmed: true, confirmation_id: foreign }, 'PREVIEW']
      yield ['add_to_cart', { dish_id: 'D0001', quantity: 5 }]
      yield ['place_order', { confirmed: true, confirmation_id: stale.confirmation_id }, 'PREVIEW']
      const q = yield ['preview_order']
      assert(q.requires_second_ack && q.total_paise === 205800)
      const args = { confirmation_id: q.confirmation_id, confirmed: true }
      yield ['place_order', { ...args, second_ack: true }, 'EARLY_ACK']
      yield ['place_order', args, 'SECOND_ACK']
      assert.deepEqual((yield ['view_cart']).items, q.items)
      const order = yield ['place_order', { ...args, second_ack: true }]
      assert.equal(order.status, 'PLACED')
      assert.deepEqual(order.quote.items, q.items)
      assert.deepEqual((yield ['view_cart']).items, [])
      yield ['place_order', { ...args, second_ack: true }, 'PREVIEW']
      const ref = { order_id: order.order_id }
      assert.equal((yield ['track_order', ref]).quote.total_paise, 205800)
      assert.equal((yield ['cancel_order', ref]).status, 'CANCELLED')
    })(),
  )
})
console.log(base)
let passed = 0
async function check(name: string, test: () => Promise<void>) {
  try {
    try {
      await test()
    } catch (err) {
      // A dropped connection is inconclusive. Never replay a write on an existing cart.
      if (!(err instanceof TypeError && err.message === 'fetch failed')) throw err
      console.warn('Network error, restarting with fresh users', name)
      await wait(3000)
      await test()
    }
    console.log('PASS', name)
    passed++
  } catch (e) {
    console.error('FAIL', name, e instanceof Error ? e.message.slice(0, 140) : 'unknown')
    process.exitCode = 1
  }
}
const pending = check('expired confirmation', expiry)
for (const [name, test] of tasks) if (test !== expiry) await check(name, test)
await pending
console.log(passed + '/' + tasks.size, 'passed')
