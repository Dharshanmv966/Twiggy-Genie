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
export type Row = { id: number; turns: Turn[]; ms: number }
const intents: Intent[] = read('intents')
async function task(i: Intent): Promise<Row> {
  const token = await issue(i.profile)
  let state = ''
  const turns: Turn[] = []
  const start = performance.now()
  async function say(message: string) {
    const res = await post('/genie', { message, state }, token)
    const events = (await res.text())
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
    t = await say('yes')
    if (t.preview && !t.placed && t.question === 'second_ack') await say('yes')
  }
  return { id: i.id, turns, ms: Math.round(performance.now() - start) }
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
  for (let attempt = 0; ; attempt++) {
    try {
      const row = await task(i)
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
      const dropped =
        e instanceof Error && (e.name === 'TimeoutError' || e.message === 'fetch failed')
      if (dropped && attempt === 0) {
        console.warn('Transport failure at', i.id, '— restarting once with a new user')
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
