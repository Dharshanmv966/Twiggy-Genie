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
        'http://127.0.0.1:' + (server.address() as import('node:net').AddressInfo).port + '/api/login'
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
