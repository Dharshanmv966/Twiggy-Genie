import { readFileSync } from 'node:fs'
import { dish, restaurant, ready, type DB } from '../src/db.js'

export async function seed(db: DB) {
  await db.transaction(async (tx) => {
    await tx.query('SELECT pg_advisory_xact_lock(7212026)')
    await tx.query('CREATE TABLE IF NOT EXISTS migrations(version integer PRIMARY KEY)')
    const { rows } = await tx.query('SELECT version FROM migrations ORDER BY version DESC')
    if (!rows.length) {
      const migration = readFileSync('migrations/001_commerce.sql', 'utf8')
      for (const statement of migration.split(';')) {
        if (statement.trim()) await tx.query(statement)
      }
      const read = (name: string) =>
        JSON.parse(readFileSync('data/twiggy_genie_v1/' + name + '.json', 'utf8'))
      const shops = restaurant.array().length(120).parse(read('restaurants'))
      const items = dish.array().length(3000).parse(read('dishes'))
      await tx.query(
        `INSERT INTO restaurants
        SELECT r->>'id', r->>'city', (r - 'id' - 'city')::text
        FROM jsonb_array_elements($1::jsonb) r`,
        [JSON.stringify(shops)],
      )
      await tx.query(
        `INSERT INTO dishes
        SELECT d->>'id', d->>'restaurant_id', (d->>'price')::int * 100,
        (d - 'id' - 'restaurant_id' - 'price')::text
        FROM jsonb_array_elements($1::jsonb) d`,
        [JSON.stringify(items)],
      )
      await tx.query('INSERT INTO migrations VALUES (1)')
    } else if (![1, 2].includes(Number(rows[0].version))) throw Error('Unsupported schema')
    if (rows[0]?.version !== 2) {
      for (const sql of readFileSync('migrations/002_limits.sql', 'utf8').split(';'))
        if (sql.trim()) await tx.query(sql)
      await tx.query('INSERT INTO migrations VALUES (2)')
    }
    if (!(await ready(tx))) throw Error('Incomplete catalogue')
  })
}
