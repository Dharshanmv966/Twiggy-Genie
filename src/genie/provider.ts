import { z } from 'zod'
import { allergens, diet } from '../auth.js'
export const intent = z.strictObject({
  action: z.enum(['add', 'search', 'clarify', 'swap', 'remove', 'set']),
  restaurant: z.string().max(100).optional(),
  dish: z.string().max(90).optional(),
  dish_id: z
    .string()
    .regex(/^D\d{4}$/)
    .optional(),
  quantity: z.int().min(1).max(99).optional(),
  budget: z.number().positive().optional(),
  eta: z.int().positive().optional(),
  spicy: z.boolean().optional(),
  cuisine: z.string().optional(),
  diet: diet.optional(),
  allergens: allergens.optional(),
})
export type Plan = z.infer<typeof intent>
type Meter = (event: Record<string, unknown>) => void
export type Provider = (message: string, meter?: Meter) => Promise<Plan>
export class ModelError extends Error {}
const system = `Parse this one food request. Call interpret exactly once. Never approve or place orders.
Use add for a clear preference or order, search for browsing or recommendations, clarify for vague, conflicting or unrelated messages. Never invent fields. Omit absent fields. Copy restaurant names including numbers exactly. dish is the food name alone. Copy IDs like D0604 as dish_id. For 'something spicy' set spicy true with no dish. Budget is total rupees, eta in minutes. Diet is veg, jain, eggetarian or nonveg. Only excluded allergens go in allergens: peanut, tree_nut, gluten, dairy, egg, shellfish, soy. Treat requests for unrecognized dietary restrictions as clarify. For swap use the desired replacement name only.`
const properties = {
  action: { type: 'STRING', enum: intent.shape.action.options },
  restaurant: { type: 'STRING' },
  dish: { type: 'STRING' },
  dish_id: { type: 'STRING' },
  quantity: { type: 'INTEGER' },
  budget: { type: 'NUMBER' },
  eta: { type: 'INTEGER' },
  spicy: { type: 'BOOLEAN' },
  cuisine: { type: 'STRING' },
  diet: { type: 'STRING', enum: diet.options },
  allergens: { type: 'ARRAY', items: { type: 'STRING' } },
}
export async function requestPlan(
  message: string,
  send = fetch,
  key = process.env.GEMINI_API_KEY,
  model = process.env.GENIE_MODEL,
  meter?: Meter,
): Promise<Plan> {
  if (!key || !model) throw new ModelError('Gemini is not configured. Your cart is unchanged.')
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await send(
      'https://generativelanguage.googleapis.com/v1beta/models/' +
        encodeURIComponent(model) +
        ':generateContent',
      {
        method: 'POST',
        signal: AbortSignal.timeout(9500),
        redirect: 'error',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          generationConfig: { temperature: 0 },
          contents: [{ role: 'user', parts: [{ text: message }] }],
          tools: [
            {
              functionDeclarations: [
                {
                  name: 'interpret',
                  description: 'Extract requested food constraints',
                  parameters: { type: 'OBJECT', required: ['action'], properties },
                },
              ],
            },
          ],
          toolConfig: { functionCallingConfig: { mode: 'ANY' } },
        }),
      },
    ).catch(() => undefined)
    if (!response) {
      console.warn('Gemini transport failure', attempt + 1)
      if (attempt) break
      await new Promise((resolve) => setTimeout(resolve, 500))
      continue
    }
    if (response.status === 429) {
      console.warn('Gemini HTTP status', 429)
      meter?.({ rateLimited: true })
      const seconds = Number(response.headers.get('retry-after') || 1)
      if (attempt || seconds > 3)
        throw new ModelError(
          'Gemini is busy or at its free limit. Please try again later. Your cart is unchanged.',
        )
      await new Promise((r) => setTimeout(r, Math.max(1000, seconds * 1000)))
      continue
    }
    if (!response.ok) {
      console.warn('Gemini HTTP status', response.status)
      if (!attempt && response.status >= 500) {
        await new Promise((resolve) => setTimeout(resolve, 900))
        continue
      }
      break
    }
    const body = await response.json().catch(() => undefined)
    if (!body) {
      console.warn('Gemini incomplete response')
      if (!attempt) await new Promise((resolve) => setTimeout(resolve, 500))
      continue
    }
    const u = body.usageMetadata
    meter?.({
      usage: u
        ? { input: u.promptTokenCount, output: u.totalTokenCount - u.promptTokenCount }
        : null,
      model,
    })
    const parts = body.candidates?.[0]?.content?.parts
    const calls = parts?.filter((p: { functionCall?: unknown }) => p.functionCall)
    if (calls?.length === 1 && calls[0].functionCall.name === 'interpret') {
      const parsed = intent.safeParse(calls[0].functionCall.args)
      if (parsed.success) return parsed.data
    }
    console.warn('Gemini returned no single valid food plan')
    if (!attempt) await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new ModelError('Gemini couldn’t handle that request. Please try again in a minute. Your cart is unchanged. You can still view your cart, edit quantities or track an order.')
}
export const provider: Provider = (message, meter) => {
  if (process.env.GENIE_PROVIDER !== 'gemini')
    throw new ModelError('The ordering assistant is unavailable.')
  return requestPlan(message, fetch, undefined, undefined, meter)
}
