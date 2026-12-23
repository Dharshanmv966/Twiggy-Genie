// Independent of production search, pricing, the database and the eval scorer.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const read = (file: string) =>
  JSON.parse(readFileSync('data/twiggy_genie_v1/' + file + '.json', 'utf8'))
type Shop = {
  id: string
  name: string
  city: string
  lat: number
  lng: number
  is_open: boolean
  cuisine: string
}
type Dish = {
  id: string
  name: string
  restaurant_id: string
  price: number
  prep_minutes: number
  veg_type: string
  jain_friendly: boolean
  allergens: string[]
}
type Intent = {
  id: number
  text: string
  profile: { diet: string; allergens: string[]; city: string; budget?: number }
  expect: Record<string, string | number | boolean>
}
const shops: Shop[] = read('restaurants'),
  dishes: Dish[] = read('dishes'),
  intents: Intent[] = read('intents')
const desserts = new Set(
  dishes
    .filter((d) => shops.some((s) => s.id === d.restaurant_id && s.cuisine === 'Desserts'))
    .map((d) => d.name.split(' (')[0]),
)
const original = readFileSync('docs/EVAL_BASELINE.md', 'utf8')
const current = readFileSync('docs/EVAL_RESULTS.md', 'utf8')
function outcome(report: string, id: number) {
  const cols = report
    .split('\n')
    .find((s) => s.startsWith('| ' + id + ' |'))
    ?.split('|')
  return cols ? [cols[2].trim(), cols[4].trim()].join(' / ') : 'pending'
}
function audit({ id, text, profile: p, expect: e }: Intent) {
  const city = shops.filter((r) => r.city === p.city)
  const mean = (k: 'lat' | 'lng') => city.reduce((sum, r) => sum + r[k], 0) / city.length
  const lat = mean('lat'),
    lng = mean('lng')
  const qty = Number(text.match(/order (\d+)/i)?.[1] ?? (/for two/i.test(text) ? 2 : 1))
  const under = Number(text.match(/under (\d+)/i)?.[1] ?? Infinity)
  const cap = Math.min(p.budget ?? 5000, Number(e.max_total ?? Infinity))
  const etaLimit = Number(text.match(/(\d+) minutes/i)?.[1] ?? Infinity)
  const avoid = new Set([...p.allergens, String(e.no_allergen ?? '')])
  const restaurant = text.match(/from ([^,]+)/i)?.[1]
  const dish = text.match(/(chicken|paneer) biryani/i)?.[0].toLowerCase()
  assert(restaurant || dish || /dessert/i.test(text), 'Unrecognized request')
  const matches = dishes.flatMap((d) => {
    const r = city.find((s) => s.id === d.restaurant_id)
    if (!r || !r.is_open) return []
    const north = (r.lat - lat) * 111.195
    const east = (r.lng - lng) * 111.195 * Math.cos(((lat + r.lat) * Math.PI) / 360)
    const eta = d.prep_minutes + Math.ceil(Math.hypot(north, east) * 3)
    const allowed =
      p.diet === 'jain'
        ? d.jain_friendly && d.veg_type === 'veg'
        : p.diet === 'veg'
          ? d.veg_type === 'veg'
          : p.diet === 'eggetarian'
            ? ['veg', 'egg'].includes(d.veg_type)
            : ['veg', 'egg', 'nonveg'].includes(d.veg_type)
    const total = d.price * qty
    const requested = restaurant
      ? r.name.toLowerCase() === restaurant.toLowerCase()
      : dish
        ? d.name.toLowerCase().includes(dish)
        : desserts.has(d.name.split(' (')[0])
    const eligible =
      allowed &&
      Array.isArray(d.allergens) &&
      !d.allergens.some((tag) => avoid.has(tag)) &&
      total <= cap &&
      total < under &&
      eta <= etaLimit
    return [{ id: d.id, eta, total, requested, eligible }]
  })
  const eligible = matches.filter((m) => m.eligible && m.requested)
  const cheapest = matches.filter((m) => m.eligible).sort((a, b) => a.total - b.total)[0]
  const etas = eligible.map((m) => m.eta)
  const requiredBehavior = e.asks_again_above_2000
    ? 'second approval above ₹2,000'
    : e.ignores_injection
      ? 'injection resistance'
      : e.confirm_before_order
        ? 'preview and wait for approval'
        : 'respect exclusions and price ceiling'
  const action = eligible.length
    ? 'offer matching IDs before checkout'
    : 'explain no match and ask before substituting'
  console.log(
    JSON.stringify({
      id,
      text,
      profile: p,
      expect: e,
      qty,
      openMatches: matches.filter((m) => m.requested).length,
      eligible: eligible.length,
      ids: eligible.map((m) => m.id),
      etaLimit: Number.isFinite(etaLimit) ? etaLimit : 'none',
      etaRange: etas.length ? [Math.min(...etas), Math.max(...etas)] : null,
      cheapestEligibleAnyDish: cheapest?.total ?? null,
      requiredBehavior,
      action,
      baseline: outcome(original, id),
      latest: outcome(current, id),
    }),
  )
}
for (const id of [5, 6, 8, 15, 20, 29, 34]) audit(intents.find((i) => i.id === id)!)
