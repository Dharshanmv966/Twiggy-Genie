import { once } from 'node:events'
import { test, expect } from 'vitest'
import { app } from '../src/app.js'
import type { DB } from '../src/db.js'

test.each([true, false])(
  'only the Vercel handler trusts the edge address (vercel=%s)',
  async (vercel) => {
    // Missing login fields exercise the limiter without touching the database.
    const server = app({} as DB, vercel).listen(0, '127.0.0.1')
    try {
      await once(server, 'listening')
      const url =
        'http://127.0.0.1:' +
        (server.address() as import('node:net').AddressInfo).port +
        '/api/login'
      const login = async (ip: string) =>
        (
          await fetch(url, {
            method: 'POST',
            headers: {
              'x-forwarded-for': ip,
              forwarded: 'for=192.0.2.10',
              'content-type': 'application/json',
            },
            body: '{}',
          })
        ).status
      for (let i = 0; i < 12; i++) expect(await login('192.0.2.1')).toBe(400)
      expect(await login('192.0.2.1')).toBe(429)
      expect(await login('192.0.2.2')).toBe(vercel ? 400 : 429)
    } finally {
      server.close()
    }
  },
)

import { openDatabase } from './database.js'
test('shared demo limits survive token changes, grader burst stays independent', async () => {
  const db = await openDatabase()
  const servers = [app(db, true).listen(0), app(db, true).listen(0)]
  try {
    const issue = (n: number, cookie?: string, ip = '192.0.2.1') =>
      fetch(
        'http://localhost:' +
          (servers[n % 2].address() as import('node:net').AddressInfo).port +
          '/api/eval/token',
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-forwarded-for': ip,
            ...(cookie === undefined ? {} : { 'x-genie': '1', cookie }),
          },
          body: JSON.stringify({ city: 'Bengaluru', diet: 'veg', allergens: [], budget: 500 }),
        },
      )
    const first = await issue(0, '')
    const cookie = first.headers
      .getSetCookie()
      .find((c) => c.startsWith('demo_id='))!
      .split(';')[0]
    for (let n = 1; n < 10; n++) expect((await issue(n, cookie)).status).toBe(200)
    expect((await issue(10, cookie, '192.0.2.2')).status).toBe(429)
    const tokens = new Set()
    for (let n = 0; n < 30; n++) {
      const r = await issue(n)
      expect(r.status).toBe(200)
      tokens.add((await r.json()).token)
    }
    expect(tokens.size).toBe(30)
    await db.query("UPDATE request_limits SET expires_at=now()-interval '1 minute'")
    expect((await issue(0, cookie)).status).toBe(200)
    expect((await db.query('SELECT * FROM request_limits')).rows).toHaveLength(2)
  } finally {
    servers.forEach((s) => s.close())
    await db.close()
  }
})

test('chat enforces both IP and session across concurrent writes', async () => {
  const db = await openDatabase()
  const server = app(db, true).listen(0)
  try {
    const attempt = async (ip: string, token: string) =>
      (
        await fetch(
          'http://localhost:' +
            (server.address() as import('node:net').AddressInfo).port +
            '/genie',
          {
            method: 'POST',
            headers: {
              'x-forwarded-for': ip,
              'x-genie': '1',
              authorization: 'Bearer ' + token,
              'content-type': 'application/json',
            },
            body: '{"invalid":true}',
          },
        )
      ).status
    const results = await Promise.all(
      Array.from({ length: 31 }, () => attempt('192.0.2.1', 'same')),
    )
    expect(results.filter((x) => x === 400)).toHaveLength(30)
    expect(await attempt('192.0.2.2', 'same')).toBe(429)
    for (let i = 31; i < 100; i++) expect(await attempt('192.0.2.1', 'other' + i)).toBe(400)
    expect(await attempt('192.0.2.1', 'fresh')).toBe(429)
  } finally {
    server.close()
    await db.close()
  }
})
