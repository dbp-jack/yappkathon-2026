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
  event?: { privateTopic?: string; notify: () => void },
) {
  const [online, setOnline] = useState(false)
  const { url, key, topic } = config ?? {}
  const { privateTopic, notify } = event ?? {}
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
          if (!disposed && (!notify || !document.hidden)) action()
        },
        notify ? 750 + Math.random() * 550 : roundUpdate ? 360 : 120,
      )
    }
    // 모임 명단과 개인 알림은 소켓 하나를 사용한다. 연속 입장은 한 번의 명단 조회로 모은다.
    let privateTimer: ReturnType<typeof setTimeout> | undefined
    const inbox = () => {
      if (disposed || privateTimer || !notify) return
      privateTimer = setTimeout(() => {
        privateTimer = undefined
        if (!disposed && !document.hidden) notify()
      }, 90)
    }
    import('@supabase/supabase-js')
      .then(({ createClient }) => {
        if (disposed) return
        const client = createClient(url, key, {
          auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        })
        const channel = client.channel(topic).on('broadcast', { event: 'refresh' }, () => schedule(true))
        if (roundUpdate) channel.on('broadcast', { event: 'round' }, () => schedule(false))
        let publicReady = false,
          privateReady = !privateTopic
        const ready = () => {
          if (disposed) return
          setOnline(publicReady && privateReady)
          if (publicReady && privateReady) schedule(true)
        }
        const inboxChannel = privateTopic
          ? client
              .channel(privateTopic)
              .on('broadcast', { event: 'refresh' }, inbox)
              .on('broadcast', { event: 'roster' }, () => schedule(true))
              .subscribe((state) => {
                privateReady = state === 'SUBSCRIBED'
                ready()
              })
          : null
        channel.subscribe((state) => {
          if (disposed) return
          publicReady = state === 'SUBSCRIBED'
          ready()
        })
        stop = () => {
          void Promise.all([
            client.removeChannel(channel),
            inboxChannel && client.removeChannel(inboxChannel),
          ]).finally(() => client.realtime.disconnect())
        }
      })
      .catch(() => {
        if (!disposed) setOnline(false)
      })
    return () => {
      disposed = true
      clearTimeout(timer)
      clearTimeout(privateTimer)
      stop?.()
      setOnline(false)
    }
  }, [url, key, topic, refresh, roundUpdate, privateTopic, notify])
  return online
}
