import express, { type ErrorRequestHandler } from 'express'
import { rateLimit } from 'express-rate-limit'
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
import { filters, catalogue } from './catalogue.js'
import { commerce } from './commerce.js'

const line = z.strictObject({ dish_id: dish.shape.id, quantity: z.int().min(0).max(99) })
const placement = z.strictObject({
  confirmation_id: z.uuid(),
  confirmed: z.literal(true),
  second_ack: z.boolean().optional(),
  idempotency_key: z.string().trim().min(1).max(128).optional(),
})
const handleError: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof Problem)
    return res.status(err.status).json({ code: err.code, message: err.message })
  if (err instanceof z.ZodError)
    return res
      .status(400)
      .json({
        code: 'INPUT',
        message: 'Check request fields',
        fields: err.issues.map((i) => i.path.join('.')),
      })
  if (err.status === 413 || err.status === 400)
    return res.status(err.status).json({ code: 'BODY', message: 'Send valid JSON up to 64 KB.' })
  res.status(500).json({ code: 'INTERNAL', message: 'Please retry shortly.' })
}

export function app(db: DB) {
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
  api.get('/health', (_req, res) => {
    const ok = ready(db)
    res.status(ok ? 200 : 503).json({ ok })
  })
  api.use(rateLimit({ windowMs: 60000, limit: 600 }))
  api.use(express.json({ limit: '64kb' }))
  api.post('/api/eval/token', rateLimit({ windowMs: 60000, limit: 90 }), (req, res) => {
    res.json({ token: createUser(db, profile.parse(req.body)) })
  })
  const attempts = rateLimit({ windowMs: 60000, limit: 12 })
  api.post('/api/signup', attempts, async (req, res) => {
    res.status(201).json({ token: await register(db, signup.parse(req.body)) })
  })
  api.post('/api/login', attempts, async (req, res) => {
    res.json({ token: await login(db, credentials.parse(req.body)) })
  })
  api.use('/api', (req, res, next) => {
    const token = /^Bearer ([\w-]+)$/i.exec(req.headers.authorization ?? '')?.[1]
    res.locals.user = authenticate(db, token ?? '')
    res.locals.shop = commerce(db, res.locals.user, Date.now, step)
    next()
  })
  api.get('/api/profile', (_req, res) => res.json(res.locals.user.profile))
  api.post('/api/restaurants/search', (req, res) => {
    res.json(catalogue(db, res.locals.user.profile, filters.parse(req.body)))
  })
  api.get('/api/restaurants/:id/menu', (req, res) => {
    const restaurant_id = restaurant.shape.id.parse(req.params.id)
    const menu = catalogue(db, res.locals.user.profile, { restaurant_id })[0]
    if (!menu) throw new Problem('MENU', 'Choose an open restaurant with matching dishes.', 404)
    res.json(menu)
  })
  api.get('/api/cart', (_req, res) => res.json(res.locals.shop.cart()))
  api.put('/api/cart', (req, res) => {
    const { dish_id, quantity } = line.parse(req.body)
    res.json(res.locals.shop.edit(dish_id, quantity))
  })
  api.delete('/api/cart', (_req, res) => res.json(res.locals.shop.clear()))
  api.post('/api/orders/preview', (req, res) => {
    z.strictObject({}).parse(req.body ?? {})
    res.json(res.locals.shop.preview())
  })
  api.post('/api/orders', (req, res) => {
    const p = placement.parse(req.body)
    res.json(res.locals.shop.place(p.confirmation_id, p.second_ack, p.idempotency_key))
  })
  api.get('/api/orders/:id', (req, res) =>
    res.json(res.locals.shop.track(z.uuid().parse(req.params.id))),
  )
  api.post('/api/orders/:id/cancel', (req, res) => {
    z.strictObject({}).parse(req.body ?? {})
    res.json(res.locals.shop.cancel(z.uuid().parse(req.params.id)))
  })
  api.use(handleError)
  return api
}
