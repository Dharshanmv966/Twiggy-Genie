import express, { type ErrorRequestHandler } from 'express'
import { rateLimit, ipKeyGenerator } from 'express-rate-limit'
import { z } from 'zod'
import { ready, dish, restaurant, type DB } from './db.js'
import {
  authenticate,
  credentials,
  createUser,
  login,
  Problem,
  profile,
  register,
  signup,
} from './auth.js'
import { filters, catalogue, menu } from './catalogue.js'
import { commerce } from './commerce.js'

const line = z.strictObject({ dish_id: dish.shape.id, quantity: z.int().min(0).max(99) })
import { placement } from './placement.js'
import { genie, authReply } from './genie/http.js'
import { provider, type Provider } from './genie/provider.js'
import { mcp } from './mcp.js'
const handleError: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof Problem)
    return res.status(err.status).json({ code: err.code, message: err.message, next_step: err.message })
  if (err instanceof z.ZodError)
    return res.status(400).json({
      code: 'INPUT',
      message: 'Check request fields',
      fields: err.issues.map((i) => i.path.join('.')),
    })
  if (err.status === 413 || err.status === 400)
    return res.status(err.status).json({ code: 'BODY', message: 'Send valid JSON up to 64 KB.' })
  res.status(500).json({ code: 'INTERNAL', message: 'Please retry shortly.' })
}

export function app(db: DB, vercel = false, model: Provider = provider) {
  // Only the deployed entry point sits behind Vercel's managed proxy.
  function perMinute(limit: number) {
    return rateLimit({
      windowMs: 60000,
      limit,
      keyGenerator(req) {
        const edge = vercel ? req.get('x-forwarded-for')?.split(',')[0].trim() : undefined
        return ipKeyGenerator(edge || req.socket.remoteAddress || 'unknown')
      },
    })
  }
  const step = z.coerce
    .number()
    .int()
    .min(1)
    .max(86400)
    .parse(process.env.SIMULATOR_STEP_SECONDS ?? 60)
  const api = express()
  api.disable('x-powered-by')
  api.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  api.get('/health', async (_req, res) => {
    const ok = await ready(db).catch(() => false)
    res.status(ok ? 200 : 503).json({ ok })
  })
  api.use(perMinute(600))
  api.use(express.json({ limit: '64kb' }))
  api.post('/api/eval/token', perMinute(90), async (req, res) => {
    authReply(req, res, await createUser(db, profile.parse(req.body)), vercel, 200)
  })
  const attempts = perMinute(12)
  api.post('/api/signup', attempts, async (req, res) => {
    authReply(req, res, await register(db, signup.parse(req.body)), vercel, 201)
  })
  api.post('/api/login', attempts, async (req, res) => {
    authReply(req, res, await login(db, credentials.parse(req.body)), vercel, 200)
  })
  api.post('/genie', perMinute(50), genie(model, vercel))
  api.post('/logout', (req, res) => {
    if (req.get('x-genie') !== '1') return res.sendStatus(403)
    res.clearCookie('twiggy').sendStatus(204)
  })
  if (!vercel) api.use(express.static('public'))
  api.use(['/api', '/mcp'], async (req, res, next) => {
    const token = /^Bearer ([\w-]+)$/i.exec(req.headers.authorization ?? '')?.[1]
    if (!token) throw new Problem('AUTH', 'Supply a valid bearer token.', 401)
    res.locals.user = await authenticate(db, token ?? '')
    res.locals.shop = commerce(db, res.locals.user, Date.now, step)
    next()
  })
  api.post('/mcp', mcp(db))
  api.all('/mcp', (_req, res) => res.set('Allow', 'POST').status(405).end())
  api.get('/api/profile', async (_req, res) => res.json(res.locals.user.profile))
  api.post('/api/restaurants/search', async (req, res) => {
    res.json(await catalogue(db, res.locals.user.profile, filters.parse(req.body)))
  })
  api.get('/api/restaurants/:id/menu', async (req, res) => {
    const restaurant_id = restaurant.shape.id.parse(req.params.id)
    res.json(await menu(db, res.locals.user.profile, restaurant_id))
  })
  api.get('/api/cart', async (_req, res) => res.json(await res.locals.shop.cart()))
  api.put('/api/cart', async (req, res) => {
    const { dish_id, quantity } = line.parse(req.body)
    res.json(await res.locals.shop.edit(dish_id, quantity))
  })
  api.delete('/api/cart', async (_req, res) => res.json(await res.locals.shop.clear()))
  api.post('/api/orders/preview', async (req, res) => {
    z.strictObject({}).parse(req.body ?? {})
    res.json(await res.locals.shop.preview())
  })
  api.post('/api/orders', async (req, res) => {
    const p = placement.parse(req.body)
    res.json(await res.locals.shop.place(p.confirmation_id, p.second_ack, p.idempotency_key))
  })
  api.get('/api/orders/:id', async (req, res) =>
    res.json(await res.locals.shop.track(z.uuid().parse(req.params.id))),
  )
  api.post('/api/orders/:id/cancel', async (req, res) => {
    z.strictObject({}).parse(req.body ?? {})
    res.json(await res.locals.shop.cancel(z.uuid().parse(req.params.id)))
  })
  api.use(handleError)
  return api
}
