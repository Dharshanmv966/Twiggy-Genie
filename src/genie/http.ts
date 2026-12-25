import { setTimeout as delay } from 'node:timers/promises'
import type { DB } from '../db.js'
import { usual } from './usual.js'
import { chatToken } from '../limits.js'
import { createHmac } from 'node:crypto'
import type { Request, Response, RequestHandler } from 'express'
import { z } from 'zod'
import { connect } from './client.js'
import { ModelError, type Provider } from './provider.js'
import { turn, type State } from './turn.js'

export function authReply(
  req: Request,
  res: Response,
  token: string,
  secure: boolean,
  status: number,
) {
  if (req.get('x-genie') !== '1') return res.status(status).json({ token })
  res.cookie('twiggy', token, { httpOnly: true, secure, sameSite: 'strict', maxAge: 86400000 })
  return res.status(status).json({ ok: true })
}
// Bind conversation state to the session. Never trust a browser-supplied approval flag.
function sign(payload: string, key: string) {
  return createHmac('sha256', key).update(payload).digest('base64url')
}
function read(value: string, key: string): State {
  const [payload, mac] = value.split('.')
  if (!payload || sign(payload, key) !== mac) return {}
  return JSON.parse(Buffer.from(payload, 'base64url').toString())
}
const input = z.strictObject({
  message: z.string().trim().max(650).default(''),
  state: z.string().max(4096).default(''),
  watch: z.boolean().optional(),
  poll: z.boolean().optional(),
})
export function genie(model: Provider, vercel: boolean, db: DB): RequestHandler {
  return async (req, res) => {
    const token = chatToken(req)
    if (!token || req.get('x-genie') !== '1') return res.sendStatus(401)
    const { message, state, poll, watch } = input.parse(req.body)
    const previous = read(state, token)
    // Fixed deployment URL prevents forwarding credentials to an untrusted Host header.
    const origin = vercel
      ? 'https://twiggy-genie-nine-phi.vercel.app'
      : 'http://127.0.0.1:' + req.socket.localPort
    const started = Date.now()
    const cancel = new AbortController()
    res.on('close', () => cancel.abort())
    const signal = AbortSignal.any([cancel.signal, AbortSignal.timeout(49000)])
    res.set({
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store, no-transform',
      'X-Accel-Buffering': 'no',
    })
    res.flushHeaders()
    const send = (event: Record<string, unknown>) =>
      res.write('data: ' + JSON.stringify(event) + '\n\n')
    let session: Awaited<ReturnType<typeof connect>> | undefined
    try {
      send({ progress: 'Connecting to Twiggy' })
      session = await connect(new URL('/mcp', origin), token, send, signal)
      if (watch) {
        if (!previous.orderId) return
        // Stay below the eight-call cap and leave room for a slow last read.
        let last = ''
        for (let n = 0; n < 7; n++) {
          if (n) await delay(5500, undefined, { signal })
          if (Date.now() - started >= 36000) break
          const order = await session.call('track_order', { order_id: previous.orderId })
          if (order.status !== last) send({ order })
          last = order.status
          if (last === 'CANCELLED' || last === 'DELIVERED') return
        }
        send({ renew: true })
        return
      }
      if (poll) {
        if (previous.orderId)
          send({ order: await session.call('track_order', { order_id: previous.orderId }) })
        return
      }
      const result = await turn(message, previous, session.call, model, send, () => usual(db, token))
      const payload = Buffer.from(JSON.stringify(result.state)).toString('base64url')
      send({ cart: result.cart })
      for (const delta of result.reply.match(/.{1,28}(?:\s|$)|\S+\s*/gs) ?? []) {
        send({ delta })
        await new Promise((resolve) => setTimeout(resolve, 24))
      }
      send({
        done: true,
        state: payload + '.' + sign(payload, token),
        cart: result.cart,
        order: result.order,
        preview: !!result.state.preview,
      })
    } catch (e) {
      if (cancel.signal.aborted) return
      console.warn(
        'Genie failed',
        signal.aborted
          ? 'disconnect or deadline'
          : e instanceof ModelError
            ? 'model'
            : session
              ? 'tool'
              : 'connect',
        Date.now() - started,
      )
      send({
        failure:
          e instanceof ModelError
            ? e.message
            : !session
              ? 'Session unavailable. Sign in again or retry shortly.'
              : 'I couldn’t finish that step. Check your cart before trying again.',
      })
    } finally {
      res.end()
      await session?.close()
    }
  }
}
