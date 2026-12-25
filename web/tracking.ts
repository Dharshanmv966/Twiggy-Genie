// Only user activity renews tracking. A status update must not keep an idle tab alive.
export function trackWhileActive(
  poll: (signal: AbortSignal) => Promise<void>,
  watch?: (signal: AbortSignal) => Promise<boolean>,
) {
  let streaming = !!watch
  let idle: ReturnType<typeof setTimeout> | undefined
  let timer: ReturnType<typeof setInterval> | undefined
  let pending: AbortController | undefined
  let lastActivity = 0

  function pause() {
    clearTimeout(idle)
    clearInterval(timer)
    timer = undefined
    pending?.abort()
    pending = undefined
  }

  async function tick() {
    if (document.hidden || Date.now() - lastActivity >= 90_000) return pause()
    if (pending) return
    const controller = new AbortController()
    pending = controller
    try {
      if (streaming && watch) {
        const renew = await watch(controller.signal)
        if (!controller.signal.aborted) streaming = renew
      } else await poll(controller.signal)
    } finally {
      if (pending === controller) pending = undefined
    }
  }

  function resume() {
    if (document.hidden) return pause()
    lastActivity = Date.now()
    clearTimeout(idle)
    idle = setTimeout(pause, 90_000)
    if (timer === undefined) {
      streaming = !!watch
      timer = setInterval(tick, 15_000)
      if (streaming) void tick()
    }
  }

  const events = ['pointerdown', 'keydown', 'wheel', 'pageshow']
  for (const event of events) window.addEventListener(event, resume, { passive: true })
  document.addEventListener('visibilitychange', resume)
  window.addEventListener('pagehide', pause)
  resume()
  return () => {
    pause()
    for (const event of events) window.removeEventListener(event, resume)
    document.removeEventListener('visibilitychange', resume)
    window.removeEventListener('pagehide', pause)
  }
}
