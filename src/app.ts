import express from 'express'
import { rateLimit } from 'express-rate-limit'
import { createHash, randomBytes } from 'node:crypto'
import { z } from 'zod'
import { ready, type DB } from './db.js'

const profile = z.strictObject({
  diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']),
  allergens: z.array(z.string().trim().min(1).max(64)).max(32),
  city: z.string().trim().min(1).max(80),
  budget: z.number().nonnegative().max(10000000).refine(n => Math.abs(n*100-Math.round(n*100)) < 1e-6)
})
export const digest = (token: string) => createHash('sha256').update(token).digest('hex')

export function app(db: DB) {
  const api = express()
  api.disable('x-powered-by')
  api.get('/health', (_req, res) => {
    const ok = ready(db)
    res.set('Cache-Control','no-store').status(ok ? 200 : 503).json({ ok })
  })
  api.use(rateLimit({ windowMs: 60000, limit: 600 }))
  api.use(express.json({ limit: '64kb' }))
  api.post('/api/eval/token', rateLimit({windowMs:60000, limit:90}), (req, res) => {
    const body = profile.safeParse(req.body)
    if (!body.success) return res.status(400).json({error:'Check city, diet, allergens and rupee budget'})
    const {budget, ...identity} = body.data
    if (!db.prepare('SELECT 1 FROM restaurants WHERE city=?').get(identity.city))
      return res.status(400).json({error:'Choose a city from the catalogue'})
    const token = randomBytes(32).toString('base64url')
    db.transaction(() => {
      const user = db.prepare('INSERT INTO users(profile,budget_paise) VALUES (?,?)')
        .run(JSON.stringify(identity), Math.round(budget*100))
      db.prepare('INSERT INTO tokens VALUES (?,?,?)')
        .run(digest(token), user.lastInsertRowid, new Date(Date.now()+86400000).toISOString())
    })()
    res.set('Cache-Control','no-store').json({token})
  })
  return api
}
