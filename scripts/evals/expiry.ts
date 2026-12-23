import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { run, type Step } from './assistant.js'
export async function expiry() {
  // Keep the preview in memory on its own MCP connection while the other tasks run.
  async function* steps(): AsyncGenerator<Step, void, Record<string, any>> {
    const cart = yield ['add_to_cart', { dish_id: 'D0604' }]
    const q = yield ['preview_order']
    const expires = Date.parse(q.expires)
    assert(expires > Date.now())
    console.log('Waiting for real preview expiry', q.expires)
    await wait(Math.max(601000, expires - Date.now() + 1500))
    yield ['place_order', { confirmation_id: q.confirmation_id, confirmed: true }, 'PREVIEW']
    assert.deepEqual(yield ['view_cart'], cart)
  }
  await run({}, steps())
}
