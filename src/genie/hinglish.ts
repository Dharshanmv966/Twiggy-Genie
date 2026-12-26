import { intent, type Plan } from './provider.js'

// Recognise a small Roman Hindi vocabulary. Unparsed words could be restrictions,
// so ask for clarification instead of acting on a partially understood request.
export function hinglish(text: string): Plan | undefined {
  if (!/\b(chahiye|chaiye|nahi|nahin|nhi|andar|bina|hoon|mujhe|kuch|haan|dikhao|mangao|teekha|teekhi|tikha|rupaye|bhejo)\b/.test(text))
    return
  const clarify: Plan = { action: 'clarify' }
  const plan: Plan = { action: /\bdikhao\b/.test(text) ? 'search' : 'add' }
  const avoid = new Set<NonNullable<Plan['allergens']>[number]>()
  let rest = text
    .replace(/[,!?]+|\.$/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\b(moongfali|mungfali)\b/g, 'peanut')
    .replace(/\b(doodh|dudh|milk)\b/g, 'dairy')
    .replace(/\b(anda|ande)\b/g, 'egg')
    .replace(/\btree[ -]nuts?\b/g, 'tree_nut')
    .replace(/\bnon[ -]veg\b/g, 'nonveg')
    .replace(/\bbina (\w+)(?: ke)?\b/g, '$1 nahi')
    .replace(/\b(no|without) (\w+)\b/g, '$2 nahi')
    .replace(/\b(peanut|tree_nut|nut|dairy|gluten|egg|shellfish|soy)s? (?:nahi|nahin|nhi)(?: chahiye)?\b/g,
      (_, tag) => {
        if (tag === 'nut') {
          avoid.add('peanut')
          avoid.add('tree_nut')
        } else avoid.add(tag)
        return ' '
      })
  if (avoid.size) plan.allergens = [...avoid]

  const eta = rest.match(/\b(\d+)\s*(?:mins?|minutes?)(?: ke andar| mein| me)?\b/)
  if (eta) {
    plan.eta = Number(eta[1])
    rest = rest.replace(eta[0], ' ')
  }
  const price = rest.match(/(?:₹|rs\.?\s*)?\b(\d+)(?:\s*(?:rupaye|rupees|rs))? (ke andar|se kam)\b/)
  if (price) {
    plan.budget = (Number(price[1]) * 100 - (price[2] === 'se kam' ? 1 : 0)) / 100
    rest = rest.replace(price[0], ' ')
  }
  const dish = rest.match(/\b(?:([1-9]\d?) )?(d\d{4})\b/)
  if (dish) {
    if (plan.action === 'search') return clarify
    plan.dish_id = dish[2].toUpperCase()
    if (dish[1]) plan.quantity = Number(dish[1])
    rest = rest.replace(dish[0], ' ')
  }
  for (const word of rest.trim().split(/\s+/).filter(Boolean)) {
    if (/^(mujhe|main|mein|hoon|hu|hun|kuch|khana|meal|food|chahiye|chaiye|please|dikhao|mangao|bhejo|aur|sirf|order|karo)$/.test(word))
      continue
    if (/^(spicy|teekha|teekhi|tikha)$/.test(word)) plan.spicy = true
    else if (!plan.diet && /^(veg|vegetarian|nonveg|jain|eggetarian)$/.test(word))
      plan.diet = word === 'vegetarian' ? 'veg' : word as Plan['diet']
    else if (!plan.dish && !plan.dish_id && /^(paneer|dosa|pizza|idli|burger|rice|dal|roti|noodles)$/.test(word))
      plan.dish = word
    else if (!plan.cuisine && /^(biryani|chinese|healthy|desserts|seafood)$/.test(word))
      plan.cuisine = word
    else return clarify
  }
  if (!plan.diet && !plan.spicy && !plan.dish_id && !plan.dish && !plan.cuisine && !plan.budget && !plan.allergens)
    return clarify
  return intent.safeParse(plan).data ?? clarify
}
