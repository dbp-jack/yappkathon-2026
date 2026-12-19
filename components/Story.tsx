import { useState } from 'react'
import { motion } from 'motion/react'
import {
  ArrowRight,
  ChevronDown,
  Gift,
  Heart,
  LockKeyhole,
  Mail,
  MoonStar,
  Sparkle,
  Star,
  Sun,
  WandSparkles,
  Orbit,
  QrCode,
  Scale,
  Globe,
  LoaderCircle,
} from 'lucide-react'
import { cards, kstDate, type Mine } from '@/lib/domain'
import { Zodiac } from './Zodiac'
import { Art, Lights, Snow, Stars } from './Winter'
export type Go = (path: string, replace?: boolean) => void
export type Draft = { nickname: string; birthDate: string; birthHour: number | null; confirmed: boolean }
export const sigils = [Star, Sun, Orbit, Heart, Scale, Globe, WandSparkles]

export function Landing({ me, go }: { me: Mine | null; go: Go }) {
  const [page, setPage] = useState(0)
  const story = [
    [
      '열두 띠에 담긴 나',
      '태어난 해로 내 띠를, 태어난 날로 오행을 알아봐. 타로 한 장을 더하면 산타가 너만의 운세를 읽어 줄 거야.',
    ],
    [
      '나만의 12월 25일',
      '집에서 느긋하게, 밖에서 신나게. 오후부터 저녁까지 네 성향에 꼭 맞는 세 가지 미션을 준비했어.',
    ],
    [
      '두 사람의 첫 겨울',
      '결과를 공유하고 마음이 가는 인연에게 편지를 보내 봐. 서로 마음이 통하면 둘만의 데이트 코스가 열려.',
    ],
  ]
  return (
    <div className="landing">
      <section className="cover">
        <div className="sky">
          <Stars />
          <Lights />
          <div className="hero-heading">
            <div className="script">
              <b /> Merry Christmas <b />
            </div>
            <h1>
              산타의
              <br />
              <em>신년운세</em>
            </h1>
            <div className="year">
              <span /> 2026 <Sparkle size={11} fill="currentColor" /> 2027 <span />
            </div>
          </div>
          <Snow />
          <div className="hero-picture">
            <Art name="yappu-letter" alt="산타와 루돌프 얍푸가 함께 들고 온 하트 편지" priority />
          </div>
        </div>
        <div className="intro">
          <p>
            산타가 보내온 한 통의 편지
            <br />
            <strong>나의 크리스마스와 새해 인연</strong>을 열어 봐요
          </p>
          <button className="primary" onClick={() => go(me ? '/result' : '/input')}>
            <Mail size={21} />
            {me ? '내 운세 다시 보기' : '내 운세 편지 열기'}
            <ArrowRight size={21} />
          </button>
          {me ? (
            <button className="text-button" onClick={() => go('/input')}>
              다른 운세 뽑기
            </button>
          ) : (
            <small>
              <LockKeyhole size={13} /> 가입 없이 30초 · 생년월일 미저장
            </small>
          )}
          <a className="down" href="#guide" aria-label="산타의 선물 소개">
            <ChevronDown />
          </a>
        </div>
      </section>
      <section id="guide" className="guide">
        <p className="script">From Santa</p>
        <h2>편지에 담은 세 가지 선물</h2>
        <div className="story-tabs">
          {['나의 운세', '하루 코스', '새해 인연'].map((s, i) => (
            <button key={s} aria-pressed={page === i} onClick={() => setPage(i)}>
              {s}
            </button>
          ))}
        </div>
        <motion.div
          className="carousel"
          key={page}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          drag="x"
          dragConstraints={{ left: 0, right: 0 }}
          onDragEnd={(_, i) => {
            if (Math.abs(i.offset.x) > 40) setPage((page + (i.offset.x < 0 ? 1 : 2)) % 3)
          }}
        >
          {page === 0 ? (
            <div className="all-signs">
              {Array.from({ length: 12 }, (_, i) => (
                <Zodiac key={i} animal={i} size={65} />
              ))}
            </div>
          ) : (
            <Art name={page === 1 ? 'sled' : 'yappu-letter'} />
          )}
          <h3>{story[page][0]}</h3>
          <p>{story[page][1]}</p>
        </motion.div>
        <button className="primary" onClick={() => go(me ? '/result' : '/input')}>
          <Gift size={20} />
          {me ? '내 편지 보기' : '운세 뽑으러 가기'}
        </button>
        <a className="secondary" href="/event" style={{textDecoration:'none'}}><QrCode size={20}/>현장 궁합 게임 열기<ArrowRight size={18}/></a>
        <footer>Santa YAPP &nbsp; · &nbsp; YAPPKATHON 29TH</footer>
      </section>
    </div>
  )
}
export function Input({ start, me }: { start: (d: Draft) => void; me: Mine | null }) {
  const [nick, setNick] = useState(''),
    [date, setDate] = useState(''),
    [hour, setHour] = useState(''),
    [check, setCheck] = useState(false),
    [error, err] = useState('')
  const birth = date.slice(0, 4) + '-' + date.slice(4, 6) + '-' + date.slice(6, 8)
  return (
    <form
      className="inner input-page"
      onSubmit={(e) => {
        e.preventDefault()
        if (!/^[가-힣ㄱ-ㅎㅏ-ㅣa-zA-Z0-9_ ]{1,10}$/.test(nick.trim()))
          return err('닉네임은 한글, 영문, 숫자, 띄어쓰기, 밑줄만 가능해.')
        const v = new Date(birth + 'T00:00:00Z')
        if (
          date.length !== 8 ||
          birth < '1900-01-01' ||
          birth > kstDate() ||
          isNaN(v.getTime()) ||
          v.toISOString().slice(0, 10) !== birth
        )
          return err('양력 생년월일 8자리를 확인해 줘.')
        const now = kstDate()
        if (check && birth > String(Number(now.slice(0, 4)) - 14) + now.slice(4))
          return err('만 14세가 되기 전에는 체크를 해제하고 개인 운세만 볼 수 있어.')
        start({
          nickname: nick.trim(),
          birthDate: birth,
          birthHour: hour === '' ? null : Number(hour),
          confirmed: check,
        })
      }}
    >
      <div className="head-copy">
        <span className="overline">01 / 02 &nbsp; 받는 사람</span>
        <h1>
          누구에게 편지를
          <br />
          보내면 될까?
        </h1>
        <Art priority name="yappu-santa" />
      </div>
      <div className="form-card">
        <label>
          닉네임 <small>{nick.length} / 10</small>
          <input
            maxLength={10}
            required
            value={nick}
            onChange={(e) => setNick(e.target.value)}
            placeholder="산타가 불러 줄 이름"
            autoComplete="off"
          />
        </label>
        <label>
          생년월일 <small>양력 기준</small>
          <input
            inputMode="numeric"
            autoComplete="off"
            required
            placeholder="예) 2000. 12. 25"
            value={date.replace(/^(\d{4})(\d{1,2})?(\d{1,2})?$/, (_, y, m, d) =>
              [y, m, d].filter(Boolean).join('. '),
            )}
            onChange={(e) => setDate(e.target.value.replace(/\D/g, '').slice(0, 8))}
          />
        </label>
        <label>
          태어난 시간 <small>선택</small>
          <select value={hour} onChange={(e) => setHour(e.target.value)}>
            <option value="">잘 모르겠어요</option>
            {Array.from({ length: 24 }, (_, i) => (
              <option value={i} key={i}>
                {i}시 ~ {i}시 59분
              </option>
            ))}
          </select>
        </label>
        <label className="consent">
          <input type="checkbox" checked={check} onChange={(e) => setCheck(e.target.checked)} />
          <span>
            만 14세 이상이에요 <small>선택</small>
            <span>체크하면 피드 공유와 신호 보내기를 이용할 수 있어요.</span>
          </span>
        </label>
      </div>
      <div className="fine">
        <LockKeyhole size={14} /> 생년월일과 시간은 계산 후 저장하지 않아요.
        <br />
        띠는 음력 설 기준이며, 시간 미입력 시 정오로 계산해요.
      </div>
      {me && <p className="warn">새 카드를 뽑으면 기존 결과와 주고받은 신호가 사라져요.</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="primary">
        타로 카드 뽑으러 가기 <ArrowRight size={19} />
      </button>
    </form>
  )
}
export function Tarot({
  name,
  pick,
  busy,
  chosen,
}: {
  name: string
  pick: (i: number) => void
  busy: boolean
  chosen: number | null
}) {
  const [selected, select] = useState<number | null>(null)
  const [shuffle, setShuffle] = useState(0)
  const Symbol = chosen === null ? MoonStar : sigils[chosen]
  return (
    <section className="tarot">
      <Stars />
      <div className="tarot-body">
        <span className="overline">02 / 02 &nbsp; 운명의 카드</span>
        <h1>
          {chosen !== null ? (
            cards[chosen] + ' 카드가 나왔어!'
          ) : (
            <>
              {name} 님의 마음이
              <br />
              머무는 카드를 골라 봐
            </>
          )}
        </h1>
        <p>
          {chosen !== null
            ? '산타가 편지를 쓰고 있어요.'
            : '일곱 장 중 한 장에 새해의 힌트가 담겨 있어요.'}
        </p>
        <div className={'deck' + (selected !== null ? ' picked' : '')} key={shuffle}>
          {cards.map((_, i) => (
            <motion.button
              type="button"
              aria-label={i + 1 + '번 카드'}
              key={i}
              disabled={busy}
              onClick={() => {
                select(i)
                pick(i)
              }}
              initial={{ scale: 0.5, opacity: 0, rotate: -20 }}
              animate={{
                scale: selected === i ? 1.09 : 1,
                opacity: selected !== null && selected !== i ? 0.32 : 1,
                rotate: 0,
                rotateY: selected === i && chosen !== null ? 180 : 0,
              }}
              transition={{ delay: busy ? 0 : i * 0.065, duration: 0.38 }}
            >
              <span className="card-edge">
                <small>✦</small>
                {chosen !== null && selected === i ? <Symbol size={34} /> : <MoonStar size={30} />}
                <small>✦</small>
              </span>
            </motion.button>
          ))}
        </div>
        {busy ? (
          <div className="centerline">
            <LoaderCircle className="spin" size={20} />{' '}
            {chosen === null ? '카드를 펼치는 중' : '나만의 운세를 읽는 중'}
          </div>
        ) : (
          <button
            className="outline"
            onClick={() => {
              select(null)
              setShuffle(shuffle + 1)
            }}
          >
            카드 다시 섞기
          </button>
        )}
        <Art name="blue" />
      </div>
    </section>
  )
}
