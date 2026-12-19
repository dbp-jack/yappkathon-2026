import type { Letters } from './domain'
import { useEffect, useState } from 'react'

export class RequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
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
    throw new RequestError(data?.error || '연결이 잠시 끊겼어. 다시 시도해 줘.', res.status)
  return data
}

// Broadcast carries an invalidation only. The cookie-authenticated API decides what is visible.
export function useMailboxSocket(config: Letters['realtime'], refresh: () => void) {
  const [online, setOnline] = useState(false)
  const { url, key, topic } = config ?? {}
  useEffect(() => {
    if (!url || !key || !topic) return
    let disposed = false
    let stop: (() => void) | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    const fetchUpdates = () => {
      if (disposed || timer) return
      timer = setTimeout(() => {
        timer = undefined
        if (!disposed) refresh()
      }, 120)
    }
    import('@supabase/supabase-js')
      .then(({ createClient }) => {
        if (disposed) return
        const client = createClient(url, key, {
          auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        })
        const channel = client
          .channel(topic)
          .on('broadcast', { event: 'refresh' }, fetchUpdates)
          .subscribe((state) => {
            if (disposed) return
            setOnline(state === 'SUBSCRIBED')
            if (state === 'SUBSCRIBED') fetchUpdates()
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
  }, [url, key, topic, refresh])
  return online
}
