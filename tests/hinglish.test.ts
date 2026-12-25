import { afterAll, beforeAll, expect, test } from 'vitest'
import { once } from 'node:events'
import { app } from '../src/app.js'
import { openDatabase } from './database.js'
import type { DB } from '../src/db.js'

let db: DB, server: import('node:http').Server, base: string
beforeAll(async () => {
  if (process.env.CHECK_LIVE_HINGLISH === '1') {
    base = 'https://twiggy-genie-nine-phi.vercel.app'
    return
  }
  db = await openDatabase()
  server = app(db, false, async () => { throw Error('Unexpected model call') }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  base = 'http://127.0.0.1:' + (server.address() as import('node:net').AddressInfo).port
})
afterAll(async () => {
  server?.close()
  await db?.close()
})

// Start permissive so that a profile default cannot hide a lost constraint.
async function session() {
  const headers = { 'content-type': 'application/json' }
  const login = await fetch(base + '/api/eval/token', {
    method: 'POST', headers,
    body: JSON.stringify({ city: 'Bengaluru', diet: 'nonveg', allergens: [], budget: 5000 }),
  })
  expect(login.ok).toBe(true)
  const { token } = await login.json()
  let state = ''
  return async (message: string) => {
    const res = await fetch(base + '/genie', {
      method: 'POST',
      headers: { ...headers, authorization: 'Bearer ' + token, 'x-genie': '1' },
      body: JSON.stringify({ message, state }),
    })
    expect(res.ok).toBe(true)
    const events = (await res.text()).trim().split('\n\n').map((s) => JSON.parse(s.slice(6)))
    const end = events.at(-1)
    expect(end.done).toBe(true)
    state = end.state
    return { ...end, edit: events.find((e) => e.tool === 'add_to_cart') }
  }
}

test('veg, peanut, spice and budget survive together and haan never places', async () => {
  const say = await session()
  const p = await say('kuch spicy chahiye, 300 ke andar, peanut nahi, main veg hoon')
  expect(p.edit.args.limits).toMatchObject({ diet: 'veg', allergens: ['peanut'], max_price: 300 })
  expect(p.preview).toBe(true)
  expect(p.order).toBeUndefined()
  const item = p.cart.items[0]
  expect(item.veg_type).toBe('veg')
  expect(item.allergens).not.toContain('peanut')
  expect(item.spice_level).toBeGreaterThanOrEqual(3)
  expect(p.cart.total_paise).toBeLessThanOrEqual(30000)
  expect((await say('haan')).order).toBeUndefined()
  expect((await say('preview')).preview).toBe(true)
  expect((await say('yes')).order.status).toBe('PLACED')
})

test('Jain and both nut exclusions apply together', async () => {
  const say = await session()
  const p = await say('mujhe Jain khana chahiye, bina nuts ke')
  expect(p.preview).toBe(true)
  expect(p.cart.items[0].jain_friendly).toBe(true)
  expect(p.edit.args.limits).toMatchObject({ diet: 'jain', allergens: ['peanut', 'tree_nut'] })
})

test.each([
  ['D0604 chahiye, doodh nahi', 'UNAVAILABLE'],
  ['D0604 chahiye 29 minute ke andar', 'UNAVAILABLE'],
  ['2 D0604 chahiye, 500 rupaye ke andar', 'BUDGET'],
])('reject unsafe request %s', async (text, code) => {
  const say = await session()
  const p = await say(text)
  expect(p.edit.code).toBe(code)
  expect(p.cart.items).toEqual([])
  expect(p.order).toBeUndefined()
  expect(p.preview).toBe(false)
})
