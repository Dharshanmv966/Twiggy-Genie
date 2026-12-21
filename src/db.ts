import Database from 'better-sqlite3'
import { mkdirSync, readFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { z } from 'zod'

export type DB = Database.Database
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

function seed(db: DB) {
  const read = (name: string) =>
    JSON.parse(readFileSync('data/twiggy_genie_v1/' + name + '.json', 'utf8'))
  const restaurants = restaurant.array().length(120).parse(read('restaurants'))
  const dishes = dish.array().length(3000).parse(read('dishes'))
  db.exec(`
    CREATE TABLE restaurants(id TEXT PRIMARY KEY, city TEXT NOT NULL, details TEXT NOT NULL);
    CREATE TABLE dishes(id TEXT PRIMARY KEY, restaurant_id TEXT NOT NULL REFERENCES restaurants,
      price_paise INTEGER NOT NULL, details TEXT NOT NULL);
    CREATE INDEX menu ON dishes(restaurant_id);
    CREATE TABLE users(id INTEGER PRIMARY KEY, profile TEXT NOT NULL, budget_paise INTEGER NOT NULL);
    CREATE TABLE tokens(digest TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users, expires TEXT NOT NULL);
    PRAGMA user_version = 1;
  `)
  const addRestaurant = db.prepare('INSERT INTO restaurants VALUES (?,?,?)')
  for (const { id, city, ...details } of restaurants)
    addRestaurant.run(id, city, JSON.stringify(details))
  const addDish = db.prepare('INSERT INTO dishes VALUES (?,?,?,?)')
  for (const { id, restaurant_id, price, ...details } of dishes)
    addDish.run(id, restaurant_id, price * 100, JSON.stringify(details))
}

export function ready(db: DB) {
  return (
    db
      .prepare('SELECT (SELECT count(*) FROM restaurants)=120 AND (SELECT count(*) FROM dishes)=3000')
      .pluck()
      .get() === 1
  )
}

export function openDatabase(path: string): DB {
  mkdirSync(dirname(path), { recursive: true })
  const db = new Database(path)
  try {
    db.pragma('foreign_keys = ON')
    db.pragma('journal_mode = WAL')
    db.transaction(() => {
      const version = db.pragma('user_version', { simple: true })
      if (version === 0) seed(db)
      if (version === 0 || version === 1)
        db.exec(`
        CREATE TABLE accounts(email TEXT PRIMARY KEY, user_id INTEGER UNIQUE NOT NULL REFERENCES users,
          salt TEXT NOT NULL, password_hash TEXT NOT NULL);
        CREATE TABLE cart(user_id INTEGER NOT NULL REFERENCES users, dish_id TEXT NOT NULL REFERENCES dishes,
          quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 99), PRIMARY KEY(user_id,dish_id));
        CREATE TABLE previews(user_id INTEGER PRIMARY KEY REFERENCES users, id TEXT UNIQUE NOT NULL,
          quote TEXT NOT NULL, expires TEXT NOT NULL, prompted INTEGER NOT NULL DEFAULT 0);
        CREATE TABLE orders(id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users,
          quote TEXT NOT NULL, placed_at TEXT NOT NULL, step_seconds INTEGER NOT NULL,
          cancelled_at TEXT, confirmation TEXT UNIQUE NOT NULL, retry_key TEXT,
          UNIQUE(user_id,retry_key));
        PRAGMA user_version = 2;
      `)
      else if (version !== 2) throw Error('Unsupported schema')
      if (!ready(db)) throw Error('Incomplete catalogue')
    }).immediate()
    return db
  } catch (error) {
    db.close()
    throw error
  }
}
