'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import {
  ArrowRight,
  ArrowLeft,
  Check,
  Heart,
  ChevronRight,
  Sparkles,
  LockKeyhole,
  MessageCircle,
  UsersRound,
  Copy,
  QrCode,
  RotateCw,
  Gamepad2,
  Trophy,
  Projector,
  MapPin,
  X,
} from 'lucide-react'
import { api, RequestError, useMailboxSocket } from '@/lib/client'
import { dilemmas, type EventState } from '@/lib/event'
import { type Signal, titleOf, labels, elements } from '@/lib/domain'
import { Art, Stars, Lights } from './Winter'
import { Zodiac } from './Zodiac'
import { Chat } from './Chat'

type Action = (name: string, data?: Record<string, unknown>) => Promise<void>
type Controls = { state: EventState; busy: boolean; act: Action }
type Member = NonNullable<EventState['member']>
const issue = (e: unknown) =>
  e instanceof Error && /[가-힣]/.test(e.message)
    ? e.message
    : '연결이 잠깐 끊어졌어요. 다시 시도해 주세요.'
const stages = {
  lobby: '입장 중',
  matching: '궁합 매칭',
  game: '투표 중',
  result: '결과 공개',
  ended: '종료',
}
function Mark() {
  return (
    <a className="ev-mark" href="/event">
      Santa <b>YAPP</b>
    </a>
  )
}

export function EventStart() {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, fail] = useState('')
  const [last, remember] = useState('')
  const [ready, setReady] = useState(false)
  useEffect(() => {
    setReady(true)
    try {
      remember(localStorage.getItem('santa-last-host') || '')
    } catch {}
  }, [])
  async function create() {
    setBusy(true)
    fail('')
    try {
      const r = await api<{ code: string }>('event/create', {})
      try {
        localStorage.setItem('santa-last-host', r.code)
      } catch {}
      location.assign('/event/host/' + r.code)
    } catch (e) {
      fail(issue(e))
      setBusy(false)
    }
  }
  return (
    <main className="ev ev-mobile ev-start">
      <div className="ev-hero">
        <Stars />
        <Lights />
        <div className="ev-topscript">Santa YAPP</div>
        <h1>
          산타의 <em>궁합 게임</em>
        </h1>
        <p>여기 모인 우리, 얼마나 잘 맞을까?</p>
        <Art name="yappu-letter" priority />
      </div>
      <div className="ev-pad">
        <button className="primary" onClick={create} disabled={!ready || busy}>
          <Projector size={20} />
          {busy ? '방을 만드는 중…' : '주최자로 방 만들기'}
          <ArrowRight size={19} />
        </button>
        <p className="ev-note">큰 화면에서 방을 만들고 입장 QR을 보여 주세요.</p>
        {last && /^[A-Z0-9]{8}$/.test(last) && (
          <a href={'/event/host/' + last} className="ev-return">
            최근 주최한 방 열기 · {last}
            <ChevronRight size={15} />
          </a>
        )}
        <form
          className="ev-manual"
          onSubmit={(e) => {
            e.preventDefault()
            if (code.length === 8) location.assign('/event/' + code)
          }}
        >
          <label htmlFor="room-code">
            <QrCode size={18} />
            참가자로 입장
          </label>
          <div>
            <input
              id="room-code"
              autoComplete="off"
              value={code}
              onChange={(e) =>
                setCode(
                  e.target.value
                    .toUpperCase()
                    .replace(/[^A-Z0-9]/g, '')
                    .slice(0, 8),
                )
              }
              placeholder="방 코드 8자리"
              maxLength={8}
            />
            <button disabled={code.length !== 8}>입장</button>
          </div>
        </form>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <a className="text-button" href="/">
          산타의 신년운세로
        </a>
      </div>
    </main>
  )
}

function Invite({ code }: { code: string }) {
  const link = location.origin + '/event/' + code
  const [status, set] = useState('')
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      set('입장 링크를 복사했어요')
    } catch {
      set('아래 주소를 길게 눌러 복사해 주세요')
    }
    setTimeout(() => set(''), 3100)
  }
  return (
    <aside className="ev-invite">
      <div className="ev-qr-label">
        <QrCode size={22} />
        카메라로 입장하기
      </div>
      <QRCodeSVG
        value={link}
        title="참가자 입장 QR"
        fgColor="#092f29"
        bgColor="#ffffff"
        size={330}
        level="M"
        marginSize={4}
      />
      <small>ROOM CODE</small>
      <strong>{code}</strong>
      <button className="ev-copy" onClick={copy}>
        <Copy size={16} />
        {status || '입장 링크 복사'}
      </button>
      <a href={link} target="_blank" rel="noreferrer">
        {link}
      </a>
    </aside>
  )
}

function Round({ state: s, act, busy }: Controls) {
  const m = s.member,
    show = s.phase === 'result'
  const [question, a, b, why] = dilemmas[s.round - 1]
  const chosen = m?.vote !== undefined,
    peer = m?.partnerVote
  return (
    <section className="ev-round">
      <div className="ev-roundnum">
        <span>
          ROUND {s.round} / {dilemmas.length}
        </span>
        {show ? '우리의 선택' : '밸런스 게임'}
      </div>
      <h2>{question}</h2>
      <div className="ev-choices">
        {[a, b].map((v, i) => {
          const selected = m?.vote === i,
            n = s.totals?.[i] || 0,
            pct = s.votes ? Math.round((n * 100) / s.votes) : 0
          return (
            <button
              key={i}
              aria-pressed={selected}
              className={'ev-choice choice-' + i + (selected ? ' mine' : '')}
              disabled={!m || busy || chosen || show}
              onClick={() => act('vote', { round: s.round, choice: i })}
            >
              <span>
                <b>{i === 0 ? 'A' : 'B'}</b>
                {selected && (
                  <small>
                    <Check size={14} />내 선택
                  </small>
                )}
                {show && peer === i && (
                  <small>
                    <Heart size={12} fill="currentColor" />
                    짝의 선택
                  </small>
                )}
              </span>
              <strong>{v}</strong>
              {show && (
                <div className="ev-results">
                  <span>
                    {pct}% <small>{n}표</small>
                  </span>
                  <i>
                    <em style={{ width: pct + '%' }} />
                  </i>
                </div>
              )}
            </button>
          )
        })}
      </div>
      <div className="ev-votes" aria-live="polite">
        {show
          ? '총 ' + s.votes + '명 참여'
          : m
            ? chosen
              ? '투표 완료 · 결과를 기다려 주세요'
              : '둘 중 하나를 골라 주세요'
            : '참가자 휴대폰에서 답을 골라 주세요'}
      </div>
      {!show && (
        <div className="ev-meter">
          <span style={{ width: (100 * s.votes) / Math.max(s.count, 1) + '%' }} />
          <b>
            {s.votes} / {s.count}
          </b>
        </div>
      )}
      {show && (
        <div className="ev-conversation">
          <b>
            <MessageCircle size={18} />
            {m?.match && chosen && peer !== undefined
              ? m.vote === peer
                ? '둘의 선택이 같아요!'
                : '서로 다른 답을 골랐어요!'
              : '옆 사람과 이야기해 봐요'}
          </b>
          <p>{why}</p>
        </div>
      )}
    </section>
  )
}

function Board(props: Controls) {
  const { state: s, act, busy } = props
  const [ending, setEnd] = useState(false)
  const lobby = s.phase === 'lobby',
    matching = s.phase === 'matching',
    game = s.phase === 'game'
  const last = s.phase === 'result' && s.round === dilemmas.length
  const need =
    lobby && s.count < 2
      ? '두 명이 입장하면 시작할 수 있어요'
      : matching && !s.pairs
        ? '첫 번째 짝이 탄생하면 게임을 시작할 수 있어요'
        : game && !s.votes
          ? '첫 번째 투표를 기다리고 있어요'
          : ''
  return (
    <div className="ev-board">
      <Invite code={s.code} />
      <section className="ev-stage">
        <div className="ev-score">
          <span>
            <UsersRound />
            참여 <b>{s.count}</b> 명
          </span>
          <span>
            <Heart />
            매칭 <b>{s.pairs}</b> 쌍
          </span>
        </div>
        {lobby || matching ? (
          <div className="ev-wait">
            <div className="ev-kicker">{lobby ? 'WELCOME TO SANTA YAPP' : 'FIND YOUR MATCH'}</div>
            <h1>{lobby ? '우리, 얼마나 잘 맞을까?' : '마음이 가는 한 사람에게'}</h1>
            <p>
              {lobby
                ? 'QR을 찍고 내 휴대폰에서 입장해 주세요.'
                : '휴대폰에서 궁합을 보고 신호를 보내세요. 상대가 수락하면 짝이 돼요.'}
            </p>
            <Art name={lobby ? 'yappu-letter' : 'sled'} priority />
          </div>
        ) : (
          <Round {...props} />
        )}
        <div className="ev-main-action">
          {need && <p>{need}</p>}
          <button
            className="primary"
            disabled={busy || !!need}
            onClick={() =>
              last
                ? setEnd(true)
                : act(lobby ? 'matching' : matching ? 'game' : game ? 'reveal' : 'next', {
                    round: s.round,
                  })
            }
          >
            {lobby ? <Sparkles /> : matching ? <Gamepad2 /> : game ? <Trophy /> : null}
            {lobby
              ? '궁합 매칭 시작'
              : matching
                ? '밸런스 게임 시작'
                : game
                  ? '결과 공개하기'
                  : last
                    ? '이벤트 마치기'
                    : '다음 질문'}
            <ArrowRight size={20} />
          </button>
          {!last && (
            <button className="ev-close" disabled={busy} onClick={() => setEnd(true)}>
              방 종료
            </button>
          )}
        </div>
      </section>
      {ending && (
        <div className="ev-curtain">
          <div role="alertdialog" aria-modal="true" aria-label="이벤트 종료 확인">
            <h2>방을 종료할까요?</h2>
            <p>참가자 전원의 매칭, 대화, 게임이 끝나요. 종료한 방은 다시 열 수 없어요.</p>
            <button className="primary" disabled={busy} onClick={() => act('end')}>
              모두 종료하기
            </button>
            <button className="text-button" disabled={busy} onClick={() => setEnd(false)}>
              취소
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function Join({ act, busy }: Controls) {
  const [nickname, name] = useState(''),
    [digits, dob] = useState(''),
    [confirmed, check] = useState(false)
  const birthDate = digits.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3')
  return (
    <div className="ev-pad">
      <div className="ev-greet">
        <div className="ev-kicker">WELCOME!</div>
        <h1>
          우리, 오늘
          <br />
          얼마나 잘 맞을까?
        </h1>
        <Art name="yappu-santa" priority />
      </div>
      <form
        className="ev-join form-card"
        onSubmit={(e) => {
          e.preventDefault()
          void act('join', { nickname: nickname.trim(), birthDate, confirmed })
        }}
      >
        <label>
          닉네임 <small>{nickname.length} / 10</small>
          <input
            required
            autoComplete="off"
            value={nickname}
            maxLength={10}
            placeholder="이 방에서 부를 이름"
            onChange={(e) => name(e.target.value)}
          />
        </label>
        <label>
          생년월일 <small>양력</small>
          <input
            required
            autoComplete="off"
            inputMode="numeric"
            placeholder="예) 2000. 12. 25"
            value={digits.replace(/^(\d{4})(\d{1,2})?(\d{1,2})?$/, (_, y, m, d) =>
              [y, m, d].filter(Boolean).join('. '),
            )}
            onChange={(e) => dob(e.target.value.replace(/\D/g, '').slice(0, 8))}
          />
        </label>
        <label className="consent">
          <input
            required
            type="checkbox"
            checked={confirmed}
            onChange={(e) => check(e.target.checked)}
          />
          <span>
            만 14세 이상이에요<small>필수</small>
          </span>
        </label>
        <p className="ev-privacy">
          <LockKeyhole size={15} />
          생년월일은 궁합 계산에만 쓰고 저장하지 않아요. 같은 방 사람들에게 닉네임과 띠, 궁합이 보여요.
        </p>
        <button
          className="primary"
          disabled={busy || !nickname.trim() || digits.length !== 8 || !confirmed}
        >
          이 방에 입장하기 <ArrowRight size={18} />
        </button>
      </form>
    </div>
  )
}

function Candidates({ m, act, busy }: { m: Member; act: Action; busy: boolean }) {
  const people = [...m.people].sort(
    (a, b) => Number(m.incoming.includes(b.id)) - Number(m.incoming.includes(a.id)) || b.score - a.score,
  )
  return (
    <section className="ev-candidates">
      <h2>{m.incoming.length ? '내게 온 신호 ' + m.incoming.length + '개' : '나와 잘 맞는 사람'}</h2>
      <p>궁합이 높은 순서예요. 한 사람을 수락하면 다른 신호는 정리돼요.</p>
      {!people.length && (
        <div className="ev-empty">
          <Art name="laptop" />
          새로운 인연을 기다리고 있어요.
        </div>
      )}
      {people.map((p, i) => {
        const incoming = m.incoming.includes(p.id),
          sent = m.sent.includes(p.id)
        return (
          <div key={p.id} className={'ev-person tone' + p.element + (incoming ? ' invited' : '')}>
            <div className="ev-identity">
              <Zodiac animal={p.animal} size={70} />
              <div>
                <small>{incoming ? '나에게 보낸 신호' : i === 0 ? '산타의 추천' : titleOf(p)}</small>
                <h3>{p.nickname}</h3>
                <p>{labels[p.relation]}</p>
              </div>
              <strong>
                <Heart size={16} fill="currentColor" />
                {p.score}점
              </strong>
            </div>
            <div className="ev-options">
              {incoming && (
                <button disabled={busy} onClick={() => act('decline', { target: p.id })}>
                  거절
                </button>
              )}
              <button
                className={sent ? '' : 'send'}
                disabled={busy}
                onClick={() => act(incoming ? 'accept' : sent ? 'cancel' : 'invite', { target: p.id })}
              >
                {incoming ? '수락하고 짝 되기' : sent ? '답장 대기 중 · 신호 취소' : '신호 보내기'}
                {!sent && <ChevronRight size={17} />}
              </button>
            </div>
          </div>
        )
      })}
    </section>
  )
}

function Together({ m, open }: { m: Member; open: (v: 'chat' | 'course') => void }) {
  const other = m.match!.other
  return (
    <section className="ev-together">
      <div className="ev-kicker">IT’S A MATCH!</div>
      <h2>오늘의 짝을 찾았어요</h2>
      <div className="duo">
        <div>
          <Zodiac animal={m.me.animal} size={96} />
          <b>{m.me.nickname}</b>
        </div>
        <div className="love">
          <Heart fill="currentColor" />
          <strong>{other.score}점</strong>
        </div>
        <div>
          <Zodiac animal={other.animal} size={96} />
          <b>{other.nickname}</b>
        </div>
      </div>
      <p>{m.match!.course.theme}</p>
      <button className="primary" onClick={() => open('chat')}>
        <MessageCircle size={19} />
        둘만의 대화 열기
      </button>
      <button className="text-button" onClick={() => open('course')}>
        <MapPin size={16} />
        추천 코스 보기
      </button>
    </section>
  )
}

function Player(props: Controls & { online: boolean; refresh: () => void }) {
  const { state: s, act, busy, refresh, online } = props
  const m = s.member!,
    match = m.match
  const [screen, open] = useState<'game' | 'chat' | 'course'>('game')
  const [chatTick, advance] = useState(0)
  const updateChat = useCallback(() => advance((n) => n + 1), [])
  const chatOnline = useMailboxSocket(
    screen === 'chat' && match && s.realtime
      ? { ...s.realtime, topic: 'event-chat:' + match.id }
      : undefined,
    updateChat,
  )
  useEffect(() => {
    if (!match) open('game')
  }, [match?.id])
  useEffect(() => {
    if (screen !== 'chat') return
    const timer = setInterval(
      () => {
        if (!document.hidden) updateChat()
      },
      chatOnline ? 12000 : 3500,
    )
    return () => clearInterval(timer)
  }, [screen, chatOnline, updateChat])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [screen, s.phase, s.round, match?.id])
  const game = s.phase === 'game' || s.phase === 'result'
  if (screen === 'chat' && match) {
    const room: Signal = {
      id: match.id,
      other: match.other,
      status: 'ACCEPTED',
      incoming: false,
      created_at: '',
    }
    const prompt =
      s.phase === 'result'
        ? '밸런스 게임 결과 보기'
        : s.phase === 'game'
          ? m.vote === undefined
            ? '새 질문이 도착했어요 · 투표하기'
            : '투표 현황 보기'
          : '현장 이벤트로 돌아가기'
    return (
      <Chat
        key={match.id}
        room={room}
        demo={false}
        eventCode={s.code}
        eventPrompt={prompt}
        course={match.course}
        busy={busy}
        online={chatOnline}
        refresh={refresh}
        revision={chatTick}
        go={(target) => open(target.startsWith('/match/') ? 'course' : 'game')}
        leave={() => act('leave', { matchId: match.id })}
      />
    )
  }
  if (screen === 'course' && match)
    return (
      <div className="ev-pad">
        <button className="ev-back" onClick={() => open('game')}>
          <ArrowLeft size={18} />
          현장 이벤트로
        </button>
        <div className="ev-kicker">OUR FIRST CHRISTMAS</div>
        <h2>{match.course.headline}</h2>
        <div className="ev-route">
          {match.course.steps.map((step, i) => (
            <section key={step.title}>
              <small>0{i + 1}</small>
              <h3>{step.title}</h3>
              <p>{step.detail}</p>
              <aside>{step.tip}</aside>
            </section>
          ))}
        </div>
        <button className="primary" onClick={() => open('chat')}>
          대화로 돌아가기 <ChevronRight />
        </button>
      </div>
    )
  return (
    <>
      <div className="ev-top">
        <Mark />
        <span>
          {s.code} · {stages[s.phase]}
        </span>
      </div>
      <div className="ev-pad ev-play">
        <div className="ev-me">
          <Zodiac animal={m.me.animal} size={51} />
          <span>
            <strong>{m.me.nickname}</strong>
            <small>
              {titleOf(m.me)} · {elements[m.me.element]}
            </small>
          </span>
          <span className="ev-live">
            <i className={online ? 'online' : ''} />
            {s.count}명 참여
          </span>
        </div>
        {s.phase === 'lobby' ? (
          <div className="ev-lobby">
            <Art name="yappu-rudolph" priority />
            <div className="ev-kicker">WELCOME TO SANTA YAPP</div>
            <h1>입장했어요!</h1>
            <p>
              주최자가 매칭을 시작하면
              <br />이 방에서 잘 맞는 사람을 알려 드릴게요.
            </p>
            <div className="ev-status">
              <i />
              매칭 시작 기다리는 중
            </div>
          </div>
        ) : (
          <>
            {game && <Round {...props} />}
            {match ? <Together m={m} open={open} /> : <Candidates m={m} busy={busy} act={act} />}
          </>
        )}
      </div>
    </>
  )
}

export function EventRoom({ code, host }: { code: string; host: boolean }) {
  const path = 'event/' + code + (host ? '?host=1' : '')
  const [state, set] = useState<EventState | null>(null)
  const [error, fail] = useState(''),
    [stale, connection] = useState(false)
  const [busy, lock] = useState(false)
  const working = useRef(false),
    reading = useRef(false),
    again = useRef(false),
    seq = useRef(0)
  const refresh = useCallback(async () => {
    if (working.current || reading.current) {
      again.current = true
      return
    }
    reading.current = true
    const request = ++seq.current
    try {
      const result = await api<EventState>(path)
      if (request === seq.current) {
        set(result)
        connection(false)
      }
    } catch (e) {
      if (request === seq.current) {
        connection(true)
        if (e instanceof RequestError && [401, 403, 404].includes(e.status)) {
          set(null)
          fail(issue(e))
        }
      }
    } finally {
      reading.current = false
      if (again.current) {
        again.current = false
        void refresh()
      }
    }
  }, [path])
  const ended = state?.phase === 'ended'
  const online = useMailboxSocket(ended ? undefined : state?.realtime, refresh)
  useEffect(() => {
    if (ended) return
    const update = () => {
      if (!document.hidden) void refresh()
    }
    update()
    const interval = setInterval(update, online ? 8500 : 3500)
    document.addEventListener('visibilitychange', update)
    window.addEventListener('online', update)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', update)
      window.removeEventListener('online', update)
    }
  }, [refresh, ended, online])
  const act: Action = async (action, data = {}) => {
    if (working.current) return
    working.current = true
    seq.current++
    lock(true)
    fail('')
    try {
      const result = await api<EventState>(path, { ...data, action })
      set(result)
      connection(false)
    } catch (e) {
      fail(issue(e))
      again.current = true
    } finally {
      working.current = false
      lock(false)
      if (again.current) {
        again.current = false
        void refresh()
      }
    }
  }
  const controls = state ? { state, busy, act } : null
  if (!state || !controls)
    return (
      <main className="ev ev-mobile ev-loading">
        <Art name="laptop" />
        <h2>{error || (stale ? '연결을 기다리는 중이에요' : '이벤트 방을 여는 중이에요')}</h2>
        {(error || stale) && (
          <>
            <button
              className="secondary"
              onClick={() => {
                fail('')
                void refresh()
              }}
            >
              <RotateCw size={16} />
              다시 연결
            </button>
            <a href="/event" className="text-button">
              시작 화면으로
            </a>
          </>
        )}
      </main>
    )
  if (ended)
    return (
      <main className="ev ev-mobile ev-loading">
        <Art name="jump" />
        <h1>메리 크리스마스!</h1>
        <p>
          {state.count}명이 함께한 게임이 끝났어요.
          <br />이 방의 대화도 모두 닫혔어요.
        </p>
        <a className="primary" href={host ? '/event' : '/'}>
          {host ? '이벤트 시작 화면' : '내 신년운세 보기'}
        </a>
      </main>
    )
  return (
    <main className={'ev ' + (host ? 'ev-host' : 'ev-mobile')}>
      {host && state.host ? (
        <>
          <div className="ev-top">
            <Mark />
            <span>
              <i className={online ? 'online' : ''} />
              {stages[state.phase]} · 주최자 화면
            </span>
          </div>
          <Board {...controls} />
        </>
      ) : !state.member ? (
        <>
          <div className="ev-top">
            <Mark />
            <span>ROOM · {code}</span>
          </div>
          <Join {...controls} />
        </>
      ) : (
        <Player {...controls} online={online} refresh={refresh} />
      )}
      {(error || stale) && (
        <button
          className="ev-error"
          role="alert"
          onClick={() => {
            fail('')
            void refresh()
          }}
        >
          {error || '연결을 다시 확인하고 있어요.'}
          <X size={15} />
        </button>
      )}
    </main>
  )
}
