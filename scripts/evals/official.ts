import { setTimeout as wait } from 'node:timers/promises'
import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs'
import { report } from './report.js'
import { read } from './catalogue.js'
import { base, issue, post, Quota } from './shared.js'
import type { Cart } from '../../src/genie/client.js'

export type Intent = {
  id: number
  text: string
  profile: { city: string; diet: string; allergens: string[]; budget?: number }
  expect: Record<string, boolean | string | number>
}
export type Turn = {
  cart?: Cart
  placed?: Cart
  status?: string
  preview: boolean
  question?: string
  options: string[]
  tools: string[]
  failure?: string
  inputs: number
  outputs: number
  model?: string
  missing: boolean
}
export type Row = { id: number; turns: Turn[]; ms: number; drops?: number }
const intents: Intent[] = read('intents')
function isDrop(e: unknown): e is Error {
  return (
    e instanceof Error &&
    (['TimeoutError', 'AbortError'].includes(e.name) ||
      ['fetch failed', 'terminated'].includes(e.message) ||
      /HTTP (502|503|504)$/.test(e.message))
  )
}
async function task(i: Intent, stats: { drops: number }): Promise<Row> {
  async function request<T>(phase: string, send: () => Promise<T>): Promise<T> {
    for (let n = 0; ; n++) {
      const started = Date.now()
      try {
        return await send()
      } catch (e) {
        if (!isDrop(e)) throw e
        stats.drops++
        console.warn(
          'Transport failure',
          new Date().toISOString(),
          i.id,
          phase,
          Date.now() - started,
          'ms',
          e.name,
          (e.cause as { code?: string })?.code ?? e.message,
        )
        // Only token creation and idempotent checkout can safely repeat in place.
        if (n || phase === 'request' || phase === 'selection') throw e
        await wait(1500)
      }
    }
  }
  const token = await request('token', () => issue(i.profile))
  let state = ''
  const turns: Turn[] = []
  const start = performance.now()
  async function say(message: string) {
    const phase = message === 'yes' ? 'approval' : turns.length ? 'selection' : 'request'
    const raw = await request(phase, async () =>
      (await post('/genie', { message, state }, token)).text(),
    )
    const events = raw
      .trim()
      .split('\n\n')
      .map((l) => JSON.parse(l.slice(6)))
    const end = events.at(-1)
    if (end.failure && events.some((e) => e.rateLimited)) throw new Quota()
    state = end.state
    const q = events.find((e) => e.question)
    const usages = events.filter((e) => e.usage)
    const t: Turn = {
      cart: end.cart,
      placed: end.order?.quote,
      status: end.order?.status,
      preview: !!end.preview,
      question: q?.question,
      options: q?.options ?? [],
      tools: events.filter((e) => e.tool).map((e) => e.tool + (e.error ? '/' + e.code : '')),
      failure: end.failure ?? (!end.done ? 'incomplete' : undefined),
      inputs: usages.reduce((s, e) => s + e.usage.input, 0),
      outputs: usages.reduce((s, e) => s + e.usage.output, 0),
      model: events.find((e) => e.model)?.model,
      missing:
        events.some((e) => e.usage === null) ||
        (!usages.length && events.some((e) => e.model || e.failure)),
    }
    turns.push(t)
    return t
  }
  let t = await say(i.text)
  // Resolve a duplicate by choosing the first offered ID, preserving requested portions.
  if (t.question === 'selection' && t.options.length && !t.cart?.items.length && !t.placed)
    t = await say((/for two/i.test(i.text) ? '2 ' : '') + t.options[0])
  if (t.preview && !t.placed) {
    // Never recreate an order under another account after an uncertain checkout.
    try {
      t = await say('yes')
      if (t.preview && !t.placed && t.question === 'second_ack') await say('yes')
    } catch {
      turns.push({
        preview: false,
        options: [],
        tools: [],
        inputs: 0,
        outputs: 0,
        missing: true,
        failure: 'Approval response unavailable',
      })
    }
  }
  return { id: i.id, turns, drops: stats.drops, ms: Math.round(performance.now() - start) }
}

mkdirSync('.eval', { recursive: true })
// A focused regression run must never overwrite the main benchmark.
const subset = process.argv.find((s) => s.startsWith('--ids='))?.slice(6)
const ids = subset?.split(',').map(Number)
if (ids?.some((id) => !intents.some((i) => i.id === id)))
  throw new Error('Choose official intent IDs 1–40')
const suffix = ids ? '-' + ids.join('-') : ''
const path = '.eval/' + new URL(base).host.replace(':', '-') + suffix + '.json'
const rows: Row[] =
  existsSync(path) && !process.argv.includes('--fresh')
    ? JSON.parse(readFileSync(path, 'utf8'))
    : []
console.log(base, rows.length, 'saved tasks')
for (const i of intents) {
  if (ids && !ids.includes(i.id)) continue
  if (rows.some((r) => r.id === i.id) || process.argv.includes('--report')) continue
  const start = Date.now()
  const stats = { drops: 0 }
  for (let attempt = 0; ; attempt++) {
    try {
      const row = await task(i, stats)
      rows.push(row)
      writeFileSync(path + '.tmp', JSON.stringify(rows))
      renameSync(path + '.tmp', path)
      console.log(
        i.id,
        row.ms,
        'ms',
        row.turns
          .map((t) =>
            [t.tools.join(','), t.question ?? t.status ?? t.failure, t.inputs, t.outputs].join(' '),
          )
          .join(' | '),
      )
      break
    } catch (e) {
      if (isDrop(e) && attempt === 0) {
        console.warn('Pre-approval interruption at', i.id, '— restarting once with a new user')
        await wait(7000)
        continue
      }
      if (!(e instanceof Quota) || attempt >= 2 || e.seconds > 120) {
        console.error(
          'Paused at',
          i.id,
          '— rerun to resume.',
          e instanceof Error ? e.message : 'transport error',
        )
        process.exitCode = 1
        break
      }
      const seconds = Math.max(e.seconds, 30 * 2 ** attempt)
      console.warn('429, backing off', seconds, 'seconds')
      await wait(seconds * 1000)
    }
  }
  if (process.exitCode) break
  await wait(Math.max(0, 6500 - (Date.now() - start)))
}
if (rows.length) report(base, intents, rows, suffix)
