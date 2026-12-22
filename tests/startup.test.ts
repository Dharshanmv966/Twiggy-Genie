import { test, expect } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readFileSync } from 'node:fs'
import { once } from 'node:events'
import { openDatabase } from './database.js'
import { app } from '../src/app.js'

test('fresh boot, isolated profiles, restart and incomplete catalogue', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'twiggy-test-'))
  const file = join(dir, 'db.pg')
  let db = await openDatabase(file)
  const server = app(db).listen(0, '127.0.0.1')
  try {
    await once(server, 'listening')
    const addr = server.address()
    if (!addr || typeof addr === 'string') throw Error('Missing port')
    const url = 'http://127.0.0.1:' + addr.port
    expect((await fetch(url + '/health')).status).toBe(200)
    const issue = (diet: string) =>
      fetch(url + '/api/eval/token', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ diet, city: 'Bengaluru', allergens: ['peanut'], budget: 500 }),
      })
    expect((await issue('invalid')).status).toBe(400)
    const a = await (await issue('veg')).json()
    const b = await (await issue('veg')).json()
    expect(a.token).toBeTruthy()
    expect(a.token).not.toEqual(b.token)
    expect((await db.query('SELECT count(*)::int AS n FROM users')).rows[0].n).toBe(2)
    expect(
      (await db.query('SELECT price_paise FROM dishes WHERE id=$1', ['D0001'])).rows[0].price_paise,
    ).toBe(34300)
    await db.close()
    db = await openDatabase(file)
    expect((await db.query('SELECT count(*)::int AS n FROM users')).rows[0].n).toBe(2)
    expect((await db.query('SELECT count(*)::int AS n FROM dishes')).rows[0].n).toBe(3000)
    await db.query("DELETE FROM dishes WHERE id='D0001'")
    const broken = app(db).listen(0, '127.0.0.1')
    await once(broken, 'listening')
    const port = (broken.address() as import('node:net').AddressInfo).port
    try {
      expect((await fetch('http://127.0.0.1:' + port + '/health')).status).toBe(503)
    } finally {
      broken.close()
    }
    await db.close()
    await expect(openDatabase(file)).rejects.toThrow(/catalogue/)
  } finally {
    server.close()
    rmSync(dir, { recursive: true })
  }
})

test('all catalogue IDs survive repeated startup', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'twiggy-ids-'))
  try {
    for (let pass = 0; pass < 2; pass++) {
      const db = await openDatabase(join(dir, 'db.pg'))
      try {
        for (const table of ['restaurants', 'dishes']) {
          const rows: { id: string }[] = JSON.parse(
            readFileSync('data/twiggy_genie_v1/' + table + '.json', 'utf8'),
          )
          expect(
            (await db.query('SELECT id FROM ' + table + ' ORDER BY id')).rows.map((r) => r.id),
          ).toEqual(rows.map((row) => row.id).sort())
        }
      } finally {
        await db.close()
      }
    }
  } finally {
    rmSync(dir, { recursive: true })
  }
})
