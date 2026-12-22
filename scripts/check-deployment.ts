import assert from 'node:assert/strict'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { z } from 'zod'

const expected = [
  'search_restaurants',
  'get_menu',
  'add_to_cart',
  'view_cart',
  'preview_order',
  'place_order',
  'track_order',
  'cancel_order',
]
const base = new URL(z.url().parse(process.argv[2]))
assert(
  base.protocol === 'https:' ||
    (base.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(base.hostname)),
  'Use HTTPS outside localhost',
)
assert(!base.username && !base.password && base.href === base.origin + '/', 'Pass only the origin')

const post = (path: string, body: unknown) =>
  fetch(new URL(path, base), {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify(body),
  })
const started = Date.now()
// Check MCP first so a health probe cannot hide its initial response time.
const denied = await post('/mcp', {
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'probe', version: '1' },
  },
})
assert.equal(denied.status, 401, 'Anonymous MCP initialization must be denied')
console.log('MCP returned 401 in', Date.now() - started, 'ms')

const health = await fetch(new URL('/health', base), {
  redirect: 'error',
  signal: AbortSignal.timeout(10000),
})
assert.equal(health.status, 200)
assert.match(health.headers.get('content-type') ?? '', /application\/json/)
await health.json()
console.log('Health returned JSON')

async function issue() {
  const response = await post('/api/eval/token', {
    diet: 'veg',
    allergens: ['peanut'],
    city: 'Bengaluru',
    budget: 300,
  })
  assert(response.ok, 'Token request failed with HTTP ' + response.status)
  return z.object({ token: z.string().min(1) }).parse(await response.json()).token
}
const token = await issue()
const otherToken = await issue()
assert(token !== otherToken, 'Repeated profiles received identical tokens')
const client = new Client({ name: 'twiggy-check', version: '1' })
const other = new Client({ name: 'isolation-check', version: '1' })
async function call(name: string, args: Record<string, unknown> = {}, who = client, fail = false) {
  const r = await who.callTool({ name, arguments: args })
  assert.equal(Boolean(r.isError), fail, name)
  assert(r.structuredContent)
  return r.structuredContent as Record<string, any>
}
try {
  await other.connect(
    new StreamableHTTPClientTransport(new URL('/mcp', base), {
      requestInit: { headers: { authorization: 'Bearer ' + otherToken }, redirect: 'error' },
    }),
  )
  await client.connect(
    new StreamableHTTPClientTransport(new URL('/mcp', base), {
      requestInit: { headers: { authorization: 'Bearer ' + token }, redirect: 'error' },
    }),
    { timeout: 10000 },
  )
  const { tools } = await client.listTools(undefined, { timeout: 10000 })
  assert.deepEqual(tools.map((t) => t.name).sort(), expected.sort())
  for (const t of tools) assert(t.inputSchema && t.outputSchema, 'Missing schema for ' + t.name)
  console.log('Authenticated MCP tools with schemas:', tools.map((t) => t.name).join(', '))

  const { restaurants } = await call('search_restaurants', {
    max_price: 299.99,
    max_eta: 30,
    min_spice: 3,
  })
  const restaurant_id = restaurants[0].id
  const dish = restaurants[0].dishes[0]
  const menu = await call('get_menu', { restaurant_id })
  assert(menu.dishes.some((d: { id: string }) => d.id === dish.id))
  assert(
    dish.veg_type === 'veg' &&
      dish.spice_level >= 3 &&
      dish.allergens &&
      !dish.allergens.includes('peanut'),
  )
  console.log(
    'Match',
    restaurant_id,
    dish.id,
    dish.name,
    dish.veg_type,
    dish.spice_level,
    dish.allergens,
  )
  const cart = await call('add_to_cart', { dish_id: dish.id, quantity: 1 })
  const otherCart = await call('view_cart', {}, other)
  assert.equal(otherCart.items.length, 0)
  assert.equal(cart.items.length, 1)
  console.log('Cart counts', cart.items.length, otherCart.items.length)
  const preview = await call('preview_order')
  assert(
    preview.total_paise < 30000 &&
      preview.eta_minutes <= 30 &&
      preview.items.length === 1 &&
      preview.items[0].id === dish.id,
  )
  console.log('Preview', preview.total_paise, 'paise', preview.eta_minutes, 'minutes')
  // This scripted simulator check approves only the verified fixture above.
  const { order_id, status } = await call('place_order', {
    confirmation_id: preview.confirmation_id,
    confirmed: true,
  })
  const tracked = await call('track_order', { order_id })
  assert.equal(tracked.order_id, order_id)
  const denied = await call('track_order', { order_id }, other, true)
  assert.equal(denied.code, 'ORDER')
  console.log('Order', order_id, status, 'tracked', tracked.status, 'foreign lookup', denied.code)
  console.log('Cancellation', (await call('cancel_order', { order_id })).status)
} finally {
  await other.close()
  await client.close()
}
