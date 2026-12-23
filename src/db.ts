import pg from 'pg'
import { z } from 'zod'

export const restaurant = z.strictObject({
  id: z.string().regex(/^R[0-9]{3}$/),
  name: z.string(),
  city: z.string(),
  cuisine: z.string(),
  description: z.string(),
  lat: z.number(),
  lng: z.number(),
  rating: z.number(),
  open_hours: z.string(),
  is_open: z.boolean(),
  price_band: z.int(),
})
export const dish = z.strictObject({
  id: z.string().regex(/^D[0-9]{4}$/),
  restaurant_id: restaurant.shape.id,
  name: z.string(),
  veg_type: z.enum(['veg', 'egg', 'nonveg']),
  jain_friendly: z.boolean(),
  spice_level: z.int().min(0).max(5),
  allergens: z.array(z.string()).nullable().catch(null),
  price: z.int().positive(),
  prep_minutes: z.int().positive(),
  rating: z.number(),
})

export interface SQL {
  query(sql: string, args?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>
}
export interface DB extends SQL {
  transaction<T>(fn: (tx: SQL) => Promise<T>): Promise<T>
  close(): Promise<void>
}

export function openDatabase(): DB {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) throw Error('Set DATABASE_URL')
  const pool = new pg.Pool({
    connectionString,
    max: 3,
    connectionTimeoutMillis: 4000,
    query_timeout: 5000,
    idleTimeoutMillis: 10000,
  })
  pool.on('error', () => console.error('Idle database connection lost'))
  return {
    query: (sql, args) => pool.query(sql, args),
    async transaction(fn) {
      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        const value = await fn(client)
        await client.query('COMMIT')
        return value
      } catch (error) {
        await client.query('ROLLBACK')
        throw error
      } finally {
        client.release()
      }
    },
    close: () => pool.end(),
  }
}

export async function ready(db: SQL) {
  const result = await firstRead(() =>
    db.query(
      'SELECT (SELECT count(*) FROM restaurants)=120 AND (SELECT count(*) FROM dishes)=3000 AS ok',
    ),
  )
  return result.rows[0].ok === true
}

// Only entry-point SELECTs qualify. Never replay a write or transaction after a lost response.
export async function firstRead<T>(read: () => Promise<T>): Promise<T> {
  try {
    return await read()
  } catch (error) {
    const e = error as { code?: string; message?: string }
    if (
      !/^(ECONNRESET|ETIMEDOUT|EAI_AGAIN|ECONNREFUSED|EPIPE|57P0[123]|08...|53300)$/.test(
        e.code ?? '',
      ) &&
      !/connection terminated|timeout exceeded when trying to connect|query read timeout|timeout expired/i.test(
        e.message ?? '',
      )
    )
      throw error
    console.warn('Retrying transient database read')
    await new Promise((resolve) => setTimeout(resolve, 200))
    return read()
  }
}
