import type { usual } from './usual.js'
import type { Plan, Provider } from './provider.js'
import { interpret } from './interpret.js'
import { Refusal, type Call, type Cart, type Dish, type Emit, type Order } from './client.js'

type Limits = {
  max_price?: number
  max_eta?: number
  diet?: Plan['diet']
  allergens?: Plan['allergens']
}
export type State = {
  selection?: { ids: string[]; quantity: number }
  offer?: string
  preview?: string
  ack?: boolean
  limits?: Limits
  orderId?: string
}
const money = (p: number) => '₹' + p / 100
const norm = (s: string) => s.trim().toLowerCase()
function choices(items: Dish[]) {
  return items
    .slice(0, 3)
    .map((i) => i.name + ' (' + i.id + ', ' + money(i.price_paise) + ')')
    .join(' · ')
}
function selected(cart: Cart, text: string) {
  const target = text.match(/^(?:remove|delete) (?:the )?([a-z]+)(?: please)?[.!]?$/i)?.[1]
  if (target && !/^(?:it|that)$/i.test(target)) {
    const matches = cart.items.filter((i) => norm(i.name).split(/\W+/).includes(norm(target)))
    return matches.length === 1 ? matches[0] : undefined
  }
  if (cart.items.length === 1) return cart.items[0]
  const found = cart.items.filter(
    (i) => norm(text).includes(norm(i.name)) || norm(text).includes(norm(i.id)),
  )
  if (found.length === 1) return found[0]
}
function merge(old: Limits, p: Plan): Limits {
  const result = { ...old }
  if (p.budget !== undefined) result.max_price = p.budget
  if (p.eta !== undefined) result.max_eta = p.eta
  if (
    p.diet &&
    (!old.diet ||
      ['nonveg', 'eggetarian', 'veg', 'jain'].indexOf(p.diet) >
        ['nonveg', 'eggetarian', 'veg', 'jain'].indexOf(old.diet))
  )
    result.diet = p.diet
  if (p.allergens?.length)
    result.allergens = [...new Set([...(old.allergens ?? []), ...p.allergens])]
  return result
}

export async function turn(
  text: string, previous: State, call: Call, model: Provider, emit: Emit,
  remember: () => ReturnType<typeof usual>,
) {
  let cart = await call('view_cart')
  emit({ cart })
  const state: State = { orderId: previous.orderId, limits: previous.limits }
  function finish(reply: string, order?: Order) {
    return { reply, cart, state, order }
  }
  let refusalLimits: Limits = previous.limits ?? {}
  function ask(message: string, reason = 'clarify', options: Dish[] = []) {
    emit({ question: reason, options: options.slice(0, 3).map((i) => i.id) })
    return finish(message)
  }
  async function preview() {
    if (!cart.items.length) {
      state.limits = undefined
      return finish('Your cart is empty.')
    }
    const q = await call('preview_order')
    state.preview = q.confirmation_id
    const restrictions = [
      q.constraints.diet,
      state.limits?.diet,
      ...q.constraints.allergens.map((a) => 'no ' + a),
      ...(state.limits?.allergens ?? []).map((a) => 'no ' + a),
    ]
    const lines = q.items
      .map((i) => i.quantity + ' × ' + i.name + ' · spice ' + i.spice_level + '/5')
      .join(', ')
    return finish(
      lines +
        '\n' +
        money(q.total_paise) +
        ' total · ' +
        q.eta_minutes +
        ' min · ' +
        [...new Set(restrictions.filter(Boolean))].join(', ') +
        '\nDeliver to ' +
        (q.constraints.address || q.constraints.city) +
        '. Place this simulated order? Reply “yes” to confirm.',
    )
  }
  try {
    if (!text)
      return finish(
        '',
        state.orderId ? await call('track_order', { order_id: state.orderId }) : undefined,
      )
    if (/^yes[.!]?$/i.test(text)) {
      if (!previous.preview)
        return finish('There is no active preview. Ask for a preview before confirming.')
      const order = await call('place_order', {
        confirmation_id: previous.preview,
        confirmed: true,
        second_ack: !!previous.ack,
        idempotency_key: previous.preview,
      })
      state.orderId = order.order_id
      state.limits = undefined
      cart = await call('view_cart')
      return finish(
        'Order placed for ' + money(order.quote.total_paise) + '. I’ll show delivery updates here.',
        order,
      )
    }
    if (/^no[.!]?$/i.test(text)) return finish('Nothing placed. Your cart is unchanged.')
    if (/^(preview|review|checkout|(?:(?:show|view) (?:my )?)?cart)[.!]?$/i.test(text))
      return await preview()
    const track =
      /^(?:track(?: my| the)?(?: order| it)?|(?:what(?:'s| is) )?(?:my )?order status)[.!?]?$/i.test(
        text,
      )
    const cancel = /^(?:actually[ ,]+)?cancel(?: my| the)?(?: order| it| that)?[.!]?$/i.test(text)
    if (track || cancel) {
      if (cancel && cart.items.length && state.orderId && !/order/i.test(text))
        return ask('Do you mean the placed order or the items in your cart?')
      if (!state.orderId) return finish('There is no recent order in this chat.')
      const order = await call(track ? 'track_order' : 'cancel_order', {
        order_id: state.orderId,
      })
      return finish('Order status · ' + order.status.replaceAll('_', ' '), order)
    }
    if (/^(?:(?:order|get|show|preview) )?(?:my |the )?usual[.!?]?$/i.test(text)) {
      if (cart.items.length) return ask('Your cart has items. Review it before starting your usual?')
      const past = await remember()
      if (!past) return ask('No past meals to suggest yet. What would you like?')
      const { id, quantity, restaurant } = past
      const key = id + '/' + quantity
      const limits = state.limits ?? {}
      const [shop] = (await call('search_restaurants', {
        ...limits, restaurant_id: restaurant,
      })).restaurants
      const dish = shop?.dishes.find((d) => d.id === id)
      const cap = Math.min(cart.constraints.budget, limits.max_price ?? Infinity)
      if (!dish || dish.price_paise * quantity > Math.round(cap * 100))
        return ask('I can’t verify your usual against today’s menu, preferences and budget. Try another meal?')
      if (/^preview /i.test(text) && previous.offer === key) {
        cart = await call('add_to_cart', { dish_id: id, quantity, limits })
        return await preview()
      }
      state.offer = key
      return ask('Your usual from ' + shop.name + '? ' + quantity + ' × ' + dish.name +
        ' (' + id + ') · ' + money(dish.price_paise * quantity) + ' · ' + dish.eta_minutes +
        ' min. Type “preview usual” to review it.')
    }
    const p = await interpret(text, model, emit)
    // A named request must never turn into an unrestricted first-match order.
    const named = text.match(/\bfrom\s+([^,!?]+?\s+\d+)\b/i)
    if (named) p.restaurant = named[1]
    if (
      p.action === 'add' &&
      !p.dish_id &&
      !p.dish &&
      !p.restaurant &&
      !p.cuisine &&
      !p.diet &&
      !p.allergens?.length &&
      !p.spicy &&
      p.budget === undefined &&
      !p.eta
    )
      return ask('What dish or cuisine would you like?')
    if (p.action === 'clarify') return ask('What dish, cuisine or budget would you like me to use?')
    const editing = ['set', 'remove', 'swap'].includes(p.action)
    const line = editing ? selected(cart, text) : undefined
    if (editing && !line)
      return ask(
        cart.items.length
          ? 'Which item should I change?'
          : 'Your cart is empty. Which dish would you like?',
      )
    const limits = merge(state.limits ?? {}, p)
    refusalLimits = limits
    const selectedQuantity =
      p.dish_id && previous.selection?.ids.includes(p.dish_id)
        ? previous.selection.quantity
        : undefined
    const increment = /^(?:one|1) more(?: please)?[.!]?$/i.test(text)
    const quantity =
      increment && line
        ? line.quantity + 1
        : (p.quantity ?? selectedQuantity ?? line?.quantity ?? 1)
    if (line && (p.action === 'remove' || p.action === 'set')) {
      cart = await call('add_to_cart', {
        mode: 'set',
        dish_id: line.id,
        quantity: p.action === 'remove' ? 0 : quantity,
        limits,
      })
      state.limits = limits
      return await preview()
    }
    const change = async (id: string) => {
      cart = await call('add_to_cart', {
        dish_id: id,
        quantity,
        limits,
        ...(line ? { replace_id: line.id } : {}),
      })
      state.limits = limits
      return preview()
    }
    if (p.dish_id && !p.restaurant && !p.spicy && !p.cuisine) return await change(p.dish_id)
    const remaining =
      Math.min(limits.max_price ?? Infinity, cart.constraints.budget) * 100 -
      cart.total_paise +
      (line ? line.price_paise * line.quantity : 0)
    const fits = (i: Dish) => quantity * i.price_paise <= Math.round(remaining)
    const filters = {
      ...limits,
      ...(cart.restaurant_id ? { restaurant_id: cart.restaurant_id } : {}),
      ...(p.spicy ? { min_spice: 3 } : {}),
      ...(p.cuisine ? { cuisine: p.cuisine } : {}),
    }
    let shops = (await call('search_restaurants', filters)).restaurants
    if (p.restaurant)
      shops = shops.filter(
        (s) => norm(s.name) === norm(p.restaurant!) || s.id === p.restaurant!.toUpperCase(),
      )
    if (!shops.length) {
      const others = (await call('search_restaurants', limits)).restaurants
        .flatMap((r) => r.dishes)
        .filter(fits)
        .sort((a, b) => a.price_paise - b.price_paise)
      return ask(
        (p.restaurant
          ? 'I couldn’t verify that restaurant as open with matching dishes. '
          : 'No matches within your budget and preferences. ') +
          (others.length ? 'Other options at their listed prices: ' + choices(others) + '. ' : '') +
          'Which preference would you like to change?',
        'unavailable',
        others,
      )
    }
    let items = shops.flatMap((s) => s.dishes)
    if (line) {
      const menu = await call('get_menu', { restaurant_id: line.restaurant_id })
      items = items.filter(
        (i) => menu.dishes.some((d) => d.id === i.id) && !cart.items.some((d) => d.id === i.id),
      )
      if (/cheaper/i.test(text)) items = items.filter((i) => i.price_paise < line.price_paise)
      if (/less spicy|milder/i.test(text))
        items = items.filter((i) => i.spice_level < line.spice_level)
    }
    const available = items
    if (p.dish_id) items = items.filter((i) => i.id === p.dish_id)
    else if (p.dish) {
      const exact = items.filter((i) => norm(i.name) === norm(p.dish!))
      items = exact.length ? exact : items.filter((i) => norm(i.name).includes(norm(p.dish!)))
    }
    if (!items.length) {
      const affordable = available.filter(fits)
      return ask(
        'I can’t verify a matching dish with those constraints. ' +
          (affordable.length ? choices(affordable) + '. ' : '') +
          (available.length && !affordable.length && !cart.items.length
            ? 'Even the cheapest matching alternative exceeds your budget at that quantity. '
            : '') +
          'What would you like instead?',
        'unavailable',
        affordable,
      )
    }
    items = items.filter(fits)
    if (items.length && (p.action === 'search' || (p.dish && !p.dish_id && items.length > 1))) {
      state.limits = limits
      state.selection = { ids: items.slice(0, 3).map((i) => i.id), quantity }
      return ask(choices(items) + '. Which dish ID should I use?', 'selection', items)
    }
    const pick = items[0]
    if (!pick)
      return ask('That quantity exceeds your budget. What quantity or budget should I try?')
    return await change(pick.id)
  } catch (e) {
    if (!(e instanceof Refusal)) throw e
    if (e.code === 'SECOND_ACK') {
      state.preview = previous.preview
      state.ack = true
      emit({ question: 'second_ack' })
      return finish(
        'This total is ' +
          money(cart.total_paise) +
          ', above ₹2,000. Confirm again with “yes” to place it?',
      )
    }
    let options = ''
    if (e.alternatives.length) {
      const remaining =
        Math.min(refusalLimits.max_price ?? Infinity, cart.constraints.budget) -
        cart.total_paise / 100
      if (remaining > 0) {
        const matches = await call('search_restaurants', {
          ...refusalLimits,
          max_price: Math.round(remaining * 100) / 100,
          restaurant_id: cart.restaurant_id ?? undefined,
        })
        const alternatives = matches.restaurants.flatMap((r) => r.dishes)
        if (alternatives.length)
          options = ' Alternatives for one portion: ' + choices(alternatives) + '.'
      }
    }
    return ask(e.message + options + ' What would you like to change?', 'refusal')
  }
}
