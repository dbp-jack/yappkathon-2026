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
  Sparkles,
  MessageCircle,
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
import { recommendationsOnly, type JoinedRoom } from '@/lib/event'
import { Zodiac } from './Zodiac'
import { Art, Lights, Snow, Stars } from './Winter'
export type Go = (path: string, replace?: boolean) => void
export type Draft = {
  nickname: string
  birthDate: string
  birthHour: number | null
  confirmed: boolean
  shareInRoom?: boolean
  requestId?: string
}
export const sigils = [Star, Sun, Orbit, Heart, Scale, Globe, WandSparkles]

export function Landing({
  me,
  go,
  room,
  ready,
}: {
  me: Mine | null
  go: Go
  room?: JoinedRoom
  ready: boolean
}) {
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
      '우리 모임의 궁합',
      '모임 QR을 찍고 명찰에 적힌 닉네임으로 참여해 봐. 궁합을 보고 반가운 사람에게 먼저 인사를 건네도 좋아.',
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
          <h2>오늘, 누구에게 말을 걸어볼까?</h2>
          <p>
            사주와 타로로 알아보는 <strong>우리 모임 궁합.</strong>
            <br />
            나와 잘 맞는 사람을 찾고 첫인사를 건네보세요.
          </p>
          <div className="landing-actions">
            <a className="primary" href={room ? '/event/' + room.code : '/event'}>
              <QrCode size={20} />
              {room ? '우리 모임 궁합 보기' : '모임 만들기 · 참여하기'}
              <ArrowRight size={19} />
            </a>
            <button className="primary" disabled={!ready} onClick={() => go(me ? '/result' : '/input')}>
              <Mail size={20} />
              {me ? '내 운세 보기' : '나의 운세 뽑기'}
              <ArrowRight size={19} />
            </button>
          </div>
          {!recommendationsOnly && (me || room) ? (
            <button
              className="text-button"
              onClick={() => go(me?.eligible || room ? '/rooms' : '/input')}
            >
              {me?.eligible || room ? (
                <>
                  <MessageCircle size={15} /> 나의 채팅방
                </>
              ) : (
                '다른 운세 뽑기'
              )}
            </button>
          ) : room ? (
            <a className="text-button" href="/event">
              다른 모임 만들기 · 참여하기
            </a>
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
          {['나의 운세', '하루 코스', '모임 궁합'].map((s, i) => (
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
        <button className="primary" disabled={!ready} onClick={() => go(me ? '/result' : '/input')}>
          <Gift size={20} />
          {me ? '내 편지 보기' : '운세 뽑으러 가기'}
        </button>
        <footer>Santa YAPP &nbsp; · &nbsp; YAPPKATHON 29TH</footer>
      </section>
    </div>
  )
}
export function suggestName() {
  const pick = (words: string[]) => words[Math.floor(Math.random() * words.length)]
  return (
    pick(['포근한', '설레는', '빛나는', '용감한', '졸린', '행복한']) +
    pick(['루돌프', '눈송이', '트리', '산타', '별사탕', '귤', '코코아']) +
    Math.floor(100 + Math.random() * 900)
  )
}

export function checkBirthday(date: string, adult: boolean) {
  const birth = date.slice(0, 4) + '-' + date.slice(4, 6) + '-' + date.slice(6, 8)
  const v = new Date(birth + 'T00:00:00Z')
  const now = kstDate()
  if (
    date.length !== 8 ||
    birth < '1900-01-01' ||
    birth > now ||
    isNaN(v.getTime()) ||
    v.toISOString().slice(0, 10) !== birth
  )
    return '양력 생년월일 8자리를 확인해 줘.'
  if (adult && birth > String(Number(now.slice(0, 4)) - 14) + now.slice(4))
    return '모임 참여는 만 14세부터 가능해.'
  return ''
}
export function displayDate(value: string) {
  return value.replace(/^(\d{4})(\d{1,2})?(\d{1,2})?$/, (_, y, m, d) =>
    [y, m, d].filter(Boolean).join('. '),
  )
}
export function RoomConsent({
  checked,
  onChange,
}: {
  checked: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <label className="consent room-consent">
      <input
        type="checkbox"
        name="room-consent"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        이 모임에 프로필을 공개할게요 <small>선택</small>
        <span>
          닉네임과 띠, 오행에 따른 궁합이 이 모임에만 보여요. 동의하면 추천에 참여하고, 체크하지 않으면
          나만 운세를 봐요.
        </span>
      </span>
    </label>
  )
}

export function Input({
  start,
  me,
  room,
  initial,
}: {
  start: (d: Draft) => void
  me: Mine | null
  room?: string
  initial?: Draft | null
}) {
  const [nick, setNick] = useState(initial?.nickname ?? ''),
    [date, setDate] = useState(initial?.birthDate.replace(/-/g, '') ?? ''),
    [hour, setHour] = useState(initial?.birthHour?.toString() ?? ''),
    [check, setCheck] = useState(initial?.confirmed ?? false),
    [shareInRoom, setShareInRoom] = useState(initial?.shareInRoom ?? false),
    [field, setField] = useState(''),
    [error, err] = useState('')
  const birth = date.slice(0, 4) + '-' + date.slice(4, 6) + '-' + date.slice(6, 8)
  return (
    <form
      className="inner input-page"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        if (
          !/^[가-힣ㄱ-ㅎㅏ-ㅣa-zA-Z0-9_ ]{1,10}$/.test(nick.trim()) ||
          nick.replace(/\D/g, '').length >= 8
        ) {
          document.getElementById('ev-name')?.focus()
          setField('name')
          return err('한글, 영문, 숫자, 밑줄만 쓸 수 있어. 연락처는 넣지 말아 줘.')
        }
        const issue = checkBirthday(date, !!room || check)
        if (issue) {
          document.getElementById('ev-day')?.focus()
          setField('date')
          return err(issue)
        }
        if (room && !check) {
          setField('age')
          return err('모임에 참여하려면 만 14세 이상인지 확인해 줘.')
        }
        start({
          nickname: nick.trim(),
          birthDate: birth,
          birthHour: hour === '' ? null : Number(hour),
          confirmed: check,
          ...(room ? { shareInRoom, requestId: crypto.randomUUID() } : {}),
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
      {room && (
        <p className="entry-note">서로 알아볼 수 있게 명찰에 적힌 닉네임을 그대로 적어 주세요.</p>
      )}
      <div
        className="form-card"
        onChange={() => {
          setField('')
          err('')
        }}
      >
        <div className="nick-row">
          <label htmlFor="ev-name">{room ? '명찰 닉네임' : '닉네임'}</label>
          {room ? (
            <small>최대 10자</small>
          ) : (
            <button
              type="button"
              onClick={() => {
                setNick(suggestName())
                if (field === 'name') err('')
              }}
            >
              <Sparkles size={14} />
              추천받기
            </button>
          )}
        </div>
        <input
          id="ev-name"
          aria-invalid={field === 'name' && !!error}
          aria-describedby="nick-error"
          maxLength={10}
          required
          value={nick}
          onChange={(e) => setNick(e.target.value)}
          placeholder={room ? '명찰에 적힌 이름' : '산타가 불러 줄 이름'}
          autoComplete="nickname"
        />
        <span className="form-error" id="nick-error" role="alert">
          {field === 'name' && error}
        </span>
        <label className="birthday-label">
          생년월일 <small>양력 기준</small>
          <input
            id="ev-day"
            inputMode="numeric"
            aria-invalid={field === 'date'}
            aria-describedby="dob-error"
            autoComplete="bday"
            required
            placeholder="예) 2000. 12. 25"
            value={displayDate(date)}
            onChange={(e) => setDate(e.target.value.replace(/\D/g, '').slice(0, 8))}
          />
          <span className="form-error" id="dob-error" role="alert">
            {field === 'date' && error}
          </span>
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
          <input
            type="checkbox"
            aria-invalid={field === 'age'}
            aria-describedby="age-error"
            required={!!room}
            checked={check}
            onChange={(e) => setCheck(e.target.checked)}
          />
          <span>
            만 14세 이상이에요 <small>{room ? '필수' : '선택'}</small>
            <span>
              {room
                ? '생년월일과 시간은 계산에만 사용해요.'
                : '체크하면 같은 운세로 모임 궁합을 볼 수 있어요.'}
            </span>
          </span>
        </label>
        <span className="form-error" id="age-error" role="alert">
          {field === 'age' && error}
        </span>
        {room && <RoomConsent checked={shareInRoom} onChange={setShareInRoom} />}
      </div>
      <div className="fine">
        <LockKeyhole size={14} /> 생년월일과 시간은 계산 후 저장하지 않아요.
        <br />만 14세 이상 여부만 확인해요. 시간 미입력 시 정오로 계산해요.
      </div>
      {me && (
        <p className="warn">
          새 카드를 뽑으면 기존 운세{me.is_shared ? '와 주고받은 신호' : ''}가 사라져요.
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
