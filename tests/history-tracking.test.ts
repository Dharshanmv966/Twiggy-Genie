import { test, expect, beforeAll, afterAll, vi } from 'vitest'
import { once } from 'node:events'
import { app } from '../src/app.js'
import { openDatabase } from './database.js'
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
  return async (message: string, watch = false) => {
    const res = await fetch(base + '/genie', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-genie': '1', cookie },
      body: JSON.stringify({ state, message, watch }),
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

test('one tracking stream reports a status change and closes at cancellation', async () => {
  const chat = await session()
  await chat('D0604')
  const placed = await chat('yes')
  const watch = chat('', true)
  await new Promise((resolve) => setTimeout(resolve, 1000))
  await db.query('UPDATE orders SET cancelled_at=$1 WHERE id=$2', [
    new Date().toISOString(), placed.order.order_id,
  ])
  const result = await watch
  expect(result.tools).toEqual(['track_order', 'track_order'])
  expect(result.order.status).toBe('CANCELLED')
})

test('the whole usual quantity must fit and the restaurant must still be open', async () => {
  const chat = await session({ budget: 550 })
  await chat('2 D0604')
  await chat('yes')
  expect((await chat('my usual')).text).toContain('D0604')
  try {
    await db.query("UPDATE dishes SET price_paise=28000 WHERE id='D0604'")
    const blocked = await chat('preview usual')
    expect(blocked.preview).toBe(false)
    expect(blocked.tools).not.toContain('add_to_cart')
    await db.query("UPDATE dishes SET price_paise=27200 WHERE id='D0604'")
    await db.query(
      "UPDATE restaurants SET details=jsonb_set(details::jsonb,'{is_open}','false')::text WHERE id='R025'",
    )
    const closed = await chat('my usual')
    expect(closed.text).toContain('can’t verify')
    expect(closed.text).not.toContain('D0604')
  } finally {
    await db.query("UPDATE dishes SET price_paise=27200 WHERE id='D0604'")
    await db.query(
      "UPDATE restaurants SET details=jsonb_set(details::jsonb,'{is_open}','true')::text WHERE id='R025'",
    )
  }
})

test('cancelled orders never count as preferences', async () => {
  const chat = await session()
  await chat('D0604')
  await chat('yes')
  expect((await chat('cancel order')).order.status).toBe('CANCELLED')
  expect((await chat('my usual')).text).toContain('No past meals')
})
