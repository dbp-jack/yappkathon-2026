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
import { cards, elemental, elements, titleOf, type Mine, type Step } from '@/lib/domain'
import { recommendationsOnly, type JoinedRoom } from '@/lib/event'
import { Zodiac } from './Zodiac'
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
// 태어난 날의 천간을 오행과 음양으로 나눈 기존 계산값을 풀어 쓴다.
const dayReading = [
  [
    '곧게 자라는 나무처럼 먼저 방향을 정하고 꾸준히 나아가는 힘이 있어.',
    '덩굴처럼 유연해서 낯선 사람과도 공통점을 잘 찾아내.',
  ],
  [
    '햇살처럼 밝은 표현으로 모임에 활기를 더해.',
    '촛불처럼 작은 말 한마디로 곁에 있는 사람을 따뜻하게 해.',
  ],
  [
    '산처럼 중심을 지키는 편이라 사람들이 마음 놓고 기대곤 해.',
    '흙이 씨앗을 품듯 작은 가능성을 알아보고 기다려 줄 줄 알아.',
  ],
  [
    '단단한 쇠처럼 결단력이 있어. 복잡할수록 핵심을 잘 짚어.',
    '잘 다듬은 보석처럼 섬세해서 남들이 놓친 매력도 먼저 알아봐.',
  ],
  [
    '넓은 바다처럼 서로 다른 생각을 받아들이고 새 길을 찾아내.',
    '가랑비처럼 조용히 스며들어 상대가 마음을 열게 해.',
  ],
]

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
  const r = me.ai_result!
  const Icon = sigils[me.tarot]
  async function save() {
    if (!ref.current || saving) return
    setSaving(true)
    try {
      const { toPng } = await import('html-to-image')
      await document.fonts.ready
      const src = await toPng(ref.current, {
        pixelRatio: 2,
        backgroundColor: '#fff8e9',
        skipFonts: true,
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
        <Zodiac size={154} animal={me.animal} />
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
          <b>
            사주 풀이 · 일간{' '}
            {
              ['갑목', '을목', '병화', '정화', '무토', '기토', '경금', '신금', '임수', '계수'][
                me.element * 2 + Number(me.yin)
              ]
            }
          </b>
          <p>{dayReading[me.element][Number(me.yin)]}</p>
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
            <button aria-pressed={tab === i} key={t} onClick={() => setTab(i)}>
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
            <b>이 순간이 가장 행복할 거야</b>
            <p>{r.happyMoment}</p>
            <b>산타의 귀띔</b>
            <p>{r.trap}</p>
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
