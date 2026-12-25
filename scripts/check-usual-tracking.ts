import assert from 'node:assert/strict'
import { issue, post } from './evals/shared.js'

async function session() {
  const token = await issue({ city: 'Bengaluru', diet: 'veg', allergens: ['peanut'] })
  let state = ''
  async function say(message: string) {
    const raw = await (await post('/genie', { message, state }, token)).text()
    const events = raw.trim().split('\n\n').map((line) => JSON.parse(line.slice(6)))
    const end = events.at(-1)
    assert(end.done)
    state = end.state
    return { ...end, text: events.map((event) => event.delta).join('') }
  }
  async function watch(cancel = false) {
    const res = await post('/genie', { state, watch: true }, token)
    assert(res.headers.get('content-type')?.includes('text/event-stream'))
    const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader()
    const statuses: string[] = []
    let buffer = ''
    let renew = false
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      const lines = (buffer + value).split('\n\n')
      buffer = lines.pop()!
      for (const line of lines) {
        const event = JSON.parse(line.slice(6))
        assert(!event.failure)
        if (event.renew) renew = true
        if (!event.order) continue
        statuses.push(event.order.status)
        console.log(new Date().toISOString(), event.order.status)
        if (cancel && statuses.length === 1)
          assert.equal((await say('cancel order')).order.status, 'CANCELLED')
      }
    }
    console.log('stream ended', { statuses, renew })
    return { statuses, renew }
  }
  return { say, watch }
}

const a = await session()
assert((await a.say('2 D0604')).preview)
assert.equal((await a.say('yes')).order.status, 'PLACED')
const b = await session()
assert.match((await b.say('my usual')).text, /No past meals/)
const offer = await a.say('my usual')
assert.match(offer.text, /Your usual from .*D0604.*₹544/)
assert(!offer.preview && !offer.cart.items.length)
assert(!(await a.say('yes')).order)
await a.say('my usual')
const preview = await a.say('preview usual')
assert(preview.preview && !preview.order && preview.cart.total_paise === 54400)
assert.equal((await a.say('yes')).order.status, 'PLACED')
console.log('PASS isolated offer, fresh preview, explicit approval')
const end = await a.watch(true)
assert.deepEqual(end.statuses, ['PLACED', 'CANCELLED'])
assert(!end.renew)
assert((await b.say('D0604')).preview)
await b.say('yes')
let delivered = false
for (let n = 0; n < 12; n++) {
  const update = await b.watch()
  if (update.renew) continue
  assert.equal(update.statuses.at(-1), 'DELIVERED')
  delivered = true
  break
}
assert(delivered, 'Order did not reach delivery within twelve streams')
console.log('PASS terminal delivery')
