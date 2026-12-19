'use client'
import Image from 'next/image'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Ban,
  ChevronRight,
  Heart,
  LogOut,
  Mail,
  MessageCircle,
  Search,
  Send,
  Settings2,
  Sparkles,
  Ticket,
  UsersRound,
} from 'lucide-react'
import { api, RequestError } from '@/lib/client'
import { animals, type ChatMessage, type Mine } from '@/lib/domain'
import {
  connection,
  type EventChat,
  type EventPeer,
  type EventState,
  type NetworkSignal,
} from '@/lib/event'
import { Result } from './Result'
import { Zodiac } from './Zodiac'
import { Art, Stars } from './Winter'

type Member = NonNullable<EventState['member']>
type Action = (
  name: string,
  data?: Record<string, unknown>,
  field?: undefined,
  done?: () => void,
) => Promise<void>
type Props = {
  code: string
  member: Member
  act: Action
  busy: boolean
  profile: Mine | null
  online: boolean
  refresh: () => void
  sync: () => void
}
type Confirm = 'block' | 'pass' | 'close' | 'decline'
const statusText = (s: NetworkSignal) => {
  switch (s.status) {
    case 'open':
      return '대화 중'
    case 'pending':
      return s.incoming ? '새 신호' : '답변 대기 중'
    case 'accepted':
      return s.incoming ? '대화에 동의했어요' : '대화 동의 완료'
    case 'declined':
      return '거절한 신호'
    case 'closed':
      return '종료한 대화'
  }
}
const topics = [
  '요즘 새로 시작해 보고 싶은 일이 있어요?',
  '이번 겨울에 가장 기억에 남는 칭찬은 뭐예요?',
  '한숨 돌리고 싶을 때 어디에 가세요?',
  '최근에 발견한 나만의 작은 즐거움이 있어요?',
  '올해 생각이 달라진 일이 하나 있다면요?',
]
function opener(me: Member['me'], peer: EventPeer) {
  return (
    '“저희 궁합이 ' +
    peer.score +
    '점이래요! ' +
    topics[(me.animal + peer.animal + peer.element + me.element) % topics.length] +
    '”'
  )
}

function ConfirmAction({
  title,
  children,
  label,
  busy,
  close,
  submit,
}: {
  title: string
  children: ReactNode
  label: string
  busy: boolean
  close: () => void
  submit: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const modal = ref.current!
    modal.showModal()
    return () => modal.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className="decision net-confirm"
      aria-labelledby="net-question"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <h2 id="net-question">{title}</h2>
      <p>{children}</p>
      <button className="primary" disabled={busy} onClick={submit}>
        {label}
      </button>
      <button className="text-button" disabled={busy} onClick={close}>
        취소
      </button>
    </dialog>
  )
}

export function NetworkRoom({ code, member, act, busy, profile, online, refresh, sync }: Props) {
  const { me, people, network } = member
  const [page, setPage] = useState('home')
  const [query, search] = useState('')
  const [sent, setSent] = useState(false)
  const [ask, confirm] = useState<Confirm>()
  const [message, notify] = useState('')
  const [saved, setSaved] = useState(profile)
  const lastPage = useRef('home')
  const scroll = useRef(0)
  useEffect(() => {
    if (profile?.ai_result) return
    let current = true
    api<Mine | null>('me')
      .then((p) => {
        if (
          current &&
          p?.ai_result &&
          p.tarot === me.tarot &&
          p.animal === me.animal &&
          p.element === me.element &&
          p.yin === me.yin
        )
          setSaved(p)
      })
      .catch(() => {})
    return () => {
      current = false
    }
  }, [profile, me.animal, me.tarot, me.element, me.yin])
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => notify(''), 2600)
    return () => clearTimeout(timer)
  }, [message])
  useEffect(() => {
    const changed = () => {
      confirm(undefined)
      setPage(location.hash.slice(1) || 'home')
    }
    changed()
    window.scrollTo({ top: 0, behavior: 'instant' })
    window.addEventListener('hashchange', changed)
    return () => window.removeEventListener('hashchange', changed)
  }, [])
  const [section, who] = page.split('/')
  const peer = people.find((person) => person.id === who)
  const signals = network?.signals ?? []
  const current = signals.find((signal) => signal.peer === who)
  const opened = signals.filter((s) => s.status === 'open')
  const pending = signals.filter((s) =>
    s.incoming ? s.status === 'pending' : s.status === 'accepted',
  ).length
  const inThread = section === 'talk' && peer && current?.status === 'open'
  const currentCard = saved?.ai_result ? { ...saved, nickname: me.nickname } : (me as Mine)
  const nav = (to: string, replace = false) => {
    if (to === page) return
    confirm(undefined)
    if (replace) history.replaceState(null, '', '#' + to)
    else history.pushState(null, '', '#' + to)
    setPage(to)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  function see(person: EventPeer) {
    lastPage.current = page
    scroll.current = window.scrollY
    nav('detail/' + person.id)
  }
  const back = () => {
    const prev = section === 'talk' ? 'chats' : section === 'detail' ? lastPage.current : 'home'
    nav(prev, true)
    if (section === 'detail')
      requestAnimationFrame(() => window.scrollTo({ top: scroll.current, behavior: 'instant' }))
  }
  const run = (name: string, data: Record<string, unknown>, then?: () => void) => {
    confirm(undefined)
    void act(name, data, undefined, then)
  }
  const rows = (items: EventPeer[]) =>
    items.map((person) => {
      const sig = signals.find((s) => s.peer === person.id)
      return (
        <button className="net-row" key={person.id} onClick={() => see(person)}>
          {section === 'all' ? (
            <Image
              className="zodiac"
              src={`/art/yappu-zodiac/${String(person.animal + 1).padStart(2, '0')}.webp`}
              alt={animals[person.animal] + '띠'}
              width={55}
              height={55}
              unoptimized
            />
          ) : (
            <Zodiac animal={person.animal} size={55} />
          )}
          <span>
            <strong>{person.nickname}</strong>
            <small>{connection(me, person)[0]}</small>
            {section === 'all' && sig && <em>{statusText(sig)}</em>}
          </span>
          <b>
            {person.score}
            <small>점</small>
          </b>
          <ChevronRight size={16} />
        </button>
      )
    })
  const empty = (
    <div className="net-empty">
      <Art name="yappu-rudolph" />
      <h3>{member.people.length ? '해당 명찰을 찾지 못했어요' : '아직 추천할 사람이 없어요'}</h3>
      <p>
        {people.length
          ? '닉네임의 일부만 입력해 보세요.'
          : '같은 모임에 다른 사람이 참여하면 자동으로 보여요.'}
      </p>
    </div>
  )
  const summary = (
    <section id="join-with-card" className="net-top">
      <div className="net-heading">
        <h2>
          <Sparkles size={18} />
          나와 잘 맞는 사람
        </h2>
        <button
          className="net-all"
          onClick={() => nav('all')}
          aria-label={`전체 궁합 보기 · ${people.length}명`}
        >
          전체 {people.length}명 <ArrowRight size={15} />
        </button>
      </div>
      {people.length ? rows(people.slice(0, 3)) : empty}
    </section>
  )
  function controls(p: EventPeer, s?: NetworkSignal) {
    if (!s)
      return (
        <button
          className="primary net-wave"
          disabled={busy}
          onClick={() =>
            run('wave', { target: p.id }, () => notify(p.nickname + ' 님에게 무료 신호를 보냈어요.'))
          }
        >
          <Heart size={19} />
          무료 신호 보내기
        </button>
      )
    if (s.status === 'pending' && s.incoming)
      return (
        <div className="net-answer">
          <button
            className="primary"
            disabled={busy}
            onClick={() => run('answer', { signalId: s.id, accept: true })}
          >
            대화에 동의하기
          </button>
          <button className="text-button" disabled={busy} onClick={() => confirm('decline')}>
            거절하기
          </button>
        </div>
      )
    if (s.status === 'accepted' && !s.incoming)
      return (
        <button className="primary net-pass" disabled={busy} onClick={() => confirm('pass')}>
          <Ticket size={19} />
          이용권 결제 시연
        </button>
      )
    if (s.status === 'open')
      return (
        <button className="primary" onClick={() => nav('talk/' + p.id)}>
          <MessageCircle size={19} />
          대화 열기
        </button>
      )
    return (
      <p className="net-pending" role="status">
        {s.status === 'pending'
          ? '신호를 보냈어요. 상대의 답을 기다리고 있어요.'
          : s.status === 'accepted'
            ? '대화에 동의했어요. 상대가 이용권 시연을 마치면 대화할 수 있어요.'
            : s.status === 'declined'
              ? '대화가 성사되지 않았어요.'
              : '두 분의 대화가 끝났어요.'}
      </p>
    )
  }
  function detail(p: EventPeer) {
    const [label, reason] = connection(me, p)
    return (
      <div className="net-detail">
        <div className="net-pair">
          <Stars />
          <div>
            <Zodiac animal={me.animal} size={100} />
            <strong>{me.nickname}</strong>
            <small>나 · {animals[me.animal]}띠</small>
          </div>
          <div className="net-medal">
            <Heart size={18} fill="currentColor" />
            <b>
              {p.score}
              <small>점</small>
            </b>
          </div>
          <div>
            <Zodiac animal={p.animal} size={100} />
            <strong>{p.nickname}</strong>
            <small>{animals[p.animal]}띠</small>
          </div>
        </div>
        <section className="net-letter">
          <div className="postline" />
          <h1>{label}</h1>
          <p>{reason}</p>
          <aside>
            <b>처음 인사할 때</b>
            <p>{opener(me, p)}</p>
          </aside>
        </section>
        {controls(p, current)}
        {(!current || current.status === 'pending' || current.status === 'accepted') && (
          <p className="fine">
            신호는 상대마다 한 번씩 무료로 보낼 수 있어요.
            <br />
            서로 동의하면 보낸 사람이 결제 시연을 진행해요.
            <br />
            실제 청구는 없어요.
          </p>
        )}
        <button className="text-button" disabled={busy} onClick={() => confirm('block')}>
          <Ban size={15} />
          {p.nickname} 님 차단
        </button>
      </div>
    )
  }
  function mailbox(chat: boolean) {
    const items = chat ? opened : signals.filter((signal) => signal.incoming !== sent)
    return (
      <div className="net-inbox">
        <h1>{chat ? '나의 대화' : '신호함'}</h1>
        {!chat && (
          <div className="tabs two">
            <button aria-pressed={!sent} onClick={() => setSent(false)}>
              받은 신호 {signals.filter((s) => s.incoming).length}
            </button>
            <button aria-pressed={sent} onClick={() => setSent(true)}>
              보낸 신호 {signals.filter((s) => !s.incoming).length}
            </button>
          </div>
        )}
        {!chat && network && !network.enabled && (
          <p className="net-pending">새 신호를 받지 않고 있어요. 설정에서 바꿀 수 있어요.</p>
        )}
        {chat && <p>이 모임에서 열린 대화예요. 모임이 끝나면 함께 닫혀요.</p>}
        <div className="net-postbox">
          {items.map((item) => {
            const person = people.find((p) => p.id === item.peer)
            return (
              person && (
                <button
                  className="net-row"
                  key={item.id}
                  onClick={() => (chat ? nav('talk/' + item.peer) : see(person))}
                >
                  <Zodiac animal={person.animal} size={54} />
                  <span>
                    <strong>{person.nickname}</strong>
                    <small>{chat ? item.last || '처음 인사를 건네 보세요.' : statusText(item)}</small>
                  </span>
                  {!chat &&
                    ((item.incoming && item.status === 'pending') ||
                      (!item.incoming && item.status === 'accepted')) && <em>확인하기</em>}
                  <ChevronRight size={17} />
                </button>
              )
            )
          })}
        </div>
        {!items.length && (
          <div className="net-empty">
            <Art name="yappu-letter" />
            <h3>
              {chat ? '아직 열린 대화가 없어요' : sent ? '보낸 신호가 없어요' : '받은 신호가 없어요'}
            </h3>
            <p>
              {chat
                ? '신호함에서 대화 동의와 이용권 시연을 확인해 주세요.'
                : '먼저 인사하고 싶은 사람에게 신호를 보내 보세요.'}
            </p>
            <button className="secondary" onClick={() => nav(chat ? 'mail' : 'all')}>
              {chat ? '신호함 보기' : '모임 궁합 보기'}
            </button>
          </div>
        )}
      </div>
    )
  }
  function screen() {
    if (section === 'home' && currentCard.ai_result)
      return (
        <Result
          me={currentCard}
          joined
          entry={summary}
          notify={notify}
          busy={busy}
          go={() => {}}
          share={async () => false}
        />
      )
    if (section === 'all') {
      const norm = (s: string) => s.normalize('NFC').replace(/\s+/g, '').toLowerCase()
      const found = people.filter((p) => norm(p.nickname).includes(norm(query)))
      return (
        <div className="net-list">
          <h1>우리 모임 궁합</h1>
          <p>명찰에서 본 닉네임을 찾아보세요.</p>
          <label className="net-search">
            <Search size={19} />
            <input
              type="search"
              autoComplete="off"
              value={query}
              aria-label="명찰 닉네임 검색"
              placeholder="명찰 닉네임 검색"
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <div className="net-heading">
            <strong>
              {query ? '검색 결과' : '나를 제외한 참가자'} {found.length}명
            </strong>
            <span>궁합 높은 순</span>
          </div>
          <div className="net-postbox">{found.length ? rows(found) : empty}</div>
          <details>
            <summary>궁합은 어떻게 정해지나요?</summary>
            <p>
              태어난 날의 오행과 음양을 비교하고 이 모임의 두 사람에게만 정해지는 행운 점수를 더했어요.
              같은 사람과 여러 명이 잘 맞을 수 있어요.
            </p>
          </details>
        </div>
      )
    }
    if (section === 'detail' && peer) return detail(peer)
    if (section === 'mail' || section === 'chats') return mailbox(section === 'chats')
    if (section === 'settings' && network)
      return (
        <div className="net-settings">
          <h1>이 모임의 설정</h1>
          <div className="net-setting">
            <div>
              <h3>무료 신호 받기</h3>
              <p>꺼도 기존 신호와 추천, 대화는 유지돼요.</p>
            </div>
            <button
              role="switch"
              aria-checked={network.enabled}
              aria-label="무료 신호 받기"
              disabled={busy}
              onClick={() => run('mute', { enabled: !network.enabled })}
            >
              <i />
            </button>
          </div>
          <h3>차단한 사람</h3>
          {network.blocked.map((b) => (
            <div key={b.id} className="net-setting">
              <strong>{b.nickname}</strong>
              <button disabled={busy} onClick={() => run('block', { target: b.id, blocked: false })}>
                차단 해제
              </button>
            </div>
          ))}
          {!network.blocked.length && <p>차단한 사람이 없어요.</p>}
          <p className="fine">차단을 해제해도 종료된 대화는 다시 열리지 않아요.</p>
        </div>
      )
    return (
      <div className="net-empty">
        <h3>더 이상 열 수 없는 화면이에요.</h3>
        <p>차단했거나 대화가 끝났을 수 있어요.</p>
        <button className="secondary" onClick={() => nav('home', true)}>
          내 운세로 돌아가기
        </button>
      </div>
    )
  }
  return (
    <div className={'app net' + (inThread ? ' in-thread' : '')}>
      {!inThread && (
        <>
          <div className="net-bar">
            {section === 'home' ? (
              <a className="ev-mark" href="/event">
                Santa <b>YAPP</b>
              </a>
            ) : (
              <button className="net-back" aria-label="뒤로" onClick={back}>
                <ArrowLeft size={20} />
              </button>
            )}
            <span>
              <i className={online ? 'online' : ''} />
              모임 · {code}
            </span>
            <button aria-label="모임 설정" onClick={() => nav('settings')}>
              <Settings2 size={20} />
            </button>
          </div>
          {screen()}
          <nav aria-label="모임 메뉴" className="net-nav">
            {(
              [
                ['home', '내 운세', Sparkles, 0],
                ['all', '모임 궁합', UsersRound, 0],
                ['mail', '신호함', Mail, pending],
                ['chats', '대화', MessageCircle, opened.length],
              ] as const
            ).map(([id, title, Icon, count]) => (
              <button
                key={id}
                onClick={() => {
                  nav(id)
                  window.scrollTo(0, 0)
                }}
                aria-current={section === id ? 'page' : undefined}
              >
                <Icon size={21} />
                {count > 0 && <i>{count}</i>}
                {title}
              </button>
            ))}
          </nav>
        </>
      )}
      {inThread && (
        <RoomChat
          key={current.id}
          code={code}
          signal={current}
          person={peer}
          back={back}
          sync={sync}
          refresh={refresh}
          online={online}
          leave={() => confirm('close')}
          block={() => confirm('block')}
          icebreaker={opener(me, peer)}
        />
      )}
      {ask && peer && (
        <ConfirmAction
          busy={busy}
          close={() => confirm(undefined)}
          title={
            ask === 'pass'
              ? '채팅 이용권 결제 시연'
              : ask === 'block'
                ? peer.nickname + ' 님을 차단할까요?'
                : ask === 'decline'
                  ? '신호를 거절할까요?'
                  : '이 대화를 끝낼까요?'
          }
          label={
            ask === 'pass'
              ? '모의 결제 완료하고 대화하기'
              : ask === 'block'
                ? '차단하기'
                : ask === 'decline'
                  ? '신호 거절하기'
                  : '대화 종료하기'
          }
          submit={() => {
            if (ask === 'block') run('block', { target: peer.id, blocked: true }, () => nav('all', true))
            else if (current && ask === 'pass')
              run('demoPass', { signalId: current.id, simulated: true }, () =>
                nav('talk/' + peer.id, true),
              )
            else if (current && ask === 'decline')
              run('answer', { signalId: current.id, accept: false }, () => nav('mail', true))
            else if (current && ask === 'close')
              run('closeThread', { signalId: current.id }, () => nav('chats', true))
          }}
        >
          {ask === 'pass' ? (
            <>
              <Ticket size={32} />
              <br />
              {peer.nickname} 님과의 1:1 대화를 여는 모의 결제입니다. 가격은 미정이며 카드 입력과 실제
              청구는 없습니다.
            </>
          ) : ask === 'block' ? (
            '서로의 추천과 신호가 보이지 않게 되고 진행 중인 두 분의 대화가 종료돼요.'
          ) : ask === 'decline' ? (
            '이 사람과는 이 모임에서 다시 신호를 주고받을 수 없어요. 다른 신호는 그대로 남아요.'
          ) : (
            '두 사람 모두 이 대화를 다시 열 수 없어요. 다른 대화는 그대로 남아요.'
          )}
        </ConfirmAction>
      )}
      {message && (
        <div role="status" className="net-toast">
          {message}
        </div>
      )}
    </div>
  )
}

function RoomChat({
  code,
  signal,
  person,
  online,
  back,
  leave,
  block,
  refresh,
  sync,
  icebreaker,
}: {
  code: string
  signal: NetworkSignal
  person: EventPeer
  online: boolean
  back: () => void
  leave: () => void
  block: () => void
  refresh: () => void
  sync: () => void
  icebreaker: string
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [error, fail] = useState('')
  const [retry, setRetry] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const pending = useRef<{ body: string; clientId: string } | null>(null)
  const writing = useRef(false)
  const stick = useRef(true)
  const base = 'event/' + code
  function merge(next: ChatMessage[]) {
    setMessages((old) => {
      const all = new Map([...old, ...next].map((m) => [m.id, m]))
      return Array.from(all.values())
        .sort((a, b) => Number(a.id) - Number(b.id))
        .slice(-100)
    })
  }
  useEffect(() => {
    let disposed = false
    api<EventChat>(base + '?thread=' + signal.id)
      .then((data) => {
        if (!disposed) merge(data.messages)
      })
      .catch((error) => {
        if (disposed) return
        if (error instanceof RequestError && [401, 403, 409].includes(error.status)) refresh()
        else fail('대화를 불러오지 못했어요. 다시 연결해 주세요.')
      })
    return () => {
      disposed = true
    }
  }, [base, signal.id, signal.at, retry, refresh])
  const last = messages.at(-1)
  useEffect(() => {
    if (list.current && (stick.current || last?.mine)) list.current.scrollTop = list.current.scrollHeight
  }, [last?.id, last?.mine])
  async function send() {
    const body = text.trim()
    if (!body || writing.current) return
    writing.current = true
    setSending(true)
    fail('')
    if (pending.current?.body !== body) pending.current = { body, clientId: crypto.randomUUID() }
    try {
      const data = await api<EventChat>(base, { action: 'say', signalId: signal.id, ...pending.current })
      pending.current = null
      merge(data.messages)
      setText((value) => (value.trim() === body ? '' : value))
      if (!online) sync()
    } catch (e) {
      if (e instanceof RequestError && [401, 403, 409].includes(e.status)) refresh()
      fail(e instanceof RequestError ? e.message : '보내지 못했어요. 전송 버튼으로 다시 시도해 주세요.')
    } finally {
      setSending(false)
      writing.current = false
      field.current?.focus()
    }
  }
  return (
    <div className="net-talk">
      <div className="net-chatbar">
        <button aria-label="대화 목록" onClick={back}>
          <ArrowLeft size={20} />
        </button>
        <Zodiac animal={person.animal} size={42} />
        <div>
          <strong>{person.nickname}</strong>
          <small>{online ? '실시간 연결됨' : '연결 확인 중'} · 모임 종료까지</small>
        </div>
        <button aria-label="상대 차단" onClick={block}>
          <Ban size={18} />
        </button>
        <button aria-label="대화 나가기" onClick={leave}>
          <LogOut size={19} />
        </button>
      </div>
      <div
        className="net-scroll"
        ref={list}
        onScroll={(e) => {
          const el = e.currentTarget
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 64
        }}
      >
        <aside>
          <Sparkles size={17} />
          이렇게 말을 건네 보세요<p>{icebreaker}</p>
        </aside>
        {messages.length === 100 && <small>최근 메시지 100개를 보여 드려요.</small>}
        <div role="log" aria-label="대화 내용">
          {messages.map((m) => (
            <div key={m.id} className={'net-bubble' + (m.mine ? ' mine' : '')}>
              {!m.mine && <Zodiac animal={person.animal} size={31} />}
              <p>{m.body}</p>
              <time dateTime={m.created_at}>
                {new Date(m.created_at).toLocaleTimeString('ko-KR', {
                  hour: 'numeric',
                  minute: '2-digit',
                })}
              </time>
            </div>
          ))}
        </div>
      </div>
      {error && (
        <button
          className="net-retry"
          role="alert"
          onClick={() => {
            fail('')
            setRetry((n) => n + 1)
          }}
        >
          {error}
        </button>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void send()
        }}
      >
        <textarea
          ref={field}
          aria-label="메시지"
          rows={1}
          maxLength={500}
          value={text}
          placeholder="메시지를 입력하세요"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
              e.preventDefault()
              void send()
            }
          }}
        />
        <button aria-label="전송" disabled={!text.trim() || sending}>
          <Send size={20} />
        </button>
      </form>
    </div>
  )
}
