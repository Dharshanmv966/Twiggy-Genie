import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import type { commerce } from '../commerce.js'
import type { catalogue } from '../catalogue.js'
type Service = ReturnType<typeof commerce>
export type Cart = Awaited<ReturnType<Service['cart']>>
export type Order = Awaited<ReturnType<Service['track']>>
type Menu = Awaited<ReturnType<typeof catalogue>>[number]
export type Dish = Menu['dishes'][number]
type Results = {
  search_restaurants: { restaurants: Menu[] }
  get_menu: Menu
  view_cart: Cart
  add_to_cart: Cart
  preview_order: Awaited<ReturnType<Service['preview']>>
  place_order: Order
  track_order: Order
  cancel_order: Order
}
export type Emit = (event: Record<string, unknown>) => void
export type Call = <K extends keyof Results>(
  name: K,
  args?: Record<string, unknown>,
) => Promise<Results[K]>
export class Refusal extends Error {
  constructor(
    public code: string,
    message: string,
    public alternatives: Dish[] = [],
  ) {
    super(message)
  }
}
export async function connect(url: URL, token: string, emit: Emit, signal: AbortSignal) {
  const client = new Client({ name: 'genie', version: '1' })
  const transport = new StreamableHTTPClientTransport(url, {
    requestInit: { headers: { authorization: 'Bearer ' + token }, redirect: 'error', signal },
  })
  await client.connect(transport, { timeout: 12000, signal })
  let count = 0
  async function call<K extends keyof Results>(
    name: K,
    args: Record<string, unknown> = {},
  ): Promise<Results[K]> {
    if (++count > 8) throw new Error('Step limit')
    const { confirmation_id, idempotency_key, ...safe } = args
    const r = await client.callTool({ name, arguments: args }, undefined, {
      timeout: 11000,
      signal,
    })
    const d = r.structuredContent as Record<string, unknown>
    if (!d) throw new Error('Missing data')
    const summary = r.isError
      ? d.code + ' · ' + d.message
      : (d.status ??
        (Array.isArray(d.restaurants)
          ? d.restaurants.length + ' restaurants'
          : Array.isArray(d.dishes)
            ? d.dishes.length + ' dishes'
            : '₹' + Number(d.total_paise) / 100))
    emit({
      tool: name,
      args: { ...safe, ...(confirmation_id ? { confirmation_id: 'preview' } : {}) },
      summary,
      error: !!r.isError,
      code: r.isError ? d.code : undefined,
    })
    if (r.isError) throw new Refusal(String(d.code), String(d.message), d.alternatives as Dish[])
    return d as Results[K]
  }
  return { call, close: () => client.close() }
}
