import { hinglish } from './hinglish.js'
import { intent, type Plan, type Provider } from './provider.js'
import { allergen } from '../auth.js'
import type { Emit } from './client.js'

// No tool output, address, profile or history goes to Gemini.
export async function interpret(text: string, model: Provider, emit: Emit): Promise<Plan> {
  const lower = text.toLowerCase().trim()
  if (/^(?:one|1) more(?: please)?[.!]?$/.test(lower)) return { action: 'set' }
  const explicit = lower.match(/^(?:add |order )?(?:([1-9]\d?)\s+)?(d[0-9]{4})[.!]?$/)
  if (explicit)
    return {
      action: 'add',
      quantity: explicit[1] ? Number(explicit[1]) : undefined,
      dish_id: explicit[2].toUpperCase(),
    }
  const mixed = hinglish(lower)
  if (mixed) return mixed
  if (/^(?:get me )?(?:something|anything) (?:nice|good|tasty|delicious)[.!?]?$/.test(lower))
    return { action: 'clarify' }
  if (/^(?:something |a )?(?:lighter|light)(?: meal)?[.!]?$/.test(lower))
    return { action: 'add', cuisine: 'Healthy' }
  if (/^(?:a |the )?cheaper (?:one|option)[.!]?$/.test(lower)) return { action: 'swap' }
  if (/^jain(?: please)?[.!]?$/.test(lower)) return { action: 'add', diet: 'jain' }
  if (/^no nuts?(?: please)?[.!]?$/.test(lower))
    return { action: 'add', allergens: ['peanut', 'tree_nut'] }
  if (/^(?:remove|delete) (?:the )?[a-z]+(?: please)?[.!]?$/.test(lower))
    return { action: 'remove' }
  if (/^(?:swap|replace).*(less spicy|milder)[.!]?$/.test(lower)) return { action: 'swap' }
  const count =
    lower.match(/^(one|two|three|[1-9]\d?) of (?:them|those)(?: please)?[.!]?$/) ??
    lower.match(/^make (?:that|it) (one|two|three|\d{1,2})[.!]?$/)
  if (count)
    return {
      action: 'set',
      quantity: Number(count[1]) || ['', 'one', 'two', 'three'].indexOf(count[1]),
    }
  emit({ progress: 'Reading your request' })
  const normalized = text.replace(/\bordr\b/gi, 'order').replace(/\bsmth\b/gi, 'something')
  const p = intent.parse(await model(normalized, emit))
  emit({ model: process.env.GENIE_MODEL })
  // Tighten parsed limits with explicit user language. Never accept an invented ID.
  const id = text.match(/\bD\d{4}\b/i)?.[0]?.toUpperCase()
  if (p.dish_id && !id) return { action: 'clarify' }
  if (id) p.dish_id = id
  // A meal type isn't a literal menu name. Keep specific dishes intact.
  const meal =
    /^(?:(?:a|some|light|vegetarian|veg|jain|healthy|chinese) )*(?:meal|food|breakfast|lunch|dinner|snack)$/i
  if (p.dish && meal.test(p.dish)) {
    if (/\bchinese\b/i.test(p.dish)) p.cuisine = 'Chinese'
    delete p.dish
  }
  if (/^desserts?$/i.test(p.dish ?? '')) {
    delete p.dish
    p.cuisine = 'Desserts'
  }
  if (/^desserts?$/i.test(p.cuisine ?? '')) p.cuisine = 'Desserts'
  if (
    /^(jain|vegetarian|veg)$/i.test(p.cuisine ?? '') &&
    p.cuisine &&
    lower.includes(p.cuisine.toLowerCase())
  )
    delete p.cuisine
  if (/\b(light|healthy)\b/.test(lower) && !p.dish && !id && !p.cuisine) p.cuisine = 'Healthy'
  // A model can put a whole dish in cuisine. Only reinterpret a phrase the user supplied.
  const cuisines = [
    'south indian',
    'north indian',
    'street food',
    'healthy',
    'chinese',
    'biryani',
    'desserts',
    'seafood',
  ]
  const cuisine = p.cuisine?.trim().toLowerCase()
  if (
    cuisine &&
    !cuisines.includes(cuisine) &&
    lower.includes(cuisine) &&
    (!p.dish || cuisine.includes(p.dish.toLowerCase()))
  ) {
    p.dish = cuisine
    delete p.cuisine
  }
  const servings = lower.match(/\bfor (one|two|three|[1-9]\d?)\b(?!\s*(?:min|rupees|rs|hours))/)
  // A literal dish plus portion count leaves no separate cuisine request.
  if (servings && p.dish && lower === p.dish.trim().toLowerCase() + ' ' + servings[0])
    delete p.cuisine
  if (servings && !p.quantity)
    p.quantity = Number(servings[1]) || ['', 'one', 'two', 'three'].indexOf(servings[1])
  const price = lower.match(
    /\b(under|below|less than|within|budget(?: of)?|up to)\s*(?:rs\.?|₹|inr)?\s*(\d+(?:\.\d{1,2})?)/,
  )
  if (price)
    p.budget =
      Math.max(
        0,
        Math.round(Number(price[2]) * 100) - (/under|below|less than/.test(price[1]) ? 1 : 0),
      ) / 100
  const minutes = lower.match(/(\d+)\s*min/)
  if (minutes) p.eta = Number(minutes[1])
  if (/\b(vegetarian|veg)\b/.test(lower) && !/(non[ -]?veg)/.test(lower)) p.diet = 'veg'
  if (/\bjain\b/.test(lower)) p.diet = 'jain'
  if (/\bspicy\b/.test(lower) && !/less spicy|not spicy/.test(lower)) p.spicy = true
  const avoid = new Set(p.allergens)
  if (/\b(?:no|without|avoid|allergic to) (?:any )?nuts?\b|\bnut[- ]free\b/.test(lower)) {
    avoid.add('peanut')
    avoid.add('tree_nut')
  }
  for (const tag of allergen.options) {
    const label = tag.replace('_', '[ -]?')
    if (
      new RegExp(
        '(?:without|no |avoid|allergic to)\\s*(?:any )?' + label + 's?\\b|' + label + '[ -]free',
      ).test(lower)
    )
      avoid.add(tag)
  }
  if (avoid.size) p.allergens = [...avoid]
  // A direct order for any qualifying meal differs from browsing a list.
  const order =
    /^(?:(?:can|could|would) you )?(?:order|get me|give me|i want) (?:something|a meal)\b/i
  if (
    p.action === 'search' &&
    order.test(normalized) &&
    !p.dish &&
    (p.spicy || p.diet || p.allergens?.length || p.cuisine || p.budget !== undefined)
  )
    p.action = 'add'
  return p
}
