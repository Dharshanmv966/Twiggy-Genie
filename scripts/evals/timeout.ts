// A rejected interpretation, HTTP error, quota response or abort is never a timeout retry.
export function networkTimeout(e: unknown) {
  if (!(e instanceof Error)) return false
  const code = (e.cause as { code?: string } | undefined)?.code
  return e.name === 'TimeoutError' ||
    (e instanceof TypeError && e.message === 'fetch failed' &&
      ['ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT'].includes(code ?? ''))
}
