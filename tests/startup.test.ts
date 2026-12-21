import { test, expect } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readFileSync } from 'node:fs'
import { once } from 'node:events'
import { openDatabase } from '../src/db.js'
import { app } from '../src/app.js'

test('fresh boot, isolated profiles, restart and incomplete catalogue', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'twiggy-test-'))
  const file = join(dir, 'db.sqlite')
  let db = openDatabase(file)
  const server = app(db).listen(0, '127.0.0.1')
  try {
    await once(server, 'listening')
    const addr = server.address()
    if (!addr || typeof addr === 'string') throw Error('Missing port')
    const url = 'http://127.0.0.1:' + addr.port
    expect((await fetch(url + '/health')).status).toBe(200)
    const issue = (diet: string) => fetch(url + '/api/eval/token', {
      method: 'POST', headers: {'content-type':'application/json'},
      body: JSON.stringify({diet, city:'Bengaluru', allergens:['peanut'], budget:500})
    })
    expect((await issue('invalid')).status).toBe(400)
    const a = await (await issue('veg')).json()
    const b = await (await issue('veg')).json()
    expect(a.token).toBeTruthy()
    expect(a.token).not.toEqual(b.token)
    expect(db.prepare('SELECT count(*) FROM users').pluck().get()).toBe(2)
    expect(db.prepare('SELECT price_paise FROM dishes WHERE id=?').pluck().get('D0001')).toBe(34300)
    db.exec("BEGIN; DELETE FROM dishes WHERE id='D0001'")
    expect((await fetch(url + '/health')).status).toBe(503)
    db.exec("ROLLBACK")
    db.close()
    db = openDatabase(file)
    expect(db.prepare('SELECT count(*) FROM users').pluck().get()).toBe(2)
    expect(db.prepare('SELECT count(*) FROM dishes').pluck().get()).toBe(3000)
    db.exec("DELETE FROM dishes WHERE id='D0001'")
    db.close()
    expect(() => openDatabase(file)).toThrow(/catalogue/)
  } finally {
    server.close()
    if (db.open) db.close()
    rmSync(dir, {recursive:true})
  }
})

test('all catalogue IDs survive repeated startup', () => {
  const dir = mkdtempSync(join(tmpdir(), 'twiggy-ids-'))
  try {
    for (let pass = 0; pass < 2; pass++) {
      const db = openDatabase(join(dir, 'db.sqlite'))
      try {
        for (const table of ['restaurants', 'dishes']) {
          const rows: {id:string}[] = JSON.parse(readFileSync('data/twiggy_genie_v1/'+table+'.json','utf8'))
          expect(db.prepare('SELECT id FROM '+table+' ORDER BY id').pluck().all())
            .toEqual(rows.map(row => row.id).sort())
        }
      } finally { db.close() }
    }
  } finally { rmSync(dir, {recursive:true}) }
})
