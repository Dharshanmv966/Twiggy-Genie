import { createHash, randomUUID } from 'node:crypto'
import type { Request, RequestHandler } from 'express'
import { ipKeyGenerator } from 'express-rate-limit'
import type { DB } from './db.js'

export function address(req: Request, vercel: boolean) {
  const edge = vercel ? req.get('x-forwarded-for')?.split(',')[0].trim() : undefined
  return ipKeyGenerator(edge || req.socket.remoteAddress || 'unknown')
}

export function chatToken(req: Request) {
  return (
    /(?:^|;\s*)twiggy=([\w-]+)/.exec(req.headers.cookie ?? '')?.[1] ??
    req.get('authorization')?.match(/^Bearer ([\w-]+)$/)?.[1]
  )
}

// One atomic write across instances. Expire unrelated keys only during active traffic.
export async function allowed(db: DB, keys: [string, number][]) {
  const { rows } = await db.query(
    `
    WITH incoming AS (
      SELECT * FROM unnest($1::text[], $2::int[]) AS t(bucket, cap)
    ), cleanup AS (
      DELETE FROM request_limits WHERE expires_at <= now()
      AND bucket NOT IN (SELECT bucket FROM incoming)
    ), updated AS (
      INSERT INTO request_limits AS r (bucket, hits, expires_at)
      SELECT bucket, 1, now()+interval '1 minute' FROM incoming ORDER BY bucket
      ON CONFLICT (bucket) DO UPDATE SET
        hits = CASE WHEN r.expires_at <= now() THEN 1 ELSE r.hits+1 END,
        expires_at = CASE WHEN r.expires_at <= now() THEN excluded.expires_at ELSE r.expires_at END
      RETURNING bucket,hits
    )
    SELECT bool_and(hits <= cap) AS ok FROM updated JOIN incoming USING(bucket)`,
    [
      keys.map(([key]) => createHash('sha256').update(key).digest('hex')),
      keys.map(([, cap]) => cap),
    ],
  )
  return rows[0].ok === true
}

export function quota(db: DB, vercel: boolean, route: 'signup' | 'token' | 'chat'): RequestHandler {
  return async (req, res, next) => {
    const scope = route === 'token' && req.get('x-genie') === '1' ? 'demo' : route
    const keys: [string, number][] = [
      [
        scope + ':ip:' + address(req, vercel),
        scope === 'chat' ? 100 : scope === 'demo' ? 60 : scope === 'signup' ? 12 : 120,
      ],
    ]
    if (scope === 'chat') {
      const token = chatToken(req)
      if (!token || req.get('x-genie') !== '1') return res.sendStatus(401)
      keys.push(['chat:session:' + token, 30])
    } else if (scope !== 'token') {
      // Keep a browser identity across repeated demo signups and logouts.
      let id = /(?:^|;\s*)demo_id=([a-f0-9-]{36})(?:;|$)/.exec(req.headers.cookie ?? '')?.[1]
      if (!id) {
        id = randomUUID()
        res.cookie('demo_id', id, {
          httpOnly: true,
          secure: vercel,
          sameSite: 'strict',
          maxAge: 86400000,
        })
      }
      keys.push([scope + ':browser:' + id, 10])
    }
    if (await allowed(db, keys)) return next()
    res
      .set('Retry-After', '60')
      .status(429)
      .json({ code: 'RATE_LIMIT', message: 'Please try again in a minute.' })
  }
}
