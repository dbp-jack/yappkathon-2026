import { useEffect, useState } from 'react'
import { ArrowRight, ChevronRight, Heart, Mail, MailOpen, RefreshCw } from 'lucide-react'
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
import { Zodiac } from './Zodiac'
import { Art } from './Winter'
import { Steps } from './Result'
import type { Go } from './Story'

export function Feed({ me, go, people }: { me: Mine; go: Go; people: Entry[] }) {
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
      {!me.is_shared && (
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
      <div className="legend">재미로 보는 궁합이에요 · 예시 친구는 5초 후 자동 수락해요.</div>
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
      {!list.length && <div className="section">여기에 어울리는 새 편지를 기다리고 있어.</div>}
    </main>
  )
}
export function Person({
  me,
  go,
  detail,
  signal,
  send,
  busy,
}: {
  me: Mine
  go: Go
  detail: Detail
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
        <button className="primary" onClick={() => go('/match/' + s.id)}>
          둘만의 코스 보기 <ArrowRight />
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
      <p className="fine">
        {p.is_seed
          ? '예시 친구예요. 신호를 보내면 5초 뒤 자동으로 수락해요.'
          : '하루에 다섯 명에게 신호를 보낼 수 있어요.'}
      </p>
      <button className="text-button" onClick={() => go('/feed')}>
        다른 인연 보기
      </button>
    </main>
  )
}
export function Inbox({
  go,
  items,
  respond,
  refresh,
  busy,
}: {
  go: Go
  items: Signal[]
  respond: (s: Signal, ok: boolean) => void
  refresh: () => void
  busy: boolean
}) {
  const [tab, choose] = useState(0)
  const list = items.filter(
    (s) =>
      tab === 0 ||
      (tab === 1 && s.status === 'PENDING' && s.incoming) ||
      (tab === 2 && s.status === 'PENDING' && !s.incoming) ||
      (tab === 3 && s.status === 'ACCEPTED'),
  )
  return (
    <main className="inner">
      <div className="head-copy">
        <span className="overline">SANTA POST</span>
        <h1>나의 신호함</h1>
        <Art name="orange" />
      </div>
      <div className="tabs">
        {['전체', '받은 신호', '보낸 신호', '매칭'].map((t, i) => (
          <button key={t} aria-pressed={tab === i} onClick={() => choose(i)}>
            {t}
          </button>
        ))}
      </div>
      <button className="refresh" onClick={refresh}>
        <RefreshCw size={14} />
        새로고침
      </button>
      {!list.length && (
        <div className="empty">
          <Art name="laptop" />
          <h2>아직 도착한 소식이 없어</h2>
          <p>마음에 드는 인연에게 먼저 다가가 볼까?</p>
          <button className="secondary" onClick={() => go('/feed')}>
            인연 둘러보기
          </button>
        </div>
      )}
      {list.map((s) => (
        <section className="section message" key={s.id}>
          <button onClick={() => go('/u/' + s.other.id)}>
            <Zodiac size={68} animal={s.other.animal} />
            <div>
              <strong>
                {s.other.nickname} {s.other.is_seed ? '· 예시' : ''}
              </strong>
              <p>
                {labels[s.other.relation]} · {s.other.score}점
              </p>
            </div>
            <ChevronRight size={19} />
          </button>
          {s.status === 'ACCEPTED' ? (
            <button className="primary" onClick={() => go('/match/' + s.id)}>
              <Heart fill="currentColor" size={18} />
              매칭 성공 · 둘만의 코스 열기
            </button>
          ) : s.incoming ? (
            <div className="actions">
              <button disabled={busy} className="secondary" onClick={() => respond(s, false)}>
                거절
              </button>
              <button disabled={busy} className="primary" onClick={() => respond(s, true)}>
                수락하기
              </button>
            </div>
          ) : (
            <aside>
              <MailOpen size={17} />{' '}
              {s.other.is_seed ? '예시 친구가 답장을 쓰고 있어요…' : '신호를 보냈어. 답장을 기다려 줘.'}
            </aside>
          )}
        </section>
      ))}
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
      <section className="section">
        <small className="overline">OUR FIRST CHRISTMAS</small>
        <h2>{course.headline}</h2>
        <p>{course.theme}</p>
        <Steps id={'date-' + id} steps={course.steps} times={['첫 만남', '가까워지는 시간', '마무리']} />
        <aside>산타의 조언 · {course.avoid}</aside>
        {course.fallback && <div className="fallback">오행 기반 기본 코스</div>}
      </section>
      <button className="secondary" onClick={() => go('/inbox')}>
        신호함으로
      </button>
    </main>
  )
}
