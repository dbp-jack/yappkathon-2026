import { useEffect, useRef, useState } from 'react'
import {
  ArrowUp,
  ChevronLeft,
  Gamepad2,
  RefreshCw,
  ChevronRight,
  LogOut,
  MapPin,
  MessageCircle,
  Sparkles,
  X,
} from 'lucide-react'
import { api, RequestError } from '@/lib/client'
import type { ChatMessage, Couple, Signal } from '@/lib/domain'
import type { Go } from './Story'
import { recommendationsOnly, type JoinedRoom } from '@/lib/event'
import { Zodiac } from './Zodiac'
import { Art } from './Winter'

const time = (v: string) =>
  new Date(v).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })
const issue = (e: unknown) =>
  e instanceof Error && /[가-힣]/.test(e.message) ? e.message : '연결을 확인하고 다시 시도해 줘.'

export function Confirm({
  room,
  leave = false,
  close,
  confirm,
  busy,
}: {
  room: { other: { nickname: string; animal: number } }
  leave?: boolean
  close: () => void
  confirm: () => void
  busy: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const box = dialog.current!
    box.showModal()
    return () => box.close()
  }, [])
  return (
    <dialog
      className="decision"
      ref={dialog}
      aria-labelledby="decision-title"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <button className="dismiss" aria-label="닫기" disabled={busy} onClick={close}>
        <X size={22} />
      </button>
      <Zodiac animal={room.other.animal} size={108} />
      <h2 id="decision-title">
        {room.other.nickname} 님과
        <br />
        {leave ? '대화를 끝낼까?' : '매칭할까?'}
      </h2>
      <p>
        {leave
          ? '나가면 두 사람의 매칭이 끝나고, 대화와 추천 코스를 다시 열 수 없어.'
          : '이 사람과만 채팅방이 열려. 두 사람이 주고받은 다른 대기 중 신호는 모두 거절돼.'}
      </p>
      <button className="primary" disabled={busy} onClick={confirm}>
        {leave ? '나가고 매칭 끝내기' : '이 사람과 매칭하기'}
      </button>
      <button className="text-button" disabled={busy} onClick={close}>
        {leave ? '계속 대화하기' : '조금 더 볼래'}
      </button>
    </dialog>
  )
}

export function Rooms({
  items,
  events,
  eligible,
  listError,
  retry,
  go,
  demo,
  leave,
  leaveEvent,
  busy,
  reset,
}: {
  items: Signal[]
  events: JoinedRoom[]
  eligible: boolean
  listError: boolean
  retry: () => void
  leaveEvent: (code: string, id: string) => void
  go: Go
  demo: boolean
  leave: (s: Signal) => void
  busy: boolean
  reset: () => void
}) {
  const open = items.find((s) => s.status === 'ACCEPTED')
  const closed = items.filter((s) => s.status === 'CLOSED')
  const [exit, setExit] = useState(false)
  const [leaving, setLeaving] = useState<string>()
  const pendingRooms = events.filter((r) => !r.match)
  const live = events.filter((r) => r.match)
  const status = { lobby: '입장 대기', matching: '궁합 매칭', game: '투표 중', result: '결과 공개' }
  return (
    <main className="inner rooms">
      <div className="head-copy">
        <span className="overline">CHRISTMAS CHAT</span>
        <h1>나의 채팅방</h1>
        <Art name="yappu-letter" />
      </div>
      {listError && (
        <button className="notice" onClick={retry}>
          일부 방을 불러오지 못했어요. 다시 불러오기 <RefreshCw size={18} />
        </button>
      )}
      {live.map(
        ({ code, match }) =>
          match && (
            <section className="room-preview live-room" key={code}>
              <small>
                <i />
                현장 · {code}
              </small>
              <a className="participant" href={'/event/' + code + '#chat'}>
                <Zodiac animal={match.animal} size={72} />
                <span>
                  <strong>{match.nickname}</strong>
                  <span>행사가 끝나면 대화도 종료돼요.</span>
                </span>
                <ChevronRight size={19} />
              </a>
              <a className="primary" href={'/event/' + code + '#chat'}>
                <MessageCircle size={18} /> 대화 이어가기
              </a>
              <div className="room-options">
                <button onClick={() => location.assign('/event/' + code)}>
                  <Gamepad2 size={16} />
                  게임
                </button>
                <button onClick={() => location.assign('/event/' + code + '#course')}>
                  <MapPin size={15} />
                  코스
                </button>
                <button onClick={() => setLeaving(match.id)}>
                  <LogOut size={15} />
                  나가기
                </button>
              </div>
              {leaving === match.id && (
                <Confirm
                  room={{ other: match }}
                  leave
                  busy={busy}
                  close={() => setLeaving(undefined)}
                  confirm={() => {
                    setLeaving(undefined)
                    leaveEvent(code, match.id)
                  }}
                />
              )}
            </section>
          ),
      )}
      {open ? (
        <section className="room-preview">
          <small>
            <i /> {demo ? '체험' : '인연 피드'} · 대화 중
          </small>
          <button className="participant" onClick={() => go('/chat/' + open.id)}>
            <Zodiac animal={open.other.animal} size={72} />
            <span>
              <strong>{open.other.nickname}</strong>
              <span>{open.last_message || '첫인사를 건네 보자!'}</span>
            </span>
            <time>{time(open.last_at || open.created_at)}</time>
          </button>
          <button className="primary" onClick={() => go('/chat/' + open.id)}>
            <MessageCircle size={18} /> 대화 이어가기
          </button>
          <div className="room-options">
            <button onClick={() => go('/match/' + open.id)}>
              <MapPin size={15} />
              둘만의 코스
            </button>
            <button onClick={() => setExit(true)}>
              <LogOut size={15} />
              나가기
            </button>
          </div>
          {exit && (
            <Confirm
              room={open}
              leave
              busy={busy}
              close={() => setExit(false)}
              confirm={() => leave(open)}
            />
          )}
        </section>
      ) : (
        !live.length &&
        !pendingRooms.length &&
        !listError && (
          <div className="room-empty">
            <Art name="laptop" />
            <h2>{closed.length ? '대화가 끝났어' : '아직 열린 채팅방이 없어'}</h2>
            <p>
              {closed.length
                ? '이제 새로운 인연을 만날 수 있어.'
                : '한 사람과 매칭되면 둘만의 대화가 시작돼.'}
            </p>
            {demo && closed.length ? (
              <button className="primary" onClick={reset}>
                다시 체험하기
              </button>
            ) : (
              <button className="primary" onClick={() => go(eligible ? '/inbox' : '/')}>
                {eligible ? '받은 신호 보기' : '처음으로'}
              </button>
            )}
          </div>
        )
      )}
      {pendingRooms.map((room) => (
        <a key={room.code} className="join-bridge" href={'/event/' + room.code}>
          {recommendationsOnly ? <Sparkles size={23} /> : <Gamepad2 size={23} />}
          <span>
            <b>
              {recommendationsOnly ? '우리 모임 궁합' : '현장 게임'} · {room.code}
            </b>
            <small>
              {recommendationsOnly ? '궁합 추천 다시 보기' : status[room.phase] + ' · 방으로 돌아가기'}
            </small>
          </span>
          <ChevronRight size={18} />
        </a>
      ))}
      {!!closed.length && (
        <section className="past">
          <h3>종료한 대화</h3>
          {closed.map((s) => (
            <div key={s.id}>
              <Zodiac animal={s.other.animal} size={45} />
              {s.other.nickname}
              <small>매칭 종료</small>
            </div>
          ))}
        </section>
      )}
      {eligible && (
        <button className="text-button" onClick={() => go('/inbox')}>
          피드 신호함으로
        </button>
      )}
    </main>
  )
}

export function Chat({
  room,
  go,
  course,
  online,
  demo,
  revision,
  eventCode,
  eventPrompt,
  leave,
  busy,
  refresh,
}: {
  room: Signal
  go: Go
  course: Couple | null
  online: boolean
  demo: boolean
  revision: number
  eventCode?: string
  eventPrompt?: string
  leave: (s: Signal) => void
  busy: boolean
  refresh: () => void
}) {
  const [messages, setMessages] = useState<ChatMessage[] | null>(null)
  const [draft, setDraft] = useState('')
  const [exit, setExit] = useState(false)
  const [index, choose] = useState(0)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [retry, again] = useState(0)
  const [unseen, setUnseen] = useState(false)
  const request = useRef(0),
    scroll = useRef<HTMLDivElement>(null),
    stick = useRef(true)
  const field = useRef<HTMLInputElement>(null)
  const name = room.other.nickname,
    step = course?.steps[index]
  const url = eventCode ? 'event/' + eventCode + '?chat=' + room.id : 'signals/' + room.id + '/messages'
  useEffect(() => {
    const seq = ++request.current
    let cancelled = false
    api<{ messages: ChatMessage[] }>(url)
      .then((result) => {
        if (!cancelled && seq === request.current) {
          setMessages(result.messages)
          setError('')
        }
      })
      .catch((e) => {
        if (cancelled || seq !== request.current) return
        if (e instanceof RequestError && (e.status === 403 || e.status === 404)) {
          setMessages(null)
          refresh()
        }
        setError(issue(e))
      })
    return () => {
      cancelled = true
    }
  }, [url, revision, retry, refresh])
  const last = messages?.at(-1)?.id
  useEffect(() => {
    const el = scroll.current
    if (!el || !last) return
    if (stick.current) el.scrollTop = el.scrollHeight
    else setUnseen(true)
  }, [last])
  async function send() {
    const body = draft.trim()
    if (sending || !body || busy || !messages) return
    setSending(true)
    field.current?.focus()
    try {
      const result = eventCode
        ? await api<{ messages: ChatMessage[] }>('event/' + eventCode, {
            action: 'message',
            matchId: room.id,
            body,
          })
        : await api<{ messages: ChatMessage[] }>(url, { body })
      request.current++
      stick.current = true
      setUnseen(false)
      setMessages(result.messages)
      setDraft((v) => (v.trim() === body ? '' : v))
      setError('')
      refresh()
    } catch (e) {
      setError(issue(e))
      if (e instanceof RequestError && [403, 404].includes(e.status)) refresh()
    } finally {
      setSending(false)
    }
  }
  function propose() {
    if (!step) return
    const text = [
      '서로 닮은 물건을 하나씩 골라 볼까요?',
      '따뜻한 차를 마시면서 올해 제일 웃겼던 얘기 나눠요!',
      '트리 옆에서 같이 새해 소원 빌까요?',
    ][index]
    setDraft((v) =>
      (
        v +
        (v ? ' ' : '') +
        '[' +
        step.title +
        '] ' +
        (course?.fallback ? text : step.detail + ' 어때요?')
      ).slice(0, 500),
    )
    field.current?.focus()
  }
  return (
    <main className="chat">
      <div className="chat-head">
        <button aria-label="채팅방 목록" onClick={() => go('/rooms')}>
          <ChevronLeft />
        </button>
        <Zodiac animal={room.other.animal} size={43} />
        <div>
          <strong>{name}</strong>
          <small>
            {demo ? '체험 모드 · 자동 답장' : online ? '실시간 연결됨' : '연결 확인 중 · 자동 새로고침'}
          </small>
        </div>
        <button aria-label="대화 나가기" onClick={() => setExit(true)}>
          <LogOut size={20} />
          나가기
        </button>
      </div>
      {eventPrompt && (
        <button className="ev-back-game" onClick={() => go('/event')}>
          {eventPrompt}
          <ChevronRight size={17} />
        </button>
      )}
      {course && step ? (
        <section className="prompt-card">
          <div className="prompt-title">
            <Sparkles size={15} /> 산타의 추천 코스{' '}
            <span>
              {index + 1} / {course.steps.length}
            </span>
            <button onClick={() => go('/match/' + room.id)}>
              전체 보기 <ChevronRight size={14} />
            </button>
          </div>
          <div className="course-picker">
            <button
              aria-label="이전 코스"
              onClick={() => choose((i) => (i + course.steps.length - 1) % course.steps.length)}
            >
              <ChevronLeft size={18} />
            </button>
            <div>
              <h3>{step.title}</h3>
              <p>{step.detail}</p>
            </div>
            <button aria-label="다음 코스" onClick={() => choose((i) => (i + 1) % course.steps.length)}>
              <ChevronRight size={18} />
            </button>
          </div>
          <button className="suggest" onClick={propose}>
            <MessageCircle size={14} />이 코스 제안하기
          </button>
        </section>
      ) : (
        <button className="course-retry" onClick={() => go('/match/' + room.id)}>
          둘만의 추천 코스 열기
        </button>
      )}
      <div
        className="thread"
        role="log"
        aria-label="둘만의 대화"
        ref={scroll}
        onScroll={(e) => {
          const el = e.currentTarget
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 55
          if (stick.current) setUnseen(false)
        }}
      >
        <div className="greeting">
          {demo
            ? '예시 대화예요. 실제 전송되지 않아요.'
            : '둘만의 대화가 열렸어. 연락처는 신중하게 공유해 줘.'}
        </div>
        {messages?.length === 0 && (
          <div className="first-hello">
            <Art name="yappu-letter" />
            <strong>우리, 무슨 얘기부터 할까?</strong>
            <p>위에 있는 코스를 골라 첫인사를 건네 봐.</p>
          </div>
        )}
        {messages === null && !error && <p className="fine">대화를 불러오는 중…</p>}
        {messages?.map((m, i) => {
          const prev = messages[i - 1]
          const day = new Date(m.created_at).toLocaleDateString('ko-KR', {
            month: 'long',
            day: 'numeric',
            weekday: 'short',
          })
          const first =
            !prev || new Date(prev.created_at).toDateString() !== new Date(m.created_at).toDateString()
          const avatar = !m.mine && (first || prev?.mine)
          return (
            <div key={m.id}>
              {first && <div className="day">{day}</div>}
              <div className={'line ' + (m.mine ? 'outbound' : 'inbound')}>
                {!m.mine && (
                  <div className="avatar">
                    {avatar && <Zodiac animal={room.other.animal} size={38} />}
                  </div>
                )}
                <div>
                  {avatar && <small>{name}</small>}
                  <p>{m.body}</p>
                </div>
                <time dateTime={m.created_at}>{time(m.created_at)}</time>
              </div>
            </div>
          )
        })}
      </div>
      {unseen && (
        <button
          className="newest"
          onClick={() => {
            if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight
          }}
        >
          새 메시지 보기 ↓
        </button>
      )}
      {error && (
        <div className="chat-error" role="alert">
          {error} <button onClick={() => again((v) => v + 1)}>다시 연결</button>
        </div>
      )}
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault()
          void send()
        }}
      >
        <input
          ref={field}
          value={draft}
          aria-label="메시지"
          placeholder="메시지 보내기"
          autoComplete="off"
          maxLength={500}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && e.nativeEvent.isComposing) e.preventDefault()
          }}
        />
        <button aria-label="메시지 전송" disabled={!draft.trim() || sending || busy || !messages}>
          <ArrowUp size={21} strokeWidth={2.6} />
        </button>
      </form>
      {exit && (
        <Confirm
          leave
          room={room}
          busy={busy || sending}
          close={() => setExit(false)}
          confirm={() => leave(room)}
        />
      )}
    </main>
  )
}
