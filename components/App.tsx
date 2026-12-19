'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { ChevronLeft, Heart, House, Mail, UsersRound } from 'lucide-react'
import { Landing, Input, Tarot, type Draft, type Go } from './Story'
import { Result } from './Result'
import { Feed, Person, Inbox, Match } from './Social'
import { Art } from './Winter'
import type { Mine, Signal, Detail, Entry, Couple, Reading } from '@/lib/domain'

async function api<T>(url: string, body?: unknown, method = body ? 'POST' : 'GET'): Promise<T> {
  const res = await fetch('/api/' + url, {
    cache: 'no-store',
    method,
    headers: { 'content-type': 'application/json', 'x-santa': '1' },
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || data?.error) throw new Error(data?.error || '연결이 잠시 끊겼어. 다시 시도해 줘.')
  return data
}
type Letters = { pendingCount: number; items: Signal[] }
const empty: Letters = { items: [], pendingCount: 0 }
const message = (err: unknown) =>
  err instanceof Error && /[가-힣]/.test(err.message)
    ? err.message
    : '편지를 불러오지 못했어. 잠시 후 다시 시도해 줘.'
export default function App() {
  const path = usePathname()
  const [, page, id] = path.split('/')
  const [me, user] = useState<Mine | null>(null),
    [ready, init] = useState(false),
    [busy, lock] = useState(false)
  const [draft, fill] = useState<Draft | null>(null),
    [chosen, reveal] = useState<number | null>(null)
  const [letters, mail] = useState<Letters>(empty),
    [people, feed] = useState<Entry[]>()
  const [detail, look] = useState<Detail>(),
    [match, celebrate] = useState<{ id: string; other: Entry; course: Couple }>()
  const [error, fail] = useState(''),
    [attempt, retry] = useState(0),
    [toast, say] = useState('')
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const working = useRef(false)
  const notify = useCallback((s: string) => {
    say(s)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => say(''), 3200)
  }, [])
  const go: Go = useCallback((next, replace = false) => {
    if (next === location.pathname) return
    if (replace) history.replaceState(null, '', next)
    else history.pushState(null, '', next)
    window.scrollTo(0, 0)
  }, [])
  const reloadMail = useCallback(async () => {
    if (!me?.eligible) return
    const data = await api<Letters>('signals/inbox')
    mail(data)
  }, [me?.eligible])
  useEffect(() => {
    if (ready) return
    let current = true
    api<Mine | null>('me')
      .then((v) => {
        if (current) {
          user(v)
          init(true)
        }
      })
      .catch((e) => {
        if (current) fail(message(e))
      })
    return () => {
      current = false
    }
  }, [ready, attempt])
  useEffect(() => {
    if (!me?.eligible) return
    let stopped = false
    const poll = () => {
      if (!stopped && !document.hidden) reloadMail().catch(() => {})
    }
    poll()
    const timer = setInterval(poll, 10000)
    document.addEventListener('visibilitychange', poll)
    return () => {
      stopped = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', poll)
    }
  }, [me?.id, me?.eligible, reloadMail])
  useEffect(() => {
    if (!ready) return
    if (page !== 'tarot') {
      fill(null)
      reveal(null)
    }
    let current = true
    fail('')
    const load = async () => {
      if (!page || page === 'input') return
      if (page === 'tarot') {
        if (!draft && !working.current) go(me ? '/result' : '/input', true)
        return
      }
      if (!me) {
        go('/input', true)
        return
      }
      if (page === 'result') {
        if (!me.ai_result) {
          const r = await api<Reading>('profiles/' + me.id + '/generate', {})
          if (current) user({ ...me, ai_result: r })
        }
        return
      }
      if (!me.eligible) {
        go('/result', true)
        return
      }
      if (page === 'feed') {
        feed(undefined)
        const v = await api<Entry[]>('feed')
        if (current) feed(v)
      } else if (page === 'u' && id) {
        look(undefined)
        const v = await api<Detail>('compat/' + id)
        if (current) look(v)
      } else if (page === 'inbox') await reloadMail()
      else if (page === 'match' && id) {
        celebrate(undefined)
        const v = await api<{ other: Entry; course: Couple }>('signals/' + id + '/course', {})
        if (current) celebrate({ ...v, id })
      } else go('/', true)
    }
    load().catch((e) => {
      if (current) fail(message(e))
    })
    return () => {
      current = false
    }
  }, [path, ready, attempt, me?.id, go, reloadMail])
  useEffect(() => {
    if (page !== 'inbox' && page !== 'u') return
    const pending = letters.items.find((s) => s.other.is_seed && s.status === 'PENDING' && !s.incoming)
    if (!pending) return
    const delay = Math.max(700, 5300 - (Date.now() - new Date(pending.created_at).getTime()))
    const t = setTimeout(() => reloadMail().catch(() => {}), Math.min(5600, delay))
    return () => clearTimeout(t)
  }, [letters, page, reloadMail])
  async function work(action: () => Promise<void>) {
    if (working.current) return false
    working.current = true
    lock(true)
    try {
      await action()
      return true
    } catch (e) {
      notify(message(e))
      return false
    } finally {
      working.current = false
      lock(false)
    }
  }
  function pick(choice: number) {
    if (!draft) return
    work(async () => {
      const { profileId } = await api<{ profileId: string }>('profiles', { ...draft, choice })
      const p = await api<Mine>('profiles/' + profileId)
      mail(empty)
      reveal(p.tarot)
      const [result] = await Promise.all([
        api<Reading>('profiles/' + profileId + '/generate', {}).catch(() => null),
        new Promise((r) => setTimeout(r, 1500)),
      ])
      user({ ...p, ai_result: result })
      fill(null)
      if (location.pathname === '/tarot') go('/result', true)
    })
  }
  const share = async (isShared: boolean, allowSignal: boolean) =>
    work(async () => {
      if (!me) return
      await api('profiles/' + me.id + '/share', { isShared, allowSignal }, 'PATCH')
      user({ ...me, is_shared: isShared, allow_signal: allowSignal })
      if (!isShared) mail(empty)
      notify(isShared ? '피드에 내 편지를 올렸어.' : '이제 나만 볼 수 있어.')
    })
  const send = () =>
    work(async () => {
      await api('signals', { toId: id })
      go('/inbox')
      notify('마음을 담아 보냈어!')
    })
  const respond = (s: Signal, ok: boolean) =>
    work(async () => {
      await api('signals/' + s.id + '/respond', { action: ok ? 'ACCEPT' : 'DECLINE' })
      if (ok) go('/match/' + s.id)
      else notify('신호를 거절했어.')
      await reloadMail()
    })
  const wait = (
    <div className="empty loading" role="status">
      <Art name="laptop" />
      <h2>
        {page === 'match'
          ? '둘만의 코스를 짜고 있어'
          : page === 'u'
            ? '두 사람의 궁합을 읽고 있어'
            : '산타가 편지를 꺼내고 있어'}
      </h2>
      <div className="loader" />
    </div>
  )
  function content() {
    if (error)
      return (
        <div className="empty">
          <Art name="orange" />
          <p>{error}</p>
          <button
            className="primary"
            onClick={() => {
              fail('')
              retry(attempt + 1)
            }}
          >
            다시 시도하기
          </button>
          <button className="text-button" onClick={() => go('/')}>
            처음으로
          </button>
        </div>
      )
    if (!page) return <Landing me={me} go={go} />
    if (!ready) return wait
    if (page === 'input')
      return (
        <Input
          me={me}
          start={(v) => {
            fill(v)
            go('/tarot')
          }}
        />
      )
    if (page === 'tarot' && draft)
      return <Tarot name={draft.nickname} busy={busy} pick={pick} chosen={chosen} />
    if (!me) return wait
    if (page === 'result' && me.ai_result)
      return <Result me={me} go={go} share={share} busy={busy} notify={notify} />
    if (page === 'feed' && people) return <Feed me={me} go={go} people={people} />
    if (page === 'u' && detail?.person.id === id && detail)
      return (
        <Person
          me={me}
          go={go}
          detail={detail}
          signal={letters.items.find((s) => s.other.id === id)}
          send={send}
          busy={busy}
        />
      )
    if (page === 'inbox')
      return (
        <Inbox
          go={go}
          items={letters.items}
          busy={busy}
          respond={respond}
          refresh={() => reloadMail().catch((e) => notify(message(e)))}
        />
      )
    if (page === 'match' && match && match.id === id) return <Match me={me} go={go} {...match} />
    return wait
  }
  const previous: Record<string, string> = {
    input: '/',
    tarot: '/input',
    result: '/',
    feed: '/result',
    u: '/feed',
    inbox: '/result',
    match: '/inbox',
  }
  return (
    <div className={'app ' + (page === 'tarot' ? 'night' : '')}>
      {page && (
        <header>
          <button aria-label="뒤로" disabled={busy} onClick={() => go(previous[page] || '/')}>
            <ChevronLeft />
          </button>
          <button className="wordmark" onClick={() => go('/')} disabled={busy}>
            Santa <span>YAPP</span>
          </button>
          <div>
            {me?.eligible && page !== 'tarot' ? (
              <>
                <button aria-label="내 운세" onClick={() => go('/result')}>
                  <Heart size={20} />
                </button>
                <button aria-label="인연 피드" onClick={() => go('/feed')}>
                  <UsersRound size={21} />
                </button>
                <button aria-label="신호함" onClick={() => go('/inbox')}>
                  <Mail size={21} />
                  {letters.pendingCount > 0 && <i>{letters.pendingCount}</i>}
                </button>
              </>
            ) : (
              <button disabled={busy} aria-label="홈" onClick={() => go('/')}>
                <House size={20} />
              </button>
            )}
          </div>
        </header>
      )}
      {content()}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  )
}
