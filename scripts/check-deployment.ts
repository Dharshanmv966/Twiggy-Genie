import assert from 'node:assert/strict'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { z } from 'zod'

const expected = [
  'search_restaurants', 'get_menu', 'add_to_cart', 'view_cart',
  'preview_order', 'place_order', 'track_order', 'cancel_order'
]
const base = new URL(z.url().parse(process.argv[2]))
assert(base.protocol === 'https:' ||
  (base.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(base.hostname)),
  'Use HTTPS outside localhost')
assert(!base.username && !base.password && base.href === base.origin + '/', 'Pass only the origin')

const post = (path: string, body: unknown) => fetch(new URL(path, base), {
  method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
  headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
  body: JSON.stringify(body)
})
const started = Date.now()
// Check MCP first so a health probe cannot hide its initial response time.
const denied = await post('/mcp', { jsonrpc: '2.0', id: 1, method: 'initialize',
  params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'probe', version: '1' } } })
assert.equal(denied.status, 401, 'Anonymous MCP initialization must be denied')
console.log('MCP returned 401 in', Date.now() - started, 'ms')

const health = await fetch(new URL('/health', base), { redirect: 'error', signal: AbortSignal.timeout(10000) })
assert.equal(health.status, 200)
assert.match(health.headers.get('content-type') ?? '', /application\/json/)
await health.json()
console.log('Health returned JSON')

async function issue() {
  const response = await post('/api/eval/token', {
    diet: 'veg', allergens: ['peanut'], city: 'Bengaluru', budget: 500
  })
  assert(response.ok, 'Token request failed with HTTP ' + response.status)
  return z.object({ token: z.string().min(1) }).parse(await response.json()).token
}
const token = await issue()
assert(token !== await issue(), 'Repeated profiles received identical tokens')
const client = new Client({ name: 'twiggy-check', version: '1' })
try {
  await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', base), {
    requestInit: { headers: { authorization: 'Bearer ' + token }, redirect: 'error' }
  }), { timeout: 10000 })
  const { tools } = await client.listTools(undefined, { timeout: 10000 })
  assert.deepEqual(tools.map(t => t.name).sort(), expected.sort())
  for (const t of tools) assert(t.inputSchema && t.outputSchema, 'Missing schema for ' + t.name)
  console.log('Authenticated MCP tools with schemas:', tools.map(t => t.name).join(', '))
} finally {
  await client.close()
}
