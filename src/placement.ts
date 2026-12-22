import { z } from 'zod'
export const placement = z.strictObject({
  confirmation_id: z.uuid(),
  confirmed: z.literal(true),
  second_ack: z.boolean().optional(),
  idempotency_key: z.string().trim().min(1).max(128).optional(),
})
