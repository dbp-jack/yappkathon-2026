import { useRef, useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronRight,
  Download,
  Heart,
  Home,
  MailOpen,
  MapPin,
  Share2,
  QrCode,
  X,
} from 'lucide-react'
import { animals, cards, elemental, elements, titleOf, type Mine, type Step } from '@/lib/domain'
import { personalityOf } from '@/lib/personality'
import { recommendationsOnly, type JoinedRoom } from '@/lib/event'
import { YappuZodiac } from './Zodiac'
import { Art } from './Winter'
import { sigils, type Go } from './Story'

export function Steps({ steps, times, id }: { steps: Step[]; times: string[]; id: string }) {
  const [done, mark] = useState<number[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(id) || '[]')
    } catch {
      return []
    }
  })
  return (
    <div className="steps">
      {steps.map((s, i) => (
        <article key={i} className={done.includes(i) ? 'done' : ''}>
          <button
            aria-label={times[i] + ' 완료'}
            aria-pressed={done.includes(i)}
            onClick={() => {
              const next = done.includes(i) ? done.filter((n) => n !== i) : [...done, i]
              mark(next)
              try {
                localStorage.setItem(id, JSON.stringify(next))
              } catch {}
            }}
          >
            {done.includes(i) ? <Check size={18} /> : i + 1}
          </button>
          <div>
            <small>{times[i]}</small>
            <h3>{s.title}</h3>
            <p>{s.detail}</p>
            <aside>{s.tip}</aside>
          </div>
        </article>
      ))}
      {done.length === 3 && <b className="centerline">세 가지 미션 성공! 메리 크리스마스!</b>}
    </div>
  )
}

export function Result({
  me,
  go,
  share,
  busy,
  notify,
  entry,
  rooms = [],
  joined,
  room,
}: {
  joined?: boolean
  entry?: React.ReactNode
  rooms?: JoinedRoom[]
  room?: JoinedRoom
  me: Mine
  go: Go
  share: (isShared: boolean, allowSignal: boolean) => Promise<boolean>
  busy: boolean
  notify: (s: string) => void
}) {
  const [tab, setTab] = useState(0),
    [out, choose] = useState(false)
  const [show, open] = useState(false),
    [publish, setPublish] = useState(me.is_shared),
    [receive, setReceive] = useState(me.allow_signal)
  const [saving, setSaving] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const personalityTab = useRef<HTMLButtonElement>(null)
  const r = me.ai_result!
  const { day, conversation, plan, wish } = personalityOf(me, r)
  const Icon = sigils[me.tarot]
  function openPersonality() {
    setTab(1)
    requestAnimationFrame(() => {
      personalityTab.current?.focus({ preventScroll: true })
      personalityTab.current?.scrollIntoView({ block: 'start' })
    })
  }
  async function save() {
    const card = ref.current
    if (!card || saving) return
    setSaving(true)
    try {
      const { toPng } = await import('html-to-image')
      await Promise.all([
        document.fonts.ready,
        card.querySelector<HTMLImageElement>('img.zodiac')?.decode(),
      ])
      const src = await toPng(card, {
        pixelRatio: 2,
        backgroundColor: '#fff8e9',
        skipFonts: true,
        filter: (node) => !node.classList?.contains('personality-link'),
      })
      const a = document.createElement('a')
      a.href = src
      a.download = 'santa-2027.png'
      a.click()
    } catch {
      notify('이미지를 저장하지 못했어. 화면을 캡처해 줘.')
    } finally {
      setSaving(false)
    }
  }
  return (
    <main className="inner result">
      <div className="result-top">
        <span className="overline">TO. {me.nickname}</span>
        <button onClick={save} disabled={saving}>
          <Download size={16} />
          {saving ? '저장 중' : '카드 저장'}
        </button>
      </div>
      <div className="fortune-card" ref={ref}>
        <div className="postline" />
        <div className="script">Santa’s Letter</div>
        <YappuZodiac size={154} animal={me.animal} loading="eager" />
        <h1>{titleOf(me)}</h1>
        <div className="pills">
          <span>
            {elemental[me.element]}의 {elements[me.element]} · {me.yin ? '음' : '양'}
          </span>
          <span>
            <Icon size={14} />
            {cards[me.tarot]}
          </span>
        </div>
        <h3>{r.headline}</h3>
        <p>{r.prediction}</p>
        <div className="day-reading">
          <div className="day-heading">
            <b>사주 풀이 · 일간 {day.name}</b>
            <button className="personality-link" onClick={openPersonality}>
              성향 더 보기 <ChevronRight size={14} />
            </button>
          </div>
          <p>{day.summary}</p>
        </div>
        <small>2026 CHRISTMAS &nbsp; ✦ &nbsp; HAPPY NEW YEAR</small>
      </div>
      {entry ?? (
        <a className="join-bridge" href={room ? '/event/' + room.code : '/event'}>
          <QrCode size={23} />
          <span>
            <b>{room ? '우리 모임 궁합 다시 보기' : '이 운세로 모임 궁합 보기'}</b>
            <small>
              {room ? room.code + ' · 참여 중인 모임' : 'QR이나 모임 코드로 참여할 수 있어요'}
            </small>
          </span>
          <ChevronRight size={18} />
        </a>
      )}
      {!entry &&
        recommendationsOnly &&
        rooms
          .filter((other) => other.code !== room?.code)
          .map((other) => (
            <a key={other.code} className="text-button" href={'/event/' + other.code}>
              모임 {other.code} 궁합 다시 보기 <ChevronRight size={16} />
            </a>
          ))}
      {r.fallback && <div className="fallback">기본 해석 · 띠와 오행, 타로를 조합했어요</div>}
      <div className={entry ? 'tabs two' : 'tabs'}>
        {(entry ? ['캐릭터 · 타로', '나의 성향'] : ['캐릭터 · 타로', '나의 성향', '내 코스']).map(
          (t, i) => (
            <button
              ref={i === 1 ? personalityTab : undefined}
              aria-pressed={tab === i}
              key={t}
              onClick={() => setTab(i)}
            >
              {t}
            </button>
          ),
        )}
      </div>
      <div className="section">
        {tab === 0 ? (
          <>
            <div className="reading">
              <div className="tiny-card">
                <Icon size={32} />
              </div>
              <div>
                <b>{cards[me.tarot]} 카드의 메시지</b>
                <p>{r.tarotMessage}</p>
              </div>
            </div>
            <aside className="newletter">
              <b>2027년, 산타가 전하는 말</b>
              <p>{r.newYear}</p>
            </aside>
            {!entry && (
              <button className="next-link" onClick={() => setTab(2)}>
                12월 25일엔 뭐 하지? <ChevronRight size={18} />
              </button>
            )}
          </>
        ) : tab === 1 ? (
          <>
            <h2>크리스마스의 나는</h2>
            {[
              ['집콕', '외출', r.outdoor],
              ['혼자', '함께', r.together],
            ].map(([a, b, n]) => (
              <div className="meter" key={a}>
                <label>
                  {a} {100 - Number(n)}%{' '}
                  <span>
                    {b} {n}%
                  </span>
                </label>
                <div>
                  <i style={{ width: 100 - Number(n) + '%' }} />
                </div>
              </div>
            ))}
            <article className="personality-letter">
              <span className="overline">
                {animals[me.animal]}띠 · 일간 {day.name} ({me.yin ? '음' : '양'}
                {elements[me.element]})
              </span>
              <h3>{day.heading}</h3>
              <p>{day.portrait}</p>
              <p>{day.advice}</p>

              <h4>
                <Icon size={18} /> {cards[me.tarot]} 카드가 들려주는 대화법
              </h4>
              <p>{conversation}</p>

              <h4>마음이 편해지는 크리스마스</h4>
              <p>{plan}</p>
              <dl>
                <dt>이 순간이 가장 행복할 거야</dt>
                <dd>{r.happyMoment}</dd>
                <dt>산타의 귀띔</dt>
                <dd>{r.trap}</dd>
              </dl>

              <h4>{me.nickname}에게 어울리는 선물</h4>
              <p>{day.gift}</p>
              <p className="letter-wish">{wish}</p>
            </article>
          </>
        ) : (
          <>
            <h2>12월 25일, 나의 하루</h2>
            <div className="tabs two">
              <button aria-pressed={!out} onClick={() => choose(false)}>
                <Home size={16} /> 집에서
              </button>
              <button aria-pressed={out} onClick={() => choose(true)}>
                <MapPin size={16} /> 밖에서
              </button>
            </div>
            <Steps
              key={String(out)}
              steps={out ? r.out : r.home}
              times={['오후 2시', '해 질 무렵', '저녁']}
              id={'mission-' + me.id + out}
            />
          </>
        )}
      </div>
      {!entry &&
        !recommendationsOnly &&
        (me.eligible ? (
          <>
            <button
              className="primary"
              onClick={() => {
                setPublish(true)
                setReceive(me.allow_signal)
                open(true)
              }}
            >
              <Share2 size={19} />
              {me.is_shared ? '공개 · 신호 설정' : '내 운세 피드에 공유하기'}
            </button>
            <button className="secondary" onClick={() => go('/feed')}>
              내게 맞는 인연 둘러보기 <ArrowRight size={18} />
            </button>
          </>
        ) : (
          <p className="fine">피드와 신호는 만 14세 이상 확인 후 열려요.</p>
        ))}
      {!entry && recommendationsOnly && me.is_shared && (
        <button className="text-button" onClick={() => open(true)}>
          기존 공개 설정 관리
        </button>
      )}
      {entry ? (
        <button
          className="text-button"
          onClick={() => document.getElementById('join-with-card')?.scrollIntoView({ block: 'center' })}
        >
          {joined ? '모임 추천으로 돌아가기' : '모임 참여 설정으로 돌아가기'}
        </button>
      ) : (
        <>
          <button className="text-button" onClick={() => go('/input')}>
            운세 다시 뽑기
          </button>
          {room && (
            <a className="text-button" href="/event">
              다른 모임 만들기 · 참여하기
            </a>
          )}
        </>
      )}
      {show && (
        <div
          className="scrim"
          onClick={() => {
            if (!busy) open(false)
          }}
        >
          <section
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-label="피드 공유"
            onClick={(e) => e.stopPropagation()}
          >
            <button className="close" aria-label="닫기" onClick={() => open(false)}>
              <X />
            </button>
            <Art name="yellow" />
            <h2>내 편지를 공개할까?</h2>
            <p>
              피드에는 닉네임, 띠, 오행, 음양, 타로와 한 줄 운세가 보여. 생년월일과 개인 코스는 공개되지
              않아.
            </p>
            <label>
              <MailOpen size={19} />
              피드에 공유하기
              <input
                className="toggle"
                type="checkbox"
                checked={publish}
                onChange={(e) => {
                  setPublish(e.target.checked)
                  if (!e.target.checked) setReceive(false)
                }}
              />
            </label>
            <label>
              <Heart size={19} />
              다른 사람의 신호 받기
              <input
                className="toggle"
                type="checkbox"
                disabled={!publish}
                checked={receive}
                onChange={(e) => setReceive(e.target.checked)}
              />
            </label>
            {me.is_shared && !publish ? (
              <div className="warn">공개를 끄면 주고받은 신호와 매칭이 삭제돼요.</div>
            ) : me.allow_signal && !receive ? (
              <div className="warn">대기 중인 받은 신호가 삭제돼요.</div>
            ) : null}
            <button
              className="primary"
              disabled={busy}
              onClick={async () => {
                if (await share(publish, receive)) {
                  open(false)
                  if (publish) go('/feed')
                }
              }}
            >
              {busy ? '저장 중' : publish ? '저장하고 피드 보기' : '비공개로 저장'}
            </button>
          </section>
        </div>
      )}
    </main>
  )
}
