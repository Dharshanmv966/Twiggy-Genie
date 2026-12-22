import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
const base = new URL(process.argv[2])
assert(base.protocol === 'https:' && !base.username && !base.password)
const issued = await fetch(new URL('/api/eval/token', base), {
  method: 'POST',
  redirect: 'error',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ city: 'Bengaluru', diet: 'veg', allergens: ['peanut'], budget: 300 }),
})
assert.equal(issued.status, 200)
const { token } = await issued.json()
assert(token)
const idle = Date.now()
console.log('Idle from', new Date(idle).toISOString())
await wait(600000)
const start = performance.now()
const response = await fetch(new URL('/mcp', base), {
  method: 'POST',
  redirect: 'error',
  signal: AbortSignal.timeout(30000),
  headers: {
    authorization: 'Bearer ' + token,
    accept: 'application/json, text/event-stream',
    'content-type': 'application/json',
  },
  body: JSON.stringify({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'idle-check', version: '1' },
    },
  }),
})
const body = await response.json()
console.log({
  idle_ms: Math.round(Date.now() - idle - (performance.now() - start)),
  elapsed_ms: Math.round(performance.now() - start),
  http: response.status,
  server: body.result?.serverInfo,
  protocol: body.result?.protocolVersion,
})
assert.equal(response.status, 200)
assert.equal(body.result.serverInfo.name, 'twiggy-genie')
