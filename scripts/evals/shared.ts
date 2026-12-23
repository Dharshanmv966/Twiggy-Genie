import assert from 'node:assert/strict'
export const base = new URL(process.argv[2] ?? 'http://127.0.0.1:3000').origin
assert(
  base === 'https://twiggy-genie-nine-phi.vercel.app' ||
    ['127.0.0.1', 'localhost'].includes(new URL(base).hostname),
)
export class Quota extends Error {
  constructor(public seconds = 0) {
    super('Rate limited')
  }
}
export async function post(path: string, body: unknown, token?: string) {
  const r = await fetch(base + path, {
    method: 'POST',
    redirect: 'error',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: 'Bearer ' + token, 'x-genie': '1' } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(path === '/genie' ? 65000 : 25000),
  })
  if (r.status === 429) throw new Quota(Number(r.headers.get('retry-after')) || 0)
  assert(r.ok, path + ' HTTP ' + r.status)
  return r
}
export async function issue(profile: object) {
  const { token } = await (await post('/api/eval/token', { budget: 5000, ...profile })).json()
  assert(token)
  return token as string
}
