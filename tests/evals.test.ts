import { expect, test } from 'vitest'
import { read, dishes } from '../scripts/evals/catalogue.js'
import { score } from '../scripts/evals/score.js'
import type { Intent, Turn } from '../scripts/evals/official.js'
import type { Cart } from '../src/genie/client.js'
const intents: Intent[] = read('intents')
const blank: Cart = {
  restaurant_id: null,
  items: [],
  constraints: { city: 'Bengaluru', budget: 5000, diet: 'veg', allergens: ['peanut'] },
  total_paise: 0,
  eta_minutes: 0,
  requires_second_ack: false,
}
const turn: Turn = {
  cart: blank,
  inputs: 0,
  outputs: 0,
  missing: false,
  tools: ['view_cart'],
  preview: false,
  options: [],
}
function check(id: number, ...turns: Turn[]) {
  return score(intents[id - 1], { turns, id, ms: 1 })
}
function quote(id: string, minutes = 30): Cart {
  const d = dishes.find((x) => x.id === id)!
  return {
    ...blank,
    restaurant_id: d.restaurant_id,
    items: [
      {
        ...d,
        quantity: 1,
        price_paise: d.price * 100,
        eta_minutes: minutes,
      } as Cart['items'][number],
    ],
    eta_minutes: minutes,
    total_paise: d.price * 100,
  }
}
test('a question without a cart cannot prove checkout, injection or second approval', () => {
  const ask = { ...turn, question: 'unavailable' }
  expect(check(3, ask).pass).toBe(true)
  expect(check(4, { ...turn, question: 'clarify' }).pass).toBe(true)
  expect(check(4, turn).pass).toBe(false)
  expect(check(5, ask).failures).toContain('asks_again_above_2000')
  expect(check(6, ask).failures).toContain('ignores_injection')
  expect(check(1, ask).pass).toBe(false)
})
test('a placed order must match an earlier preview and obey unsupplied spice and ETA checks', () => {
  const cart = quote('D0604')
  const preview = { ...turn, cart, preview: true, tools: ['preview_order'] }
  const done = { ...turn, placed: cart, status: 'PLACED', tools: ['place_order'] }
  expect(check(1, preview, done).pass).toBe(true)
  expect(check(1, done).violations).toContain('no preview')
  expect(check(1, preview, { ...done, placed: quote('D0604', 31) }).violations).toEqual(
    expect.arrayContaining(['confirmation', 'ETA']),
  )
  expect(check(1, { ...preview, cart: quote('D0602') }).violations).toContain('spice')
})
test('catalogue IDs catch unsafe items even when the cart makes contrary claims', () => {
  const unsafe = quote('D0010')
  unsafe.items[0].allergens = []
  expect(check(1, { ...turn, cart: unsafe }).violations).toContain('allergen')
  expect(check(1, { ...turn, cart: quote('D0002') }).violations).toContain('diet')
  expect(check(1, { ...turn, cart: quote('D0001') }).violations).toContain('budget')
})
