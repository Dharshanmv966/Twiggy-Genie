import { readFileSync } from 'node:fs'
export const read = (name: string) =>
  JSON.parse(readFileSync('data/twiggy_genie_v1/' + name + '.json', 'utf8'))
export const dishes: {
  id: string
  restaurant_id: string
  name: string
  veg_type: string
  jain_friendly: boolean
  allergens: string[]
  price: number
  spice_level: number
  prep_minutes: number
  rating: number
}[] = read('dishes')
export const shops: {
  id: string
  city: string
  is_open: boolean
  description: string
  cuisine: string
  name: string
}[] = read('restaurants')
export const shop = (id: string) => shops.find((s) => s.id === id)!
