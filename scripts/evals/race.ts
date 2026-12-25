import assert from 'node:assert/strict'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { base, issue } from './shared.js'

const token = await issue({ city: 'Bengaluru', diet: 'veg', allergens: [] })
const client = new Client({ name: 'duplicate-check', version: '1' })
try {
  await client.connect(
    new StreamableHTTPClientTransport(new URL('/mcp', base), {
      requestInit: { headers: { authorization: 'Bearer ' + token }, redirect: 'error' },
    }),
  )
  const call = (name: string, args = {}) => client.callTool({ name, arguments: args })
  await call('add_to_cart', { dish_id: 'D0604' })
  const q = (await call('preview_order')).structuredContent as Record<string, unknown>
  assert(q?.confirmation_id && q.total_paise === 27200)
  const place = () => call('place_order', { confirmation_id: q.confirmation_id, confirmed: true })
  const pair = await Promise.all([place(), place()])
  const results = pair
    .map((r) => {
      const data = r.structuredContent as Record<string, unknown>
      return data.code ?? data.status
    })
    .sort()
  assert.deepEqual(results, ['PLACED', 'PREVIEW'])
  console.log('Unkeyed concurrent requests', results)
} finally {
  await client.close()
}
