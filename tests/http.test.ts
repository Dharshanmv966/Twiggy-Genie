import { expect, test } from 'vitest'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { app } from '../src/app.js'
import { openDatabase } from './database.js'

test('HTTP accounts, isolation, confirmation and restart', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'twiggy-http-'))
  const file = join(dir, 'orders.pg')
  let db = await openDatabase(file)
  let server = app(db).listen(0, '127.0.0.1')
  async function request(
    path: string,
    token = '',
    body?: unknown,
    status = 200,
    method = body ? 'POST' : 'GET',
  ) {
    const addr = server.address()
    if (!addr || typeof addr === 'string') throw Error('Not listening')
    const response = await fetch('http://127.0.0.1:' + addr.port + '/api/' + path, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify(body),
    })
    expect(response.status, path).toBe(status)
    return response.json()
  }
  try {
    await once(server, 'listening')
    const credentials = { email: 'test@example.org', password: randomUUID() }
    const profile = {
      diet: 'veg',
      city: 'Bengaluru',
      address: 'Office',
      allergens: ['peanut'],
      budget: 500,
    }
    const a = (await request('signup', '', { ...credentials, profile }, 201)).token
    await request('login', '', { ...credentials, password: randomUUID() }, 401)
    const b = (await request('eval/token', '', profile)).token
    await request('cart', '', undefined, 401)
    expect(await request('profile', a)).toEqual(profile)
    await request('cart', a, { dish_id: 'D0001', quantity: 1, total: 0 }, 400, 'PUT')
    const line = { dish_id: 'D0001', quantity: 1 }
    await request('cart', a, line, 200, 'PUT')
    await request('cart', b, { ...line, quantity: 0 }, 404, 'PUT')
    expect((await request('cart', b)).items).toEqual([])
    const quote = await request('orders/preview', a, {})
    expect(quote.total_paise).toBe(34300)
    const body = { confirmation_id: quote.confirmation_id, confirmed: true }
    await request('orders', a, { confirmed: true }, 400)
    await request('orders', a, { ...body, confirmed: false }, 400)
    await request('orders', b, body, 409)
    const order = await request('orders', a, body)
    await request('orders', a, body, 409)
    const path = 'orders/' + order.order_id
    await request(path, b, undefined, 404)
    await request(path + '/cancel', b, {}, 404)
    await new Promise<void>((resolve) => server.close(() => resolve()))
    await db.close()
    db = await openDatabase(file)
    server = app(db).listen(0, '127.0.0.1')
    await once(server, 'listening')
    const again = (await request('login', '', credentials)).token
    expect(await request('profile', again)).toEqual(profile)
    expect((await request(path, again)).quote).toEqual(order.quote)
    expect((await request(path + '/cancel', again, {})).status).toBe('CANCELLED')
    await db.query("UPDATE tokens SET expires='2000-01-01T00:00:00Z'")
    await request('profile', again, undefined, 401)
  } finally {
    server.close()
    await db.close()
    rmSync(dir, { recursive: true })
  }
})
