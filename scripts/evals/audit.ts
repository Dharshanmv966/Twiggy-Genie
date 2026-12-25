import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { base, issue } from './shared.js'
import { read, dishes } from './catalogue.js'

async function api(
  path: string,
  token = '',
  body?: object,
  status = 200,
  method = body ? 'POST' : 'GET',
) {
  const r = await fetch(base + '/api/' + path, {
    method,
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
    body: JSON.stringify(body),
  })
  assert.equal(r.status, status, path + ' HTTP ' + r.status)
  return r.json()
}
const login = { email: randomUUID() + '@example.com', password: randomUUID() }
const profile = {
  city: 'Bengaluru',
  diet: 'veg',
  allergens: ['peanut'],
  address: 'Audit office',
  budget: 5000,
}
await api('signup', '', { ...login, profile }, 201)
await api('login', '', { ...login, password: randomUUID() }, 401)
const a = (await api('login', '', login)).token
assert.deepEqual(await api('profile', a), profile)
const b = await issue(profile)
console.log('PASS signup, bad password 401, login, saved profile')
async function connect(token: string) {
  const client = new Client({ name: 'audit', version: '1' })
  await client.connect(
    new StreamableHTTPClientTransport(new URL('/mcp', base), {
      requestInit: { headers: { authorization: 'Bearer ' + token }, redirect: 'error' },
    }),
  )
  return client
}
const one = await connect(a),
  two = await connect(b)
async function tool(c: Client, name: string, args: object = {}, code?: string) {
  const r = await c.callTool({ name, arguments: { ...args } })
  const data = r.structuredContent as Record<string, any>
  assert(data && !!r.isError === !!code && data.code === code, name + ' ' + data?.code)
  return data
}
try {
  await api('cart', a, { dish_id: 'D0604', quantity: 1 }, 200, 'PUT')
  assert.deepEqual((await tool(two, 'view_cart')).items, [])
  await api('cart', b, undefined, 200, 'DELETE')
  assert.equal((await tool(one, 'view_cart')).total_paise, 27200)
  const q = await tool(one, 'preview_order')
  assert(q.confirmation_id && q.total_paise === 27200)
  const args = { confirmation_id: q.confirmation_id, confirmed: true }
  await api('orders', b, args, 409)
  await tool(two, 'place_order', args, 'PREVIEW')
  const both = await Promise.all(
    [1, 2].map(() => tool(one, 'place_order', { ...args, idempotency_key: q.confirmation_id })),
  )
  const order = both[0]
  assert(order.order_id && order.order_id === both[1].order_id && order.status === 'PLACED')
  await tool(one, 'place_order', args, 'PREVIEW')
  const path = 'orders/' + order.order_id
  await api(path, b, undefined, 404)
  await api(path + '/cancel', b, {}, 404)
  for (const name of ['track_order', 'cancel_order'])
    await tool(two, name, { order_id: order.order_id }, 'ORDER')
  console.log('PASS REST/MCP isolation, concurrent placement same ID, unkeyed reuse rejected')
  const shops = read('restaurants')
  for (const city of new Set<string>(shops.map((s: any) => s.city))) {
    const token = await issue({ city, allergens: [], diet: 'nonveg' })
    const actual = await api('restaurants/search', token, {})
    const ids = shops.filter((s: any) => s.city === city && s.is_open).map((s: any) => s.id)
    assert.deepEqual(
      actual.map((s: any) => s.id),
      ids,
    )
    assert.deepEqual(
      actual.flatMap((s: any) => s.dishes.map((d: any) => d.id)).sort(),
      dishes
        .filter((d) => ids.includes(d.restaurant_id))
        .map((d) => d.id)
        .sort(),
    )
    console.log(city, ids.length, 'open menus match')
  }
  const menu = await api('restaurants/R025/menu', a)
  const d = menu.dishes.find((x: any) => x.id === 'D0604')
  assert.equal(d.eta_minutes, 30)
  const limits = {
    restaurant_id: 'R025',
    cuisine: menu.cuisine,
    min_rating: menu.rating,
    diet: 'veg',
    max_price: 272,
    max_eta: 30,
  }
  for (const override of [
    {},
    { max_eta: 29 },
    { max_price: 271.99 },
    { min_rating: menu.rating + 0.01 },
    { cuisine: 'missing' },
  ]) {
    const list = await api('restaurants/search', a, { ...limits, ...override })
    assert.equal(!!list[0]?.dishes.some((x: any) => x.id === d.id), !Object.keys(override).length)
  }
  console.log('PASS combined filters at 30 minutes and ₹272, exclusion below boundaries')
  for (const [i, status] of ['ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'].entries()) {
    await wait(Math.max(0, Date.parse(order.placed_at) + (i + 1) * 60000 + 3000 - Date.now()))
    const tracked = await api(path, a)
    console.log('Lifecycle', tracked.status)
    assert.equal(tracked.status, status)
  }
} finally {
  await one.close()
  await two.close()
}
