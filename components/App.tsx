'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { ChevronLeft, Heart, House, Mail, MessageCircle, UsersRound } from 'lucide-react'
import { Landing, Input, Tarot, type Draft, type Go } from './Story'
import { Result } from './Result'
import { Feed, Person, Inbox, Match } from './Social'
import { Art } from './Winter'
import type { Mine, Signal, Detail, Entry, Couple, Reading } from '@/lib/domain'

import { api, useMailboxSocket } from '@/lib/client'
import { Chat, Rooms } from './Chat'
import { recommendationsOnly, type JoinedRoom } from '@/lib/event'
import type { Letters } from '@/lib/domain'
const empty: Letters = { items: [], pendingCount: 0 }
const message = (err: unknown) =>
  err instanceof Error && /[가-힣]/.test(err.message)
    ? err.message
    : '편지를 불러오지 못했어. 잠시 후 다시 시도해 줘.'
export default function App({
  eventCode,
  renderJoin,
  onEventReady,
}: {
  eventCode?: string
  renderJoin?: (profile: Mine) => React.ReactNode
  onEventReady?: (profile: Mine) => Promise<void>
} = {}) {
  const route = usePathname()
  const demo = /^\/demo(\/|$)/.test(route)
  const path = demo ? (route.slice(5) === '/' || !route.slice(5) ? '/inbox' : route.slice(5)) : route
  const [, segment, id] = path.split('/')
  const [eventRooms, setEventRooms] = useState<JoinedRoom[]>([])
  const [listError, listFailed] = useState(false)
  const [previousDraft, edit] = useState<Draft | null>(null)
  const [me, user] = useState<Mine | null>(null),
    [ready, init] = useState(false),
    [busy, lock] = useState(false)
  const [draft, fill] = useState<Draft | null>(null),
    [chosen, reveal] = useState<number | null>(null)
  const page = eventCode ? (draft ? 'tarot' : me ? 'result' : 'input') : segment
  const social =
    !recommendationsOnly || demo || ['feed', 'u', 'inbox', 'match', 'rooms', 'chat'].includes(page)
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
  const go: Go = useCallback(
    (next, replace = false) => {
      if (demo) {
        if (/^\/(result|input|feed|tarot)$/.test(next) || next === '/') next = '/inbox'
        next = '/demo' + next
      }
      if (next === location.pathname) return
      if (replace) history.replaceState(null, '', next)
      else history.pushState(null, '', next)
      window.scrollTo(0, 0)
    },
    [demo],
  )
  const listing = useRef(0)
  const roomList = useCallback(async () => {
    if (demo || eventCode) return
    const requestId = ++listing.current
    try {
      const data = await api<{ rooms: JoinedRoom[] }>('event/rooms')
      if (requestId === listing.current) {
        // 여러 모임에 참여해도 방금 보고 있던 모임으로 먼저 돌아간다.
        const origin = location.hash.slice(1)
        const rooms = data.rooms
        const index = rooms.findIndex((room) => room.code === origin)
        if (index > 0) rooms.unshift(...rooms.splice(index, 1))
        setEventRooms(rooms)
        listFailed(false)
      }
    } catch {
      if (requestId === listing.current) listFailed(true)
    }
  }, [demo, eventCode])
  const eventMatch = eventRooms.find((room) => room.match)
  const currentRoom = eventMatch ?? eventRooms[0]
  const [mailReady, setMailReady] = useState(false)
  const [mailError, setMailError] = useState(false)
  const [revision, tick] = useState(0)
  const request = useRef(0)
  const reloadMail = useCallback(async () => {
    if (eventCode) return
    if (!me?.eligible) return
    const seq = ++request.current
    const data = await api<Letters>('signals/inbox').catch((error) => {
      if (seq === request.current) setMailError(true)
      throw error
    })
    if (seq !== request.current) return
    mail(data)
    setMailError(false)
    setMailReady(true)
    tick((v) => v + 1)
  }, [me?.eligible, me?.id, eventCode])
  const refresh = useCallback(() => {
    reloadMail().catch(() => {})
  }, [reloadMail])
  const socketRefresh = useCallback(() => {
    tick((v) => v + 1)
    if (!location.pathname.startsWith('/chat/')) void roomList()
    refresh()
  }, [refresh, roomList])
  const online = useMailboxSocket(letters.realtime, socketRefresh)
  const active = letters.items.find((s) => s.status === 'ACCEPTED')
  const resetDemo = async () => {
    if (!demo) return
    await api('demo/reset', {})
    location.assign('/demo')
  }
  const leave = (s: Signal) =>
    work(async () => {
      await api('signals/' + s.id + '/leave', {})
      celebrate(undefined)
      mail((old) => ({
        ...old,
        items: old.items.map((v) =>
          v.id === s.id ? { ...v, status: 'CLOSED', last_message: null } : v,
        ),
      }))
      go('/rooms', true)
      refresh()
      notify('대화를 끝냈어.')
    })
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
    if (!ready || eventCode) return
    if ((!social && page !== 'input') || (!me?.eligible && page !== 'rooms')) {
      if (!page || page === 'result') void roomList()
      return
    }
    let stopped = false
    const poll = () => {
      if (stopped || document.hidden) return
      if (!['chat', 'match', 'tarot'].includes(page)) void roomList()
      refresh()
    }
    poll()
    const timer = setInterval(
      poll,
      page === 'rooms' || (!online && !demo) ? 4500 : page === 'chat' && !demo ? 9000 : 30000,
    )
    document.addEventListener('visibilitychange', poll)
    window.addEventListener('santa-demo', poll)
    return () => {
      stopped = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', poll)
      window.removeEventListener('santa-demo', poll)
    }
  }, [ready, me?.id, me?.eligible, refresh, demo, online, page, roomList, eventCode, social])
  useEffect(() => {
    if (!mailReady || !['chat', 'match'].includes(page) || active?.id === id) return
    celebrate(undefined)
    go('/rooms', true)
    notify('더 이상 열 수 없는 대화야.')
  }, [page, id, active?.id, mailReady, go, notify])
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
      if (page === 'rooms') return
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
      } else if (page === 'inbox') return
      else if ((page === 'match' || page === 'chat') && id) {
        if (match?.id === id) return
        if (page === 'chat') {
          api<{ other: Entry; course: Couple }>('signals/' + id + '/course', {})
            .then((v) => {
              if (current) celebrate({ ...v, id })
            })
            .catch(() => {})
          return
        }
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
  }, [path, page, ready, attempt, me?.id, go, reloadMail])
  useEffect(() => {
    if (eventCode) window.scrollTo(0, 0)
  }, [eventCode, page])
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
      const { profileId, profile } = await api<{ profileId: string; profile?: Mine }>('profiles', {
        ...draft,
        choice,
        createOnly: !!eventCode || !me,
        eventCode,
      })
      if (eventCode && profile) {
        reveal(profile.tarot)
        // 카드 공개 애니메이션과 방 등록을 겹치고, 등록에 실패해도 개인 운세는 그대로 둔다.
        await Promise.all([
          new Promise((resolve) => setTimeout(resolve, 550)),
          draft.shareInRoom ? onEventReady?.(profile) : undefined,
        ])
        user(profile)
        edit(null)
        fill(null)
        return
      }
      const p = await api<Mine>('profiles/' + profileId)
      request.current++
      mail(empty)
      setMailReady(false)
      celebrate(undefined)
      reveal(p.tarot)
      const [result] = await Promise.all([
        api<Reading>('profiles/' + profileId + '/generate', {}).catch(() => null),
        new Promise((r) => setTimeout(r, 1500)),
      ])
      user({ ...p, ai_result: result })
      edit(null)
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
      refresh()
      notify(isShared ? '피드에 내 편지를 올렸어.' : '이제 나만 볼 수 있어.')
    })
  const send = () =>
    work(async () => {
      await api('signals', { toId: id })
      await reloadMail()
      go('/inbox')
      notify('마음을 담아 보냈어!')
    })
  const respond = (s: Signal, ok: boolean) =>
    work(async () => {
      try {
        await api('signals/' + s.id + '/respond', { action: ok ? 'ACCEPT' : 'DECLINE' })
        request.current++
        if (ok) {
          mail((old) => ({
            ...old,
            pendingCount: 0,
            items: old.items.map((item) =>
              item.id === s.id
                ? { ...item, status: 'ACCEPTED' }
                : item.status === 'PENDING'
                  ? { ...item, status: 'DECLINED' }
                  : item,
            ),
          }))
          go('/match/' + s.id)
        } else notify('신호를 거절했어.')
      } finally {
        refresh()
      }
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
          <button
            className="text-button"
            onClick={() => (eventCode ? location.assign('/event') : go('/'))}
          >
            처음으로
          </button>
        </div>
      )
    if (!page) return <Landing me={me} go={go} room={currentRoom} ready={ready} />
    if (!ready) return wait
    if (!eventCode && page === 'input' && (active || eventMatch))
      return (
        <div className="empty">
          <Art name="yappu-letter" />
          <h2>진행 중인 대화가 있어요</h2>
          <p>새 운세를 뽑으려면 먼저 채팅방에서 대화를 마쳐 주세요.</p>
          <button className="primary" onClick={() => go('/rooms')}>
            나의 채팅방
          </button>
        </div>
      )
    if (page === 'input')
      return (
        <Input
          me={me}
          room={eventCode}
          initial={previousDraft}
          start={(v) => {
            edit(null)
            fill(v)
            if (!eventCode) go('/tarot')
          }}
        />
      )
    if (page === 'tarot' && draft)
      return <Tarot name={draft.nickname} busy={busy} pick={pick} chosen={chosen} />
    if (page === 'rooms')
      return !mailReady && !mailError && me?.eligible ? (
        wait
      ) : (
        <Rooms
          items={letters.items}
          events={eventRooms}
          listError={listError || mailError}
          retry={() => {
            void roomList()
            refresh()
          }}
          eligible={!!me?.eligible}
          leaveEvent={(code, matchId) =>
            work(async () => {
              try {
                await api('event/' + code, { action: 'leave', matchId })
                notify('현장 대화를 끝냈어.')
              } finally {
                await roomList()
              }
            })
          }
          go={go}
          demo={demo}
          leave={leave}
          busy={busy}
          reset={resetDemo}
        />
      )
    if (!me) return wait
    if (page === 'result' && me.ai_result)
      return (
        <Result
          me={me}
          go={go}
          share={share}
          busy={busy}
          notify={notify}
          entry={renderJoin?.(me)}
          room={currentRoom}
          rooms={eventRooms}
        />
      )
    if (page === 'feed' && people)
      return <Feed me={me} go={go} people={people} active={active} eventMatch={eventMatch} />
    if (page === 'chat' && active && active.id === id)
      return (
        <Chat
          key={active.id}
          room={active}
          go={go}
          online={online}
          demo={demo}
          revision={revision}
          leave={leave}
          busy={busy}
          refresh={refresh}
          course={match?.id === id ? match.course : null}
        />
      )
    if (page === 'u' && detail?.person.id === id && detail)
      return (
        <Person
          me={me}
          go={go}
          detail={detail}
          signal={letters.items.find((s) => s.other.id === id)}
          active={active}
          eventMatch={eventMatch}
          demo={demo}
          send={send}
          busy={busy}
        />
      )
    if (page === 'inbox' && mailError && !mailReady)
      return (
        <div className="empty">
          <p>신호함에 연결하지 못했어요.</p>
          <button className="secondary" onClick={refresh}>
            다시 연결하기
          </button>
          <button className="text-button" onClick={() => go('/rooms')}>
            나의 채팅방
          </button>
        </div>
      )
    if (page === 'inbox')
      return !mailReady ? (
        wait
      ) : (
        <Inbox
          eventMatch={eventMatch}
          go={go}
          demo={demo}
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
    match: '/rooms',
    rooms: me?.eligible ? '/inbox' : '/',
    chat: '/rooms',
  }
  return (
    <div className={'app ' + (page === 'tarot' ? 'night' : '')}>
      {demo && page !== 'chat' && (
        <div className="demo-bar">
          <span>체험 모드 · 예시 인물</span>
          <button onClick={resetDemo}>처음부터</button>
          <a href="/">체험 끝내기</a>
        </div>
      )}
      {page && page !== 'chat' && (
        <header>
          <button
            aria-label="뒤로"
            disabled={busy}
            onClick={() =>
              eventCode
                ? page === 'tarot'
                  ? (edit(draft), fill(null))
                  : location.assign('/event')
                : demo && page === 'inbox'
                  ? location.assign('/')
                  : go(demo && page === 'u' ? '/inbox' : previous[page] || '/')
            }
          >
            <ChevronLeft />
          </button>
          <button
            className="wordmark"
            onClick={() => (eventCode ? location.assign('/') : go('/'))}
            disabled={busy}
          >
            Santa <span>YAPP</span>
          </button>
          <div>
            {eventCode ? (
              <span className="entry-code">모임 · {eventCode}</span>
            ) : social && me?.eligible && page !== 'tarot' ? (
              <>
                {!demo && (
                  <>
                    <button aria-label="내 운세" onClick={() => go('/result')}>
                      <Heart size={20} />
                    </button>
                    <button aria-label="인연 피드" onClick={() => go('/feed')}>
                      <UsersRound size={21} />
                    </button>
                  </>
                )}
                <button aria-label="신호함" onClick={() => go('/inbox')}>
                  <Mail size={21} />
                  {letters.pendingCount > 0 && <i>{letters.pendingCount}</i>}
                </button>
                {(active || eventMatch) && (
                  <button aria-label="채팅방 관리" onClick={() => go('/rooms')}>
                    <MessageCircle size={21} />
                    <i className="active-dot" />
                  </button>
                )}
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
