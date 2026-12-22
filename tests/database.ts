import { PGlite } from '@electric-sql/pglite'
import { seed } from '../scripts/migrate.js'
import type { DB } from '../src/db.js'

export async function openDatabase(path?: string) {
  const pg = new PGlite(path)
  const db: DB = {
    query: (sql, args) => pg.query(sql, args),
    transaction: (fn) => pg.transaction((tx) => fn(tx)),
    close: () => pg.close(),
  }
  try {
    await seed(db)
    return db
  } catch (e) {
    await db.close()
    throw e
  }
}
