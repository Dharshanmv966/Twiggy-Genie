import { z } from 'zod'
import { Problem, allergen, allergens, diet, rupees, type Profile } from './auth.js'
import { dish, restaurant, type SQL } from './db.js'

type Point = { lat: number; lng: number }
export function travel(a: Point, b: Point) {
  const east = (a.lng - b.lng) * Math.cos(((a.lat + b.lat) * Math.PI) / 360)
  return Math.ceil(3 * 111.195 * Math.hypot(a.lat - b.lat, east))
}

type Evidence = { veg_type?: unknown; jain_friendly?: unknown; allergens?: unknown }
const declarations = z.array(allergen)
export function eligible(item: Evidence, p: Pick<Profile, 'diet' | 'allergens'>) {
  const kind = item.veg_type
  if (kind !== 'veg' && kind !== 'egg' && kind !== 'nonveg') return false
  if (p.diet === 'veg' && kind !== 'veg') return false
  if (p.diet === 'jain' && (kind !== 'veg' || item.jain_friendly !== true)) return false
  if (p.diet === 'eggetarian' && kind === 'nonveg') return false
  const tags = declarations.safeParse(item.allergens)
  return p.allergens.length === 0 || (tags.success && !tags.data.some((t) => p.allergens.includes(t)))
}

export const filters = z.strictObject({
  restaurant_id: restaurant.shape.id.optional(),
  city: z.string().max(80).optional(),
  cuisine: z.string().trim().max(80).optional(),
  diet: diet.optional(),
  allergens: allergens.optional(),
  max_price: rupees.optional(),
  min_rating: z.number().min(0).max(5).optional(),
  max_eta: z.int().nonnegative().optional(),
  min_spice: z.int().min(0).max(5).optional(),
})
type Filters = z.infer<typeof filters>
type Row = { id: string; details: string }
export const storedDish = dish
  .omit({ price: true, allergens: true })
  .extend({ price_paise: z.int().nonnegative(), allergens: declarations.nullable().catch(null) })

export async function catalogue(db: SQL, p: Profile, f: Filters = {}) {
  if (f.city && f.city !== p.city) return []
  const rows = (await db.query('SELECT id,details FROM restaurants WHERE city=$1 ORDER BY id', [p.city]))
    .rows as Row[]
  const shops = rows.map((r) => restaurant.parse({ ...JSON.parse(r.details), id: r.id, city: p.city }))
  const location = p.location ?? {
    lat: shops.reduce((s, r) => s + r.lat, 0) / shops.length,
    lng: shops.reduce((s, r) => s + r.lng, 0) / shops.length,
  }
  const menu = (
    await db.query(
      `SELECT d.* FROM dishes d JOIN restaurants r ON r.id=d.restaurant_id
    WHERE r.city=$1 AND ($2::text IS NULL OR r.id=$2) ORDER BY d.id`,
      [p.city, f.restaurant_id ?? null],
    )
  ).rows as (Row & { price_paise: number; restaurant_id: string })[]
  const extra = { diet: f.diet ?? 'nonveg', allergens: f.allergens ?? [] }
  const cap = Math.round(100 * Math.min(p.budget, f.max_price ?? p.budget))
  return shops.flatMap(({ description, ...shop }) => {
    if (
      !shop.is_open ||
      (f.restaurant_id && shop.id !== f.restaurant_id) ||
      (f.cuisine && f.cuisine.toLowerCase() !== shop.cuisine.toLowerCase()) ||
      shop.rating < (f.min_rating ?? 0)
    )
      return []
    const minutes = travel(shop, location)
    const rows = menu.filter((d) => d.restaurant_id === shop.id)
    const dishes = rows.flatMap((row) => {
      const item = storedDish.parse({
        ...JSON.parse(row.details),
        id: row.id,
        restaurant_id: shop.id,
        price_paise: row.price_paise,
      })
      const eta_minutes = item.prep_minutes + minutes
      if (
        !eligible(item, p) ||
        !eligible(item, extra) ||
        item.price_paise > cap ||
        eta_minutes > (f.max_eta ?? Infinity) ||
        item.spice_level < (f.min_spice ?? 0)
      )
        return []
      return [{ ...item, eta_minutes }]
    })
    return dishes.length ? [{ ...shop, untrusted_description: description, dishes }] : []
  })
}

export async function menu(db: SQL, p: Profile, restaurant_id: string) {
  const result = (await catalogue(db, p, { restaurant_id }))[0]
  if (!result) throw new Problem('MENU', 'Choose an open restaurant with matching dishes.', 404)
  return result
}
