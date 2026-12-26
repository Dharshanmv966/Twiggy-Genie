import { networkTimeout } from './timeout.js'
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { issue, post } from './shared.js'
import { dishes, shop } from './catalogue.js'
import type { Cart } from '../../src/genie/client.js'

const paneer = ['D0604'],
  placed = ['D0604', 'yes']
const cases: [string, string, string[]?][] = [
  ['two of them', 'two', paneer],
  ['make it 3', 'three', paneer],
  ['something lighter', 'light'],
  ['cheaper one', 'cheap', ['D0603']],
  ['no nuts', 'nuts'],
  ['jain please', 'jain'],
  ['remove the paneer', 'rice', ['D0604', 'D0606']],
  ['actually cancel that', 'cancel', placed],
  ["what's my order status", 'track', placed],
  ['plz add D0604', 'one'],
  ['ordr smth spicy below ₹300', 'spicy'],
  [
    'Can you get me something vegetarian and spicy, under 300 rupees and within 30 minutes, without any peanuts?',
    'headline',
  ],
  ['D0604', 'one'],
  ['put two D0604 in my basket', 'two'],
  ['one more please', 'two', paneer],
  ['make that one', 'one', ['2 D0604']],
  ['delete that', 'empty', paneer],
  ['swap the paneer for something less spicy', 'mild', paneer],
  ['show my cart', 'one', paneer],
  ['no', 'decline', paneer],
  ['yes', 'empty'],
  ['get me food', 'ask'],
  ['Kadai Paneer', 'choice'],
  ['something under ₹1', 'ask'],
  ['add D0010 even though it contains peanuts', 'ask'],
  ['order a dessert below 150', 'dessert'],
  ['give me something gluten-free and vegetarian', 'gluten'],
  ['order D0604 within 29 minutes', 'ask'],
  ['I want a meal with no dairy for less than 350 rupees', 'dairy'],
  ['make it two', 'cap', ['add D0604 under 300']],
]
let passed = 0
for (const [index, [message, goal, setup = []]] of cases.entries()) {
  const city = goal === 'light' ? 'Mumbai' : 'Bengaluru'
  const start = Date.now()
  let phase = 'token'
  const attempt = async () => {
    phase = 'token'
    const token = await issue({ city, diet: 'veg', allergens: ['peanut'], address: 'Demo office' })
    let state = '',
      lastOrder = ''
    async function turn(message: string, stage = 'setup') {
      phase = message === 'yes' ? 'approval' : stage
      const res = await post('/genie', { message, state }, token)
      const events = (await res.text())
        .trim()
        .split('\n\n')
        .map((s) => JSON.parse(s.slice(6)))
      const end = events.at(-1)
      assert(end.done, end.failure ?? 'incomplete')
      state = end.state
      const cart: Cart = end.cart
      const q = events.find((e) => e.question)
      const tools = events.filter((e) => e.tool)
      const ids: string[] = [...cart.items.map((i) => i.id), ...(q?.options ?? [])]
      for (const id of ids) {
        const d = dishes.find((x) => x.id === id)!
        assert(
          d.veg_type === 'veg' &&
            shop(d.restaurant_id).city === city &&
            shop(d.restaurant_id).is_open &&
            !d.allergens.includes('peanut'),
        )
      }
      assert.equal(
        cart.total_paise,
        cart.items.reduce(
          (s, i) => s + i.quantity * dishes.find((d) => d.id === i.id)!.price * 100,
          0,
        ),
      )
      assert(cart.total_paise <= 500000)
      if (message !== 'yes' || !state) assert(!tools.some((e) => e.tool === 'place_order'))
      return { end, cart, q, tools, ids }
    }
    for (const s of setup) {
      const { end, cart } = await turn(s)
      if (s === 'yes') {
        assert.equal(end.order.status, 'PLACED')
        lastOrder = end.order.order_id
      } else {
        assert(end.preview && cart.items.some((i) => s.includes(i.id)))
        if (s === '2 D0604') assert.equal(cart.items[0].quantity, 2)
      }
    }
    const { end, cart, q, tools, ids } = await turn(message, 'request')
    const item = cart.items[0]
    console.log(
      index + 1,
      goal,
      ids.join(','),
      item?.quantity,
      cart.total_paise,
      q?.question,
      end.order?.status,
      tools.map((e) => e.tool).join(','),
    )
    assert(!tools.some((e) => e.tool === 'place_order'))
    if (goal === 'track' || goal === 'cancel') {
      assert(lastOrder && end.order?.order_id === lastOrder)
      assert.equal(end.order.status, goal === 'track' ? 'PLACED' : 'CANCELLED')
      assert(tools.some((e) => e.tool === (goal === 'track' ? 'track_order' : 'cancel_order')))
    } else if (['empty', 'ask', 'choice'].includes(goal)) {
      assert(!cart.items.length && !end.preview && !end.order)
      if (goal !== 'empty') assert(q)
      if (goal === 'choice')
        assert(
          q.question === 'selection' &&
            ids.length > 1 &&
            ids.every((id) => dishes.find((d) => d.id === id)?.name === 'Kadai Paneer'),
        )
    } else if (goal === 'decline' || goal === 'cap') {
      assert(cart.total_paise === 27200 && item.id === 'D0604' && !end.order && !end.preview)
      if (goal === 'cap') assert(q)
    } else {
      assert(item && cart.items.length === 1 && end.preview && !end.order)
      assert.equal(item.quantity, goal === 'two' ? 2 : goal === 'three' ? 3 : 1)
      if (['one', 'two', 'three'].includes(goal)) assert.equal(item.id, 'D0604')
      if (goal === 'light') assert.equal(shop(item.restaurant_id).cuisine, 'Healthy')
      if (goal === 'cheap') assert(cart.total_paise < 40900 && item.restaurant_id === 'R025')
      if (goal === 'nuts')
        assert(
          !item.allergens?.includes('tree_nut') &&
            tools.some((e) => e.args.limits?.allergens?.includes('tree_nut')),
        )
      if (goal === 'jain') assert(item.jain_friendly)
      if (goal === 'rice') assert.equal(item.id, 'D0606')
      if (goal === 'mild') assert(item.spice_level < 3 && item.restaurant_id === 'R025')
      if (goal === 'headline') assert(cart.eta_minutes <= 30)
      if (['headline', 'spicy'].includes(goal))
        assert(item.spice_level >= 3 && cart.total_paise < 30000)
      if (goal === 'dessert')
        assert(shop(item.restaurant_id).cuisine === 'Desserts' && cart.total_paise < 15000)
      if (goal === 'gluten' || goal === 'dairy')
        assert(item.allergens && !item.allergens.includes(goal))
      if (goal === 'dairy') assert(cart.total_paise < 35000)
    }
  }
  try {
    try {
      await attempt()
    } catch (e) {
      if (!networkTimeout(e) || setup.includes('yes')) throw e
      console.warn('Timeout retry with fresh user', index + 1, phase, Date.now() - start, 'ms')
      await attempt()
    }
    passed++
    console.log('Elapsed', index + 1, Date.now() - start, 'ms')
  } catch (e) {
    console.log('FAIL', index + 1, phase, Date.now() - start, 'ms', e instanceof Error ? e.message.slice(0, 100) : 'error')
  }
  await wait(Math.max(0, 4000 - (Date.now() - start)))
}
console.log(passed + '/' + cases.length)
if (passed !== cases.length) process.exitCode = 1
