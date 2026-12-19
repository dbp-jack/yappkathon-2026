import { useEffect, useState } from 'react'
import { Confirm } from './Chat'
import { ArrowRight, ChevronRight, Heart, Mail, MailOpen, MessageCircle, RefreshCw } from 'lucide-react'
import {
  cards,
  elements,
  labels,
  titleOf,
  type Entry,
  type Detail,
  type Mine,
  type Signal,
  type Couple,
} from '@/lib/domain'
import type { JoinedRoom } from '@/lib/event'
import { Zodiac } from './Zodiac'
import { Art } from './Winter'
import { Steps } from './Result'
import type { Go } from './Story'

export function Feed({
  eventMatch,
  me,
  go,
  people,
  active,
}: {
  me: Mine
  go: Go
  eventMatch?: JoinedRoom
  people: Entry[]
  active?: Signal
}) {
  const [filter, choose] = useState(0)
  const list = people.filter((p) => !filter || Object.keys(labels)[filter - 1] === p.relation)
  return (
    <main className="inner">
      <div className="head-copy">
        <span className="overline">CHRISTMAS CLUB</span>
        <h1>
          내게 어울리는
          <br />
          겨울 인연
        </h1>
        <Art name="yappu-rudolph" />
      </div>
      {eventMatch?.match && (
        <button className="notice" onClick={() => go('/rooms')}>
          <MessageCircle size={18} />
          현장에서 {eventMatch.match.nickname} 님과 대화 중<ChevronRight size={17} />
        </button>
      )}
      {active && (
        <button className="notice" onClick={() => go('/rooms')}>
          <MessageCircle size={18} /> {active.other.nickname} 님과 대화 중 · 채팅방 열기{' '}
          <ChevronRight size={17} />
        </button>
      )}
      {!me.is_shared && !eventMatch && (
        <button className="notice" onClick={() => go('/result')}>
          <Mail size={20} /> 신호를 보내려면 내 결과를 공유해 줘.
          <ChevronRight size={18} />
        </button>
      )}
      <div className="filters">
        {['전체', '채워 주는', '힘이 되는', '닮은꼴', '자극'].map((label, i) => (
          <button key={label} aria-pressed={filter === i} onClick={() => choose(i)}>
            {label}
          </button>
        ))}
      </div>
      <div className="legend">공개한 운세로 보는 궁합이에요. 한 번에 한 명과 매칭돼요.</div>
      <div className="people">
        {list.map((p) => (
          <button className={'friend tone' + p.element} key={p.id} onClick={() => go('/u/' + p.id)}>
            <div className="card-top">
              <b>
                <Heart size={13} fill="currentColor" /> {p.score}점
              </b>
              {p.is_seed && <small>예시</small>}
            </div>
            <Zodiac animal={p.animal} size={101} />
            <strong>{p.nickname}</strong>
            <span>{labels[p.relation]}</span>
            <p>{p.headline}</p>
          </button>
        ))}
      </div>
      {!list.length && (
        <div className="section">
          <h3>아직 도착한 편지가 없어</h3>
          <p>친구가 운세를 공유하면 여기에 나타나.</p>
        </div>
      )}
      <a className="text-button" href="/demo">
        예시 인물로 매칭과 채팅 체험하기
      </a>
    </main>
  )
}
export function Person({
  eventMatch,
  me,
  go,
  detail,
  signal,
  active,
  demo,
  send,
  busy,
}: {
  me: Mine
  go: Go
  eventMatch?: JoinedRoom
  detail: Detail
  active?: Signal
  demo?: boolean
  signal?: Signal
  send: () => void
  busy: boolean
}) {
  const { person: p, ai } = detail
  const s = signal || detail.signal
  return (
    <main className="inner person">
      <div className="duo">
        <div>
          <Zodiac animal={me.animal} />
          <b>{me.nickname}</b>
        </div>
        <div className="love">
          <Heart fill="currentColor" size={25} />
          <strong>{p.score}점</strong>
        </div>
        <div>
          <Zodiac animal={p.animal} />
          <b>{p.nickname}</b>
        </div>
      </div>
      <h1>{labels[p.relation]}</h1>
      <p className="fine">재미로 보는 궁합이에요</p>
      <div className="section">
        <small className="overline">
          {p.is_seed ? '예시 친구 · ' : ''}
          {titleOf(p)} · {elements[p.element]} · {cards[p.tarot]}
        </small>
        <h3>{p.headline}</h3>
        <hr />
        <b>{ai.headline}</b>
        <p>{ai.summary}</p>
        <b>잘 맞는 순간</b>
        {ai.strengths.map((line, i) => (
          <p key={i}>✦ {line}</p>
        ))}
        <b>기억해 줘</b>
        <p>{ai.caution}</p>
        <aside>
          첫인사는 이렇게
          <br />“{ai.icebreaker}”
        </aside>
        {ai.fallback && <small className="fallback">오행 기반 기본 해석</small>}
      </div>
      {s?.status === 'ACCEPTED' ? (
        <button className="primary" onClick={() => go('/chat/' + s.id)}>
          둘만의 대화 열기 <ArrowRight />
        </button>
      ) : active || eventMatch ? (
        <button className="primary" onClick={() => go('/rooms')}>
          이미 매칭한 사람이 있어 · 채팅방 열기
        </button>
      ) : s && s.status !== 'PENDING' ? (
        <button className="secondary" onClick={() => go('/inbox')}>
          종료된 신호야 · 신호함으로
        </button>
      ) : s ? (
        <button className="primary" onClick={() => go('/inbox')}>
          {s.incoming ? '받은 신호 확인하기' : '신호 보냄 · 신호함 열기'}
        </button>
      ) : !me.is_shared ? (
        <button className="primary" onClick={() => go('/result')}>
          내 결과를 먼저 공유하기
        </button>
      ) : (
        <button className="primary" disabled={busy || !p.allow_signal} onClick={send}>
          <Mail size={20} />
          {p.allow_signal ? '마음의 신호 보내기' : '지금은 신호를 받지 않아요'}
        </button>
      )}
      <p className="fine">{demo ? '체험용 인물이에요.' : '하루에 다섯 명에게 신호를 보낼 수 있어요.'}</p>
      <button className="text-button" onClick={() => go('/feed')}>
        {demo ? '받은 신호 보기' : '다른 인연 보기'}
      </button>
    </main>
  )
}
export function Inbox({
  eventMatch,
  go,
  items,
  respond,
  refresh,
  busy,
  demo,
}: {
  go: Go
  eventMatch?: JoinedRoom
  items: Signal[]
  respond: (s: Signal, ok: boolean) => void
  refresh: () => void
  busy: boolean
  demo: boolean
}) {
  const [tab, choose] = useState(() =>
    items.some((s) => s.status === 'PENDING' && !s.incoming) &&
    !items.some((s) => s.status === 'PENDING' && s.incoming)
      ? 1
      : 0,
  )
  const [pick, setPick] = useState<string>()
  const active = items.find((s) => s.status === 'ACCEPTED')
  const pending = items.filter((s) => s.status === 'PENDING' && s.incoming)
  const chosen = pending.find((s) => s.id === pick)
  const list = items.filter((s) =>
    tab === 0
      ? s.status === 'PENDING' && s.incoming
      : tab === 1
        ? !s.incoming && s.status === 'PENDING'
        : s.status === 'DECLINED' || s.status === 'CLOSED',
  )
  return (
    <main className="inner inbox">
      <div className="head-copy">
        <span className="overline">SANTA POST</span>
        <h1>나의 신호함</h1>
        <Art name="orange" />
      </div>
      <button
        className={'room-link' + (active || eventMatch ? ' live' : '')}
        onClick={() => go('/rooms')}
      >
        <MessageCircle size={20} />
        <span>
          {eventMatch?.match
            ? '현장 대화 중'
            : active
              ? active.other.nickname + ' 님과 대화 중'
              : '나의 채팅방'}
        </span>
        채팅 관리 <ChevronRight size={16} />
      </button>
      <div className="tabs">
        {['받은 신호', '보낸 신호', '종료'].map((t, i) => (
          <button key={t} aria-pressed={tab === i} onClick={() => choose(i)}>
            {t}
            {!i && pending.length > 0 ? ' ' + pending.length : ''}
          </button>
        ))}
      </div>
      <div className="inbox-caption">
        <span>
          {tab === 0
            ? '한 명을 선택하면 나머지 신호는 거절돼.'
            : tab === 1
              ? '상대의 답장을 기다리는 중이야.'
              : '더 이상 이어지지 않는 신호야.'}
        </span>
        <button className="refresh" aria-label="새로고침" onClick={refresh}>
          <RefreshCw size={15} />
        </button>
      </div>
      {!list.length && (
        <div className="empty">
          <Art name="laptop" />
          <h2>
            {active || eventMatch
              ? '지금은 한 사람에게 집중할 때'
              : tab === 0
                ? '아직 받은 신호가 없어'
                : tab === 1
                  ? '기다리는 답장이 없어'
                  : '종료된 신호가 없어'}
          </h2>
          {eventMatch ? (
            <button className="secondary" onClick={() => go('/rooms')}>
              현장 채팅방 보기
            </button>
          ) : active ? (
            <button className="secondary" onClick={() => go('/chat/' + active.id)}>
              대화 이어가기
            </button>
          ) : demo ? (
            <button className="secondary" onClick={() => choose(0)}>
              받은 신호 보기
            </button>
          ) : (
            <button className="secondary" onClick={() => go('/feed')}>
              인연 둘러보기
            </button>
          )}
        </div>
      )}
      {list.map((s) => (
        <section className="section message" key={s.id}>
          <button disabled={s.status !== 'PENDING'} onClick={() => go('/u/' + s.other.id)}>
            <Zodiac size={64} animal={s.other.animal} />
            <div>
              <strong>{s.other.nickname}</strong>
              <p>
                {labels[s.other.relation]} · {s.other.score}점
              </p>
            </div>
            {s.status === 'PENDING' && <ChevronRight size={19} />}
          </button>
          {s.status !== 'PENDING' ? (
            <aside>{s.status === 'CLOSED' ? '매칭 종료' : '거절된 신호'}</aside>
          ) : s.incoming ? (
            <div className="actions">
              <button disabled={busy} className="secondary" onClick={() => respond(s, false)}>
                거절
              </button>
              <button
                disabled={busy || !!active || !!eventMatch}
                className="primary"
                onClick={() => setPick(s.id)}
              >
                이 사람 선택
              </button>
            </div>
          ) : (
            <aside>
              <MailOpen size={17} />
              신호를 보냈어. 답장을 기다려 줘.
            </aside>
          )}
        </section>
      ))}
      {!demo && (
        <a className="text-button" href="/demo">
          예시 인물로 매칭과 채팅 체험하기
        </a>
      )}
      {chosen && (
        <Confirm
          room={chosen}
          close={() => setPick(undefined)}
          confirm={() => respond(chosen, true)}
          busy={busy}
        />
      )}
    </main>
  )
}

export function Match({
  me,
  go,
  other,
  course,
  id,
}: {
  me: Mine
  go: Go
  other: Entry
  course: Couple
  id: string
}) {
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let here = true
    import('canvas-confetti').then(({ default: confetti }) => {
      if (here)
        confetti({
          particleCount: 95,
          spread: 84,
          origin: { y: 0.54 },
          colors: ['#d43033', '#f6c16b', '#118369', '#ffd9d2'],
          disableForReducedMotion: true,
        })
    })
    return () => {
      here = false
    }
  }, [])
  return (
    <main className="inner match">
      <Art name="jump" className="jump" />
      <div className="script">It’s a match!</div>
      <h1>서로의 마음이 닿았어</h1>
      <div className="duo">
        <Zodiac animal={me.animal} size={120} />
        <Heart fill="currentColor" />
        <Zodiac animal={other.animal} size={120} />
      </div>
      <strong>
        {me.nickname} &amp; {other.nickname}
        {other.is_seed ? ' · 예시 친구' : ''}
      </strong>
      <button className="primary open-chat" onClick={() => go('/chat/' + id)}>
        <MessageCircle size={19} />
        둘만의 대화 열기
      </button>
      <section className="section">
        <small className="overline">OUR FIRST CHRISTMAS</small>
        <h2>{course.headline}</h2>
        <p>{course.theme}</p>
        <Steps id={'date-' + id} steps={course.steps} times={['첫 만남', '가까워지는 시간', '마무리']} />
        <aside>산타의 조언 · {course.avoid}</aside>
        {course.fallback && <div className="fallback">오행 기반 기본 코스</div>}
      </section>
      <button className="secondary" onClick={() => go('/rooms')}>
        채팅방 관리
      </button>
    </main>
  )
}
