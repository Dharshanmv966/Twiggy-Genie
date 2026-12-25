import type { Cart, Order } from '../src/genie/client.js'
export type EventData = {
  tool?: string
  args?: object
  summary?: string
  error?: boolean
  progress?: string
  delta?: string
  cart?: Cart
  order?: Order
  preview?: boolean
  renew?: boolean
  done?: boolean
  state?: string
  failure?: string
}
export const demo = {
  city: 'Bengaluru',
  diet: 'veg',
  budget: 5000,
  allergens: ['peanut'],
  address: 'Demo office, Bengaluru',
}
export async function post(path: string, body: unknown, signal?: AbortSignal) {
  const deadline = AbortSignal.timeout(56000)
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-genie': '1' },
    body: JSON.stringify(body),
    signal: signal ? AbortSignal.any([deadline, signal]) : deadline,
  })
  if (!res.ok)
    throw new Error(
      res.status === 429
        ? 'Too many requests. Please wait a minute.'
        : (await res.json().catch(() => ({}))).message || 'Sign in or start a new demo.',
    )
  return res
}
export async function stream(
  message: string,
  state: string,
  poll: boolean | 'watch',
  onEvent: (event: EventData) => void,
  signal?: AbortSignal,
) {
  const response = await post('/genie', { message, state, poll: poll === true, watch: poll === 'watch' }, signal)
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += value
    const events = buffer.split('\n\n')
    buffer = events.pop()!
    for (const line of events) {
      const data = JSON.parse(line.slice(6))
      if (data.failure) throw new Error(data.failure)
      onEvent(data)
    }
  }
}
