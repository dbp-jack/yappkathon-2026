import type { Letters } from './domain'
import { useEffect, useState } from 'react'

export class RequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly field?: string,
  ) {
    super(message)
  }
}

export async function api<T>(url: string, body?: unknown, method = body ? 'POST' : 'GET'): Promise<T> {
  if (/^\/demo(\/|$)/.test(location.pathname)) {
    const { simulate } = await import('./demo')
    return simulate(url, body) as T
  }
  const res = await fetch('/api/' + url, {
    cache: 'no-store',
    method,
    headers: { 'content-type': 'application/json', 'x-santa': '1' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || data?.error)
    throw new RequestError(data?.error || '연결이 잠시 끊겼어. 다시 시도해 줘.', res.status, data?.field)
  return data
}

// Broadcast carries an invalidation only. The cookie-authenticated API decides what is visible.
export function useMailboxSocket(
  config: Letters['realtime'],
  refresh: () => void,
  roundUpdate?: () => void,
) {
  const [online, setOnline] = useState(false)
  const { url, key, topic } = config ?? {}
  useEffect(() => {
    if (!url || !key || !topic) return
    let disposed = false
    let stop: (() => void) | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    // Batch bursts without postponing the first update indefinitely. A roster update
    // subsumes any pending vote counts, never the other way around.
    let needsFull = false
    const schedule = (full: boolean) => {
      needsFull ||= full
      if (disposed || timer) return
      timer = setTimeout(
        () => {
          timer = undefined
          const action = needsFull || !roundUpdate ? refresh : roundUpdate
          needsFull = false
          if (!disposed) action()
        },
        roundUpdate ? 360 : 120,
      )
    }
    import('@supabase/supabase-js')
      .then(({ createClient }) => {
        if (disposed) return
        const client = createClient(url, key, {
          auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        })
        const channel = client.channel(topic).on('broadcast', { event: 'refresh' }, () => schedule(true))
        if (roundUpdate) channel.on('broadcast', { event: 'round' }, () => schedule(false))
        channel.subscribe((state) => {
          if (disposed) return
          setOnline(state === 'SUBSCRIBED')
          if (state === 'SUBSCRIBED') schedule(true)
        })
        stop = () => {
          void client.removeChannel(channel).finally(() => client.realtime.disconnect())
        }
      })
      .catch(() => {
        if (!disposed) setOnline(false)
      })
    return () => {
      disposed = true
      clearTimeout(timer)
      stop?.()
      setOnline(false)
    }
  }, [url, key, topic, refresh, roundUpdate])
  return online
}
