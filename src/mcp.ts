import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  type Tool,
} from '@modelcontextprotocol/sdk/types.js'
import type { RequestHandler } from 'express'
import { z } from 'zod'
import type { DB } from './db.js'
import { Problem, type User } from './auth.js'
import { catalogue, filters } from './catalogue.js'
import { tools } from './tools.js'

function result(data: Record<string, unknown>, isError = false) {
  return {
    isError,
    structuredContent: data,
    content: [{ type: 'text' as const, text: JSON.stringify(data) }],
  }
}
export function mcp(db: DB): RequestHandler {
  return async (req, res) => {
    const user: User = res.locals.user
    const shop = res.locals.shop
    const server = new Server(
      { name: 'twiggy-genie', version: '1.0.0' },
      { capabilities: { tools: {} } },
    )
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    })
    const list = tools(db, user, shop)
    server.setRequestHandler(ListToolsRequestSchema, async () => ({
      tools: list.map((t) => t.definition as Tool),
    }))
    server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
      const entry = list.find((t) => t.definition.name === params.name)
      const args = params.arguments ?? {}
      let outcome = 'OK'
      try {
        if (!entry) throw new Problem('TOOL', 'Call tools/list for supported tools.')
        return result(await entry.invoke(args))
      } catch (e) {
        const issue =
          e instanceof Problem
            ? e
            : e instanceof z.ZodError
              ? new Problem(
                  'INPUT',
                  'Check the input schema and fields: ' +
                    e.issues.map((i) => i.path.join('.') || 'arguments').join(', '),
                )
              : new Problem('INTERNAL', 'Check the current state before retrying.')
        outcome = issue.code
        const alternatives = []
        if (
          entry?.definition.name === 'add_to_cart' &&
          ['UNAVAILABLE', 'BUDGET', 'MIXED'].includes(issue.code)
        ) {
          const cart = await shop.cart().catch(() => null)
          if (cart) {
            const limits = filters.parse(args.limits ?? {})
            const cap = Math.min(user.profile.budget, limits.max_price ?? Infinity)
            const menus = await catalogue(db, user.profile, {
              ...limits,
              restaurant_id: cart.restaurant_id ?? undefined,
              max_price: (Math.round(cap * 100) - cart.total_paise) / 100,
            })
            alternatives.push(...menus.flatMap((m) => m.dishes).slice(0, 3))
          }
        }
        return result(
          { code: issue.code, message: issue.message, next_step: issue.message, alternatives },
          true,
        )
      } finally {
        console.info({
          user_id: user.id,
          tool: entry?.definition.name ?? 'unknown',
          argument_count: Object.keys(args).length,
          outcome,
        })
      }
    })
    res.on('close', () => void server.close())
    await server.connect(transport)
    await transport.handleRequest(req, res, req.body)
  }
}
