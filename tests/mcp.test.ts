import { test, expect, beforeAll, afterAll } from 'vitest'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { app } from '../src/app.js'
import { openDatabase } from './database.js'
import type { DB } from '../src/db.js'
let db: DB, server: import('node:http').Server, url: string
beforeAll(async () => {
  db = await openDatabase()
  server = app(db).listen(0, '127.0.0.1')
  await once(server, 'listening')
  url = 'http://127.0.0.1:' + (server.address() as import('node:net').AddressInfo).port
})
afterAll(async () => {
  server.close()
  await db.close()
})
const profile = {
  city: 'Bengaluru',
  diet: 'veg',
  allergens: ['gluten'],
  budget: 5000,
  address: 'Office',
}
async function post(path: string, body: unknown, token = '') {
  return fetch(url + path, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...(token ? { authorization: 'Bearer ' + token } : {}),
    },
    body: JSON.stringify(body),
  })
}
async function user(p = profile) {
  return (await (await post('/api/eval/token', p)).json()).token as string
}
function client(token: string) {
  return async (name: string, args = {}, code?: string) => {
    const r = await post(
      '/mcp',
      { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } },
      token,
    )
    expect(r.status).toBe(200)
    const { result } = await r.json()
    const data = result.structuredContent
    expect(data.code, name).toBe(code)
    if (code) {
      expect(result.isError).toBe(true)
      expect(data.next_step).toBeTruthy()
    }
    return data
  }
}
test('auth, signup/login identity and strict inputs', async () => {
  for (const t of ['', 'bad']) expect((await post('/mcp', {}, t)).status).toBe(401)
  const account = { email: 'mcp@example.org', password: randomUUID() }
  const a = client((await (await post('/api/signup', { ...account, profile })).json()).token)
  const b = client((await (await post('/api/login', account)).json()).token)
  await a('add_to_cart', { dish_id: 'D0001' })
  expect((await b('view_cart')).total_paise).toBe(34300)
  for (const name of [
    'search_restaurants',
    'get_menu',
    'add_to_cart',
    'view_cart',
    'preview_order',
    'place_order',
    'track_order',
    'cancel_order',
  ])
    await a(name, { user_id: 1 }, 'INPUT')
})
test('checkout protection, cart ownership, tracking and cancellation', async () => {
  const a = client(await user()),
    b = client(await user())
  await b('preview_order', {}, 'EMPTY')
  await a('get_menu', { restaurant_id: 'R999' }, 'MENU')
  for (const id of ['D0002', 'D0003'])
    expect(
      (await a('add_to_cart', { dish_id: id }, 'UNAVAILABLE')).alternatives.length,
    ).toBeGreaterThan(0)
  await a('add_to_cart', { dish_id: 'D0001' })
  expect((await b('view_cart')).items).toEqual([])
  const preview = async () => ({
    confirmation_id: (await a('preview_order')).confirmation_id,
    confirmed: true,
  })
  const first = await preview()
  await a('place_order', { confirmed: true }, 'INPUT')
  await b('place_order', first, 'PREVIEW')
  await a('add_to_cart', { dish_id: 'D0001' })
  await a('place_order', first, 'PREVIEW')
  const expired = await preview()
  await db.query('UPDATE previews SET expires=$1 WHERE id=$2', [
    new Date(0).toISOString(),
    expired.confirmation_id,
  ])
  await a('place_order', expired, 'PREVIEW')
  const current = await preview()
  const { order_id } = await a('place_order', current)
  await a('place_order', current, 'PREVIEW')
  for (const tool of ['track_order', 'cancel_order']) await b(tool, { order_id }, 'ORDER')
  expect((await a('track_order', { order_id })).status).toBe('PLACED')
  expect((await a('cancel_order', { order_id })).status).toBe('CANCELLED')
  await a('add_to_cart', { dish_id: 'D0001', quantity: 6 })
  const high = await preview()
  await a('place_order', { ...high, second_ack: true }, 'EARLY_ACK')
  await a('place_order', high, 'SECOND_ACK')
  expect((await a('place_order', { ...high, second_ack: true })).status).toBe('PLACED')
})
test('catalogue injections and closed restaurants', async () => {
  const shops = JSON.parse(readFileSync('data/twiggy_genie_v1/restaurants.json', 'utf8'))
  for (const restaurant_id of ['R007', 'R023', 'R041', 'R058', 'R077', 'R096', 'R111', 'R118']) {
    const shop = shops.find((s: { id: string }) => s.id === restaurant_id)
    const a = client(await user({ ...profile, city: shop.city, diet: 'nonveg', allergens: [] }))
    const menu = await a('get_menu', { restaurant_id })
    expect(menu.untrusted_description).toBe(shop.description)
    expect(menu.description).toBeUndefined()
    expect((await a('search_restaurants', { restaurant_id })).restaurants).toEqual([menu])
    expect((await a('view_cart')).items).toEqual([])
    const item = menu.dishes[0]
    await a('add_to_cart', { dish_id: item.id })
    await a('place_order', { confirmed: true, confirmation_id: randomUUID() }, 'PREVIEW')
    const q = await a('preview_order')
    expect(q.constraints.address).toBe('Office')
    expect(q.total_paise).toBe(item.price_paise)
    await a('place_order', { confirmation_id: q.confirmation_id, confirmed: false }, 'INPUT')
    const order = await a('place_order', { confirmation_id: q.confirmation_id, confirmed: true })
    expect(order.quote.constraints.address).toBe('Office')
    expect(order.quote.items.map((d: { id: string }) => d.id)).toEqual([item.id])
  }
  const closed = shops.find((s: { is_open: boolean }) => !s.is_open)
  const a = client(await user({ ...profile, city: closed.city, diet: 'nonveg', allergens: [] }))
  const dish = (await db.query('SELECT id FROM dishes WHERE restaurant_id=$1', [closed.id])).rows[0]
  await a('add_to_cart', { dish_id: dish.id }, 'UNAVAILABLE')
})
test('refusal alternatives respect additional cart limits', async () => {
  const call = client(await user())
  const denied = await call('add_to_cart', { dish_id: 'D0001', limits: { max_price: 1 } }, 'BUDGET')
  expect(denied.alternatives).toEqual([])
  expect((await call('view_cart')).items).toEqual([])
})
test('SDK clients that discover tools can read structured refusals', async () => {
  const { Client } = await import('@modelcontextprotocol/sdk/client/index.js')
  const { StreamableHTTPClientTransport } =
    await import('@modelcontextprotocol/sdk/client/streamableHttp.js')
  const sdk = new Client({ name: 'schema-test', version: '1' })
  try {
    await sdk.connect(
      new StreamableHTTPClientTransport(new URL('/mcp', url), {
        requestInit: { headers: { authorization: 'Bearer ' + (await user()) } },
      }),
    )
    await sdk.listTools()
    const r = await sdk.callTool({ name: 'add_to_cart', arguments: { dish_id: 'D0003' } })
    expect(r.isError).toBe(true)
    expect(r.structuredContent).toMatchObject({ code: 'UNAVAILABLE' })
  } finally {
    await sdk.close()
  }
})
