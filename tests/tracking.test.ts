import { afterEach, expect, test, vi } from 'vitest'
import { trackWhileActive } from '../web/tracking.js'

function setup() {
  vi.useFakeTimers()
  const page = Object.assign(new EventTarget(), { hidden: false })
  const browser = new EventTarget()
  vi.stubGlobal('document', page)
  vi.stubGlobal('window', browser)
  const poll = vi.fn(async (_signal: AbortSignal) => {})
  const stop = trackWhileActive(poll)
  return { page, browser, poll, stop }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('idle tracking stops even if successful status updates arrive, then resumes on input', async () => {
  const { poll, browser, stop } = setup()
  await vi.advanceTimersByTimeAsync(89000)
  expect(poll).toHaveBeenCalledTimes(5)
  await vi.advanceTimersByTimeAsync(600000)
  expect(poll).toHaveBeenCalledTimes(5)
  expect(vi.getTimerCount()).toBe(0)
  browser.dispatchEvent(new Event('keydown'))
  await vi.advanceTimersByTimeAsync(15000)
  expect(poll).toHaveBeenCalledTimes(6)
  stop()
})

test('hidden tabs, page exit and unmount cancel tracking and do not leak timers', async () => {
  const { page, browser, poll, stop } = setup()
  poll.mockImplementationOnce(() => new Promise<void>(() => {}))
  await vi.advanceTimersByTimeAsync(30000)
  expect(poll).toHaveBeenCalledTimes(1)
  page.hidden = true
  page.dispatchEvent(new Event('visibilitychange'))
  expect(poll.mock.calls[0][0].aborted).toBe(true)
  browser.dispatchEvent(new Event('pointerdown'))
  await vi.advanceTimersByTimeAsync(600000)
  expect(poll).toHaveBeenCalledTimes(1)
  page.hidden = false
  page.dispatchEvent(new Event('visibilitychange'))
  await vi.advanceTimersByTimeAsync(15000)
  expect(poll).toHaveBeenCalledTimes(2)
  browser.dispatchEvent(new Event('pagehide'))
  await vi.advanceTimersByTimeAsync(60000)
  expect(poll).toHaveBeenCalledTimes(2)
  stop()
  browser.dispatchEvent(new Event('pageshow'))
  browser.dispatchEvent(new Event('keydown'))
  expect(vi.getTimerCount()).toBe(0)
})

test('an interrupted stream falls back to polling and renewed streams stop on idle', async () => {
  vi.useFakeTimers()
  const page = Object.assign(new EventTarget(), { hidden: false })
  vi.stubGlobal('document', page)
  vi.stubGlobal('window', new EventTarget())
  const poll = vi.fn(async () => {})
  const watch = vi.fn(async (_signal: AbortSignal) => false)
  const stop = trackWhileActive(poll, watch)
  await vi.advanceTimersByTimeAsync(15000)
  expect(watch).toHaveBeenCalledTimes(1)
  expect(poll).toHaveBeenCalledTimes(1)
  page.hidden = true
  page.dispatchEvent(new Event('visibilitychange'))
  watch.mockImplementation(() => new Promise<boolean>(() => {}))
  page.hidden = false
  page.dispatchEvent(new Event('visibilitychange'))
  await vi.advanceTimersByTimeAsync(90000)
  expect(watch.mock.calls[1][0].aborted).toBe(true)
  expect(vi.getTimerCount()).toBe(0)
  stop()
})
