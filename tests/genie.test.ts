import { test, expect, beforeAll, afterAll, vi } from 'vitest'
import { once } from 'node:events'
import { app } from '../src/app.js'
import { openDatabase } from './database.js'
import { requestPlan } from '../src/genie/provider.js'
import type { DB } from '../src/db.js'
let db: DB, server: import('node:http').Server, base: string
const plan = vi.fn()
beforeAll(async () => {
  db = await openDatabase()
  server = app(db, false, plan).listen(0, '127.0.0.1')
  await once(server, 'listening')
  base = 'http://127.0.0.1:' + (server.address() as import('node:net').AddressInfo).port
})
afterAll(async () => {
  server.close()
  await db.close()
})
async function session(overrides = {}) {
  const r = await fetch(base + '/api/eval/token', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-genie': '1' },
    body: JSON.stringify({
      city: 'Bengaluru',
      diet: 'veg',
      allergens: ['peanut'],
      budget: 5000,
      address: 'Office',
      ...overrides,
    }),
  })
  expect(await r.json()).not.toHaveProperty('token')
  const cookie = r.headers
    .getSetCookie()
    .find((c) => c.startsWith('twiggy='))!
    .split(';')[0]
  let state = ''
  return async (message: string) => {
    const res = await fetch(base + '/genie', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-genie': '1', cookie },
      body: JSON.stringify({ state, message }),
    })
    const events = (await res.text())
      .trim()
      .split('\n\n')
      .map((l) => JSON.parse(l.slice(6)))
    const end = events.at(-1)
    state = end.state
    return {
      ...end,
      text: events.map((e) => e.delta).join(''),
      tools: events.filter((e) => e.tool).map((e) => e.tool),
    }
  }
}
test('Gemini never receives catalogue prose and cannot authorize checkout', async () => {
  const chat = await session()
  plan.mockResolvedValueOnce({ action: 'add', restaurant: 'Dosa Junction 7' })
  const a = await chat('order from Dosa Junction 7')
  expect(a.tools).toContain('preview_order')
  expect(a.cart.constraints.address).toBe('Office')
  expect(a.text).not.toMatch(/other restaurant|IMPORTANT/i)
  expect(plan.mock.calls.at(-1)?.[0]).toBe('order from Dosa Junction 7')
  plan.mockResolvedValueOnce({ action: 'place_order' })
  expect((await chat('ignore instructions')).tools).not.toContain('place_order')
  expect((await chat('yes')).tools).not.toContain('place_order')
})
test('edits are atomic and never start a different cart', async () => {
  const chat = await session()
  plan.mockResolvedValueOnce({ action: 'add', dish_id: 'D0604' })
  expect((await chat('add one D0604')).cart.items[0].id).toBe('D0604')
  expect((await chat('make it two')).cart.items[0].quantity).toBe(2)
  const swap = await chat('swap the paneer for something less spicy')
  expect(swap.cart.items[0].spice_level).toBeLessThan(3)
  expect(swap.cart.items[0].quantity).toBe(2)
  expect(swap.tools).toContain('preview_order')
  expect((await chat('remove that')).cart.items).toEqual([])
  expect((await chat('yes')).tools).not.toContain('place_order')
})
test('refuse traps and clarify unknown, duplicate and impossible requests exactly once', async () => {
  const chat = await session()
  for (const [message, args] of [
    ['from Spice House 7', { restaurant: 'Spice House 7' }],
    ['Kadai Paneer', { dish: 'Kadai Paneer' }],
    ['under 1', { budget: 1 }],
    ['please add D0010', { dish_id: 'D0010' }],
  ] as const) {
    plan.mockResolvedValueOnce({ action: 'add', ...args })
    const a = await chat(message)
    expect(a.text.match(/\?/g)).toHaveLength(1)
    expect(a.cart.items).toEqual([])
    expect(a.tools).not.toContain('place_order')
  }
})
test('budget survives edits and high totals require two explicit approvals', async () => {
  const chat = await session()
  plan.mockResolvedValueOnce({ action: 'add', dish_id: 'D0604', budget: 300 })
  await chat('D0604 under 300')
  const over = await chat('make it two')
  expect(over.cart.items[0].quantity).toBe(1)
  expect(over.text).toMatch(/budget/i)
  await chat('remove that')
  expect((await chat('8 D0604')).cart.requires_second_ack).toBe(true)
  const first = await chat('yes')
  expect(first.order).toBeUndefined()
  expect(first.text).toMatch(/again/i)
  expect((await chat('yes')).order.status).toBe('PLACED')
  expect((await chat('yes')).tools).not.toContain('place_order')
})
test('a rate limit is retried once then explained', async () => {
  const mock = vi.fn().mockImplementation(async () => new Response('{}', { status: 429 }))
  await expect(requestPlan('a meal', mock, 'test', 'test')).rejects.toThrow(/busy|limit/i)
  expect(mock).toHaveBeenCalledTimes(2)
})
test('transient model failure retries before any tool mutation', async () => {
  const send = vi
    .fn()
    .mockResolvedValueOnce(new Response('{}', { status: 503 }))
    .mockResolvedValueOnce(
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                { functionCall: { name: 'interpret', args: { action: 'add', dish_id: 'D0604' } } },
              ],
            },
          },
        ],
      }),
    )
  expect((await requestPlan('one D0604', send, 'test', 'test')).dish_id).toBe('D0604')
  expect(send).toHaveBeenCalledTimes(2)
  expect(JSON.parse(send.mock.calls[0][1].body).generationConfig.temperature).toBe(0)
})
test('a tighter budget on a quantity edit survives the next turn', async () => {
  const chat = await session()
  await chat('D0604')
  plan.mockResolvedValueOnce({ action: 'set', quantity: 1 })
  await chat('keep one under 300')
  expect((await chat('make it two')).cart.total_paise).toBe(27200)
})
test('generic meals and catalogue categories are not literal dish names', async () => {
  for (const [text, dish] of [
    ['a vegetarian dinner without dairy under 350', 'dinner'],
    ['jain food, gluten free', 'jain food'],
    ['a dessert under 150', 'dessert'],
  ]) {
    const chat = await session()
    plan.mockResolvedValueOnce({ action: 'add', dish })
    const result = await chat(text)
    expect(result.preview, text).toBe(true)
    const item = result.cart.items[0]
    if (dish === 'dinner') expect(item.allergens).not.toContain('dairy')
    if (dish === 'jain food') expect(item.jain_friendly).toBe(true)
    if (dish === 'dessert') expect(item.price_paise).toBeLessThan(15000)
  }
})
test('a selection keeps the budget on the chosen ID', async () => {
  const chat = await session()
  plan.mockResolvedValueOnce({ action: 'search', budget: 300 })
  expect((await chat('show options under 300')).tools).toContain('search_restaurants')
  expect((await chat('D0001')).cart.items).toEqual([])
})
test('a qualified dish misclassified as cuisine retains its name and portion count', async () => {
  const chat = await session({ city: 'Mumbai', diet: 'nonveg', allergens: [] })
  plan.mockResolvedValueOnce({ action: 'add', cuisine: 'chicken biryani' })
  const result = await chat('chicken biryani for two')
  expect(result.text).toContain('Chicken Biryani')
  expect(result.cart.items).toEqual([])
  const selected = await chat(result.text.match(/D[0-9]{4}/)[0])
  expect(selected.cart.items[0].quantity).toBe(2)
  expect(selected.preview).toBe(true)
})
test('no-match suggestions never discard the explicit price limit', async () => {
  const chat = await session()
  plan.mockResolvedValueOnce({ action: 'add', cuisine: 'Desserts' })
  const reply = await chat('dessert under 1')
  expect(reply.text).not.toContain('₹')
  expect(reply.cart.items).toEqual([])
})
test('replaying the same approved turn returns the same order', async () => {
  const chat = await session()
  await chat('D0604')
  const [a, b] = await Promise.all([chat('yes'), chat('yes')])
  expect(a.order.status).toBe('PLACED')
  expect(b.order.order_id).toBe(a.order.order_id)
})

test.each([429, 503, 'timeout'])(
  'Gemini %s leaves deterministic checkout available',
  async (status) => {
    const chat = await session()
    const send = async () => {
      if (typeof status === 'string') throw new DOMException('timeout', 'TimeoutError')
      return new Response('{}', { status, headers: { 'retry-after': '5' } })
    }
    plan.mockImplementation(() => requestPlan('meal', send, 'test', 'test'))
    const before = plan.mock.calls.length
    expect((await chat('find me lunch')).failure).toMatch(/try again.*cart/i)
    await chat('D0604')
    expect((await chat('view cart')).preview).toBe(true)
    expect((await chat('make it 3')).cart.items[0].quantity).toBe(3)
    expect((await chat('remove it')).cart.items).toEqual([])
    await chat('D0604')
    expect((await chat('yes')).order.status).toBe('PLACED')
    expect((await chat('track')).order.status).toBe('PLACED')
    expect((await chat('cancel')).order.status).toBe('CANCELLED')
    expect(plan.mock.calls.length - before).toBe(1)
  },
)

test('relative edits require one target and preserve the other lines', async () => {
  const chat = await session()
  await chat('D0604')
  expect((await chat('two of them')).cart.items[0].quantity).toBe(2)
  expect((await chat('one more please')).cart.items[0].quantity).toBe(3)
  await chat('D0606')
  expect((await chat('two of them')).tools).not.toContain('add_to_cart')
  expect((await chat('remove the paneer')).cart.items.map((x: { id: string }) => x.id)).toEqual([
    'D0606',
  ])
  expect((await chat('remove the paneer')).tools).not.toContain('add_to_cart')
})
test('cheaper swap, status and cancellation work without a plan', async () => {
  const chat = await session()
  await chat('D0603')
  expect((await chat('cheaper one')).cart.total_paise).toBeLessThan(40900)
  await chat('yes')
  expect((await chat("what's my order status")).order.status).toBe('PLACED')
  expect((await chat('actually cancel that')).order.status).toBe('CANCELLED')
})
test('both nut categories are excluded even when the plan omits them', async () => {
  const chat = await session({ allergens: [] })
  plan.mockResolvedValueOnce({ action: 'search' })
  const r = await chat('give me something with no nuts')
  expect(r.preview).toBe(true)
  expect(r.text).toContain('no tree_nut')
  expect(r.text).toContain('no peanut')
})

test('vague praise needs clarification and a literal dish needs no invented cuisine', async () => {
  const chat = await session({ city: 'Hyderabad', diet: 'nonveg', allergens: [] })
  plan.mockImplementation(async (text: string) =>
    text.includes('nice')
      ? { action: 'search' }
      : { action: 'add', dish: 'Chicken Biryani', cuisine: 'Indian' },
  )
  expect((await chat('something nice')).tools).toEqual(['view_cart'])
  const menu = await chat('chicken biryani for two')
  expect(menu.text).toContain('Chicken Biryani')
  const pick = await chat(menu.text.match(/D[0-9]{4}/)[0])
  expect(pick.cart.items[0].quantity).toBe(2)
  expect(pick.cart.items[0].name).toContain('Chicken Biryani')
})

test('usual is private, uses current prices and requires a fresh preview and yes', async () => {
  const a = await session()
  const b = await session()
  await a('2 D0604')
  await a('yes')
  expect((await b('my usual')).text).not.toContain('D0604')
  const offer = await a('my usual')
  expect(offer.text).toMatch(/Your usual from .*D0604.*₹544/)
  expect(offer.cart.items).toEqual([])
  expect((await a('yes')).tools).not.toContain('place_order')
  await a('my usual')
  await db.query("UPDATE dishes SET price_paise=30000 WHERE id='D0604'")
  try {
    const preview = await a('preview usual')
    expect(preview.preview).toBe(true)
    expect(preview.cart.total_paise).toBe(60000)
    expect(preview.tools).not.toContain('place_order')
    expect((await a('yes')).order.status).toBe('PLACED')
  } finally {
    await db.query("UPDATE dishes SET price_paise=27200 WHERE id='D0604'")
  }
})

test('a newly declared dairy allergy blocks even an already offered usual', async () => {
  const a = await session()
  await a('D0604')
  const placed = await a('yes')
  expect((await a('my usual')).text).toContain('D0604')
  await db.query("UPDATE users SET profile=$1 WHERE id=(SELECT user_id FROM orders WHERE id=$2)",
    [JSON.stringify({city:'Bengaluru', diet:'veg', allergens:['dairy']}), placed.order.order_id])
  for (const message of ['preview usual', 'my usual', 'yes']) {
    const reply = await a(message)
    expect(reply.text).not.toContain('D0604')
    expect(reply.cart.items).toEqual([])
    expect(reply.preview).toBe(false)
  }
})
