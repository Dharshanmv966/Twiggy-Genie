import { networkTimeout } from '../scripts/evals/timeout.js'
import { expect, test, vi } from 'vitest'
import { interpret } from '../src/genie/interpret.js'

test('paraphrase 15 setup and edit need no Gemini call', async () => {
  const model = vi.fn(async () => { throw Error('Unexpected Gemini call') })
  const emit = vi.fn()
  expect(await interpret('D0604', model, emit)).toEqual({ action: 'add', dish_id: 'D0604' })
  expect(await interpret('one more please', model, emit)).toEqual({ action: 'set' })
  expect(model).not.toHaveBeenCalled()
  expect(emit).not.toHaveBeenCalled()
})

test('only transport timeouts qualify for the live retry', () => {
  expect(networkTimeout(new DOMException('timed out', 'TimeoutError'))).toBe(true)
  expect(networkTimeout(new TypeError('fetch failed', { cause: { code: 'ETIMEDOUT' } }))).toBe(true)
  for (const error of [new Error('wrong quantity'), new Error('HTTP 503'), new TypeError('fetch failed'), new DOMException('abort', 'AbortError')])
    expect(networkTimeout(error)).toBe(false)
})
