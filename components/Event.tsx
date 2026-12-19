'use client'

import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import {
  ArrowRight,
  ArrowLeft,
  Check,
  Heart,
  ChevronRight,
  Sparkles,
  MessageCircle,
  UsersRound,
  Copy,
  QrCode,
  KeyRound,
  RotateCw,
  Gamepad2,
  Trophy,
  Projector,
  MapPin,
  X,
} from 'lucide-react'
import { api, RequestError, useMailboxSocket } from '@/lib/client'
import {
  connection,
  recommendationsOnly,
  dilemmas,
  type EventState,
  type Network,
  type EventSummary,
} from '@/lib/event'
import App from './App'
import { NetworkRoom } from './Network'
import { checkBirthday, displayDate, RoomConsent } from './Story'
import { type Signal, type Mine, titleOf, labels, elements } from '@/lib/domain'
import { Art, Stars, Lights } from './Winter'
import { Zodiac } from './Zodiac'
import { Chat } from './Chat'

type Action = (
  name: string,
  data?: Record<string, unknown>,
  fieldError?: (field: JoinField, message: string) => void,
  done?: () => void,
) => Promise<void>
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

type BackupData = { code: string; token: string }
function saveLastRoom(code: string) {
  try {
    localStorage.setItem('santa-last-host', code)
  } catch {}
}

function Restore({ disabled, report }: { disabled: boolean; report: (s: string) => void }) {
  const [working, setWorking] = useState(false)
  const [pending, choose] = useState<BackupData>()
  const input = useRef<HTMLInputElement>(null)
  async function selectFile(file?: File) {
    if (!file) return
    choose(undefined)
    report('')
    try {
      if (file.size > 2048) throw Error()
      const { code, token } = JSON.parse(await file.text())
      if (
        typeof code !== 'string' ||
        typeof token !== 'string' ||
        !/^[A-Z0-9]{8}$/.test(code) ||
        !/^[a-f0-9]{64}$/.test(token)
      )
        throw Error()
      choose({ code, token })
    } catch {
      report('우리 모임에서 저장한 주최자 복구 파일을 선택해 주세요.')
    }
  }
  async function restore() {
    if (!pending || working) return
    setWorking(true)
    try {
      const { code } = await api<{ code: string }>('event/' + pending.code + '?host=1', {
        action: 'restore',
        token: pending.token,
      })
      saveLastRoom(code)
      location.assign('/event/host/' + code)
    } catch (e) {
      report(issue(e))
      choose(undefined)
      setWorking(false)
    }
  }
  return (
    <>
      <input
        hidden
        type="file"
        accept=".json,application/json"
        ref={input}
        aria-label="주최자 복구 파일 선택"
        onChange={(e) => {
          void selectFile(e.currentTarget.files?.[0])
          e.currentTarget.value = ''
        }}
      />
      <button
        type="button"
        className="ev-restore"
        disabled={disabled || working}
        onClick={() => input.current?.click()}
      >
        <KeyRound size={15} />
        복구 파일로 주최자 권한 가져오기
      </button>
      {pending && (
        <Modal
          title="이 기기로 권한을 옮길까요?"
          label="이 기기에서 진행하기"
          busy={working}
          cancel={() => choose(undefined)}
          confirm={restore}
        >
          {pending.code} 방의 기존 기기는 더 이상 진행할 수 없어요. 사용한 파일은 무효가 되며, 새
          기기에서 다시 저장할 수 있어요.
        </Modal>
      )}
    </>
  )
}

function Modal({
  title,
  label,
  children,
  cancel,
  confirm,
  busy,
}: {
  title: string
  label: string
  children: React.ReactNode
  cancel: () => void
  confirm: () => void
  busy: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      className="decision ev-confirm"
      aria-labelledby="ev-confirm-title"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) cancel()
      }}
    >
      <h2 id="ev-confirm-title">{title}</h2>
      <p>{children}</p>
      <button className="primary" type="button" disabled={busy} onClick={confirm}>
        {label}
      </button>
      <button className="text-button" type="button" disabled={busy} onClick={cancel}>
        취소
      </button>
    </dialog>
  )
}

function Backup({ code, disabled, refresh }: { code: string; disabled: boolean; refresh: () => void }) {
  const [status, note] = useState('')
  const [saving, setSaving] = useState(false),
    [ask, open] = useState(false)
  async function save() {
    setSaving(true)
    try {
      const data = await api<BackupData>('event/' + code + '?host=1', { action: 'backup' })
      const link = document.createElement('a')
      const blob = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
      link.href = blob
      link.download = 'santa-host-' + code + '.json'
      document.body.append(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(blob), 30000)
      note('다운로드한 파일은 본인만 보관해 주세요.')
    } catch (e) {
      note(issue(e))
      refresh()
    } finally {
      setSaving(false)
      open(false)
    }
  }
  return (
    <div className="ev-backup">
      <button
        type="button"
        disabled={disabled || saving}
        onClick={() => {
          note('')
          open(true)
        }}
      >
        <KeyRound size={15} />
        주최자 권한 이전·복구
      </button>
      {status && <small role="status">{status}</small>}
      {ask && (
        <Modal
          title="일회용 복구 파일 저장"
          label="복구 파일 저장하기"
          busy={saving}
          cancel={() => open(false)}
          confirm={save}
        >
          새 기기의 모임 시작 화면에서 이 파일을 열면 진행 권한이 옮겨져요. 새 파일을 받으면 이전 파일은
          무효가 돼요. 권한이 담긴 파일이니 본인 기기에만 보관하세요.
        </Modal>
      )}
    </div>
  )
}

export function EventStart({ mode }: { mode?: 'create' | 'join' }) {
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
      saveLastRoom(r.code)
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
          {mode ? '모임 ' : '우리 모임 '}
          <em>{mode === 'create' ? '만들기' : mode === 'join' ? '참여하기' : '궁합'}</em>
        </h1>
        <p>타로 한 장으로 시작하는 크리스마스 모임</p>
        <Art name="yappu-letter" priority />
      </div>
      <div className="ev-pad ev-entry">
        {mode !== 'create' && (
          <form
            className="ev-manual"
            onSubmit={(e) => {
              e.preventDefault()
              if (code.length === 8) location.assign('/event/' + code)
            }}
          >
            <label htmlFor="room-code">
              <QrCode size={20} />
              참가자
            </label>
            <p>QR을 찍거나 모임 코드를 입력해 주세요. 뽑아 둔 운세가 있으면 그대로 쓸 수 있어요.</p>
            <div>
              <input
                id="room-code"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                value={code}
                onChange={(e) =>
                  setCode(
                    e.target.value
                      .toUpperCase()
                      .replace(/[^A-Z0-9]/g, '')
                      .slice(0, 8),
                  )
                }
                placeholder="모임 코드 8자리"
              />
              <button disabled={!ready || busy || code.length !== 8}>입장하기</button>
            </div>
          </form>
        )}
        {mode !== 'join' && (
          <section className="ev-host-entry">
            <h2>
              <Projector size={20} />
              주최자
            </h2>
            <p>모임을 만들고 참가자에게 QR을 보여 주세요.</p>
            <button className="primary" onClick={create} disabled={!ready || busy}>
              {busy ? '모임을 만드는 중…' : '새 모임 만들기'}
              <ArrowRight size={19} />
            </button>
            {last && /^[A-Z0-9]{8}$/.test(last) && (
              <a href={'/event/host/' + last} className="ev-return">
                최근 주최한 모임 열기 · {last}
                <ChevronRight size={15} />
              </a>
            )}
            <Restore report={fail} disabled={busy} />
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
          </section>
        )}
        <a className="text-button" href="/">
          첫 화면으로
        </a>
      </div>
    </main>
  )
}

const Invite = memo(function Invite({ code }: { code: string }) {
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
})

function useSeconds(target: number | null) {
  const [, update] = useState(0)
  const remaining = target ? Math.max(0, Math.ceil((target - Date.now()) / 1000)) : 0
  useEffect(() => {
    if (!target || remaining === 0) return
    const timer = setTimeout(
      () => update((n) => n + 1),
      Math.max(25, target - Date.now() - (remaining - 1) * 1000 + 10),
    )
    return () => clearTimeout(timer)
  }, [target, remaining])
  return remaining
}

function Round({ state: s, act, busy }: Controls) {
  const remaining = useSeconds(s.deadline)
  const expired = s.phase === 'game' && remaining === 0
  const rate = s.count ? Math.round((s.votes * 100) / s.count) : 0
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
        {!show && (
          <strong className={'ev-clock' + (remaining <= 5 ? ' urgent' : '')} role="timer">
            {remaining > 0 ? remaining + '초' : '마감'}
          </strong>
        )}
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
              disabled={!m || busy || chosen || show || expired}
              onClick={() => act('vote', { round: s.round, choice: i, summary: true })}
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
      <div className="ev-votes">
        <b>참여율 {rate}%</b> · {s.votes} / {s.count}명
        <span>
          {show
            ? s.votes
              ? '투표가 끝났어요'
              : '이번 질문에는 투표가 없었어요'
            : expired
              ? '투표 시간이 끝났어요'
              : s.votes === s.count
                ? '모두 투표했어요'
                : m
                  ? chosen
                    ? '내 선택을 보냈어요'
                    : '한 번만 선택할 수 있어요'
                  : '휴대폰으로 답해 주세요'}
        </span>
      </div>
      {!show && (
        <div className="ev-meter">
          <span style={{ width: rate + '%' }} />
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

function GatheringBoard({ state, busy, act, refresh }: Controls & { refresh: () => void }) {
  const [ask, confirm] = useState(false)
  return (
    <div className="ev-board">
      <Invite code={state.code} />
      <section className="ev-stage">
        <div className="ev-score" aria-live="polite">
          <span>
            <UsersRound />
            참여 <b>{state.count}</b> 명
          </span>
        </div>
        <div className="ev-wait">
          <div className="ev-kicker">SANTA YAPP</div>
          <h1>우리, 얼마나 잘 맞을까?</h1>
          <p>QR을 찍고 내 운세와 모임 궁합을 확인해요.</p>
          <Art name="yappu-letter" priority />
        </div>
        <div className="ev-main-action">
          <p>궁합은 각자 휴대폰에서만 볼 수 있어요.</p>
          <div className="ev-tools">
            <Backup code={state.code} disabled={busy} refresh={refresh} />
            <button className="ev-close" disabled={busy} onClick={() => confirm(true)}>
              모임 종료
            </button>
          </div>
        </div>
      </section>
      {ask && (
        <Modal
          title="모임을 마칠까요?"
          label="모임 종료하기"
          busy={busy}
          cancel={() => confirm(false)}
          confirm={() => {
            confirm(false)
            void act('end')
          }}
        >
          QR 입장과 궁합 목록, 이 모임의 대화가 닫혀요. 각자 뽑은 운세는 그대로 남아요.
        </Modal>
      )}
    </div>
  )
}

function Recommendations({ member, code, online }: { member: Member; code: string; online: boolean }) {
  const { me, people } = member
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])
  return (
    <main className="gather">
      <div className="ev-top">
        <Mark />
        <span>
          <i className={online ? 'online' : ''} />
          모임 · {code}
        </span>
      </div>
      <section className="gather-hero">
        <Stars />
        <div>
          <p>{me.nickname} 님의</p>
          <h1>우리 모임 궁합</h1>
          <a href={'/result#' + code}>
            내 운세 다시 보기 <ChevronRight size={15} />
          </a>
        </div>
        <Zodiac animal={me.animal} size={121} />
      </section>
      <div className="gather-body">
        <div className="gather-count" role="status">
          <h2>
            <UsersRound size={18} />
            함께한 사람 <b>{people.length}</b>명
          </h2>
          <span>{people.length ? '궁합 높은 순' : '나를 제외한 인원'}</span>
        </div>
        {people.length === 0 ? (
          <section className="gather-empty">
            <Art name="yappu-rudolph" priority />
            <h2>첫 번째로 도착했어요!</h2>
            <p>
              다른 사람이 같은 모임에 참여하면
              <br />
              여기에 바로 궁합이 나타나요.
            </p>
          </section>
        ) : (
          <>
            <ol className="gather-list">
              {people.map((person) => {
                const [label, reason] = connection(me, person)
                return (
                  <li key={person.id}>
                    <div className="gather-person">
                      <Zodiac animal={person.animal} size={76} />
                      <div>
                        <small>{titleOf(person)}</small>
                        <h3>{person.nickname}</h3>
                      </div>
                      <strong>
                        {person.score}
                        <span>점</span>
                      </strong>
                    </div>
                    <div className="gather-reason">
                      <b>
                        <Sparkles size={15} />
                        {label}
                      </b>
                      <p>{reason}</p>
                    </div>
                  </li>
                )
              })}
            </ol>
            <p className="gather-note">
              닉네임과 띠를 보고 먼저 인사해 보세요.
              <br />
              새로 참여한 사람은 자동으로 추가돼요.
            </p>
            <details>
              <summary>궁합 점수는 어떻게 나왔나요?</summary>
              <p>
                태어난 날의 오행과 음양을 비교하고, 이 모임의 두 사람에게만 정해지는 행운 점수를
                더했어요. 둘의 점수는 같아도 누구의 운세로 보느냐에 따라 풀이가 달라져요. 재미로 즐겨
                주세요.
              </p>
            </details>
          </>
        )}
      </div>
    </main>
  )
}

function Board(props: Controls & { refresh: () => void }) {
  const { state: s, act, busy } = props
  const [ask, confirm] = useState<'early' | 'end' | 'unpaired'>()
  const lobby = s.phase === 'lobby',
    matching = s.phase === 'matching',
    game = s.phase === 'game'
  const last = s.phase === 'result' && s.round === dilemmas.length
  const waiting = matching && s.pairs === 0
  const seconds = useSeconds(waiting ? s.fallbackAt : s.deadline)
  const allowSolo = waiting && !!s.fallbackAt && !seconds
  const early = game && s.votes < s.count && seconds > 0
  const blocked = (lobby && s.count < 2) || (waiting && !allowSolo)
  const label = lobby
    ? '궁합 매칭 시작'
    : allowSolo
      ? '짝 없이도 게임 진행'
      : matching
        ? '밸런스 게임 시작'
        : early
          ? '지금 결과 공개하기'
          : game
            ? '결과 공개하기'
            : last
              ? '이벤트 마치기'
              : '다음 질문'
  function proceed() {
    if (last) confirm('end')
    else if (early) confirm('early')
    else if (allowSolo) confirm('unpaired')
    else void act(lobby ? 'matching' : matching ? 'game' : game ? 'reveal' : 'next', { round: s.round })
  }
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
          {lobby && blocked && <p>두 명이 입장하면 시작할 수 있어요.</p>}
          {waiting && (
            <p>
              {allowSolo
                ? '보낸 신호는 그대로 두고 모두 투표할 수 있어요.'
                : '첫 번째 짝을 기다리고 있어요. ' + seconds + '초 후에는 짝 없이도 진행할 수 있어요.'}
            </p>
          )}
          <button className="primary" disabled={busy || blocked} onClick={proceed}>
            {lobby ? <Sparkles /> : matching ? <Gamepad2 /> : game ? <Trophy /> : null}
            {label}
            <ArrowRight size={20} />
          </button>
          <div className="ev-tools">
            <Backup code={s.code} disabled={busy} refresh={props.refresh} />
            {!last && (
              <button className="ev-close" disabled={busy} onClick={() => confirm('end')}>
                방 종료
              </button>
            )}
          </div>
        </div>
      </section>
      {ask === 'early' && (
        <Modal
          busy={busy}
          title="지금 투표를 마칠까요?"
          label="투표 마치고 결과 공개"
          cancel={() => confirm(undefined)}
          confirm={() => {
            confirm(undefined)
            void act('reveal', { round: s.round, early: true })
          }}
        >
          {s.count}명 중 {s.votes}명이 답했어요. 지금 공개하면 나머지 참가자는 이 질문에 답할 수 없어요.
        </Modal>
      )}
      {ask === 'unpaired' && (
        <Modal
          busy={busy}
          title="짝 없이도 진행할까요?"
          label="모두 함께 게임 시작"
          cancel={() => confirm(undefined)}
          confirm={() => {
            confirm(undefined)
            void act('game', { round: s.round, unpaired: true })
          }}
        >
          짝이 없는 사람도 투표하고 전체 결과를 볼 수 있어요. 주고받은 신호는 유지되며 게임 중에도 수락할
          수 있어요.
        </Modal>
      )}
      {ask === 'end' && (
        <Modal
          busy={busy}
          title="방을 종료할까요?"
          label="모두 종료하기"
          cancel={() => confirm(undefined)}
          confirm={() => {
            confirm(undefined)
            void act('end')
          }}
        >
          모두의 게임과 매칭이 끝나고 이 방의 대화는 다시 열 수 없어요. 연락처는 공유되지 않아요.
        </Modal>
      )}
    </div>
  )
}

type JoinField = 'nickname' | 'birthDate' | 'confirmed' | 'consent'

function Join({
  state: s,
  act,
  busy,
  me,
  conflict,
  joined,
}: Controls & { me: Mine; conflict: string; joined: (me: Mine) => void }) {
  const [shared, share] = useState(false)
  const [nickname, name] = useState(me.nickname)
  const [editing, edit] = useState(!!conflict)
  const [birthday, date] = useState('')
  const [eligible, verified] = useState(me.eligible)
  const [consent, confirm] = useState(false)
  const [checking, lock] = useState(false)
  const [invalid, problem] = useState(conflict)
  const [ageError, ageIssue] = useState('')
  const nick = useRef<HTMLInputElement>(null)
  const waiting = busy || checking
  function nickIssue(message: string) {
    problem(message)
    edit(true)
    requestAnimationFrame(() => nick.current?.focus())
  }
  async function submit() {
    if (waiting || !shared) return
    const alias = nickname.trim()
    if (!/^[가-힣ㄱ-ㅎㅏ-ㅣa-zA-Z0-9_ ]{1,10}$/.test(alias) || alias.replace(/\D/g, '').length >= 8)
      return nickIssue('닉네임은 연락처 없이 한글, 영문, 숫자, 밑줄로 적어 주세요.')
    if (!eligible) {
      const error = me.canConfirmAge ? '' : checkBirthday(birthday, true)
      if (error || !consent) return ageIssue(error || '만 14세 이상인지 확인해 주세요.')
      lock(true)
      try {
        await api('profiles/' + me.id + '/verify-age', {
          birthDate: me.canConfirmAge
            ? undefined
            : birthday.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3'),
          confirmed: true,
        })
        date('')
        verified(true)
      } catch (e) {
        ageIssue(issue(e))
        return
      } finally {
        lock(false)
      }
    }
    joined(me)
    await act('joinProfile', { nickname: alias, profileId: me.id, consent: shared }, (field, msg) => {
      if (field === 'nickname') nickIssue(msg)
      else ageIssue(msg)
    })
  }
  return (
    <form
      className="join-with-card form-card"
      id="join-with-card"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <div className="join-title">
        <UsersRound size={18} /> 우리 모임 <span>{s.code}</span>
      </div>
      {!editing ? (
        <div className="join-as">
          <span>
            명찰 닉네임이 <b>{nickname}</b> 맞나요?
          </span>
          <button
            type="button"
            disabled={waiting}
            onClick={() => {
              edit(true)
              requestAnimationFrame(() => nick.current?.select())
            }}
          >
            이름 변경
          </button>
        </div>
      ) : (
        <>
          <div className="nick-row">
            <label htmlFor="room-alias">명찰 닉네임</label>
            <small>중복이면 이름 뒤에 숫자를 붙여 주세요.</small>
          </div>
          <input
            ref={nick}
            id="room-alias"
            value={nickname}
            maxLength={10}
            autoComplete="off"
            required
            aria-invalid={!!invalid}
            aria-describedby="alias-error"
            disabled={checking}
            onChange={(e) => {
              name(e.target.value)
              problem('')
            }}
          />
          <span id="alias-error" role="alert" className="form-error">
            {invalid}
          </span>
        </>
      )}
      {!eligible && (
        <>
          {!me.canConfirmAge && (
            <>
              <p className="entry-note">
                아직 나이를 확인하지 않은 운세예요. 생년월일을 저장하지 않아 한 번만 다시 확인해요.
              </p>
              <label>
                생년월일 <small>양력 8자리</small>
                <input
                  inputMode="numeric"
                  autoComplete="bday"
                  value={displayDate(birthday)}
                  placeholder="예) 2000. 12. 25"
                  required
                  onChange={(e) => {
                    date(e.target.value.replace(/\D/g, '').slice(0, 8))
                    ageIssue('')
                  }}
                />
              </label>
            </>
          )}
          <label className="consent">
            <input
              type="checkbox"
              required
              checked={consent}
              onChange={(e) => {
                confirm(e.target.checked)
                ageIssue('')
              }}
            />
            <span>만 14세 이상이에요</span>
          </label>
        </>
      )}
      {ageError && (
        <p className="form-error" role="alert">
          {ageError}
        </p>
      )}
      <RoomConsent checked={shared} onChange={share} />
      <button type="submit" className="primary" disabled={waiting || !shared}>
        {waiting ? '확인 중…' : '이 운세로 모임에 참여하기'}
        <ArrowRight size={18} />
      </button>
    </form>
  )
}

function Candidates({ m, act, busy }: { m: Member; act: Action; busy: boolean }) {
  const people = [...m.people].sort(
    (a, b) => Number(m.incoming.includes(b.id)) - Number(m.incoming.includes(a.id)) || b.score - a.score,
  )
  return (
    <section className="ev-candidates">
      <h2>{m.incoming.length ? '내게 온 신호 ' + m.incoming.length + '개' : '나와 잘 맞는 사람'}</h2>
      <p>궁합이 높은 순서예요. 한 사람을 수락하면 피드와 다른 방의 대기 신호도 정리돼요.</p>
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
  const [screen, open] = useState<'game' | 'chat' | 'course'>(() => {
    if (!match || typeof window === 'undefined') return 'game'
    return location.hash === '#chat' ? 'chat' : location.hash === '#course' ? 'course' : 'game'
  })
  useEffect(() => {
    if (location.hash === '#chat' || location.hash === '#course')
      history.replaceState(history.state, '', location.pathname)
  }, [])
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
        go={(target) =>
          target === '/rooms'
            ? location.assign('/rooms')
            : open(target.startsWith('/match/') ? 'course' : 'game')
        }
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
            {match ? (
              <Together m={m} open={open} />
            ) : m.busyElsewhere ? (
              <a href="/rooms" className="join-bridge">
                <MessageCircle size={20} />
                <span>
                  <b>이미 대화 중인 짝이 있어요</b>
                  <small>매칭은 한 번에 한 명만 가능해요. 투표는 함께할 수 있어요.</small>
                </span>
                <ChevronRight size={18} />
              </a>
            ) : (
              <Candidates m={m} busy={busy} act={act} />
            )}
          </>
        )}
        <nav className="event-links" aria-label="나의 산타">
          <a href="/result">
            <Heart size={16} />내 운세
          </a>
          <a href="/rooms">
            <MessageCircle size={16} />
            나의 채팅방
          </a>
        </nav>
      </div>
    </>
  )
}

export function EventRoom({ code, host }: { code: string; host: boolean }) {
  const path = 'event/' + code + (host ? '?host=1' : '')
  const own = useRef<Mine | null>(null)
  const [conflict, setConflict] = useState('')
  const [state, set] = useState<EventState | null>(null)
  const [error, fail] = useState(''),
    [stale, connection] = useState(false)
  const [busy, lock] = useState(false)
  const working = useRef(false),
    reading = useRef(false),
    queued = useRef(0),
    seq = useRef(0)
  const blocked = useRef(false)
  const latest = useRef<EventState | null>(null)
  const offset = useRef(Infinity)
  const accept = useCallback((result: EventState | EventSummary) => {
    const current = latest.current
    const diff = Date.now() - result.serverNow
    // Keep the lowest observed delivery delay so a slower reply cannot extend a round.
    offset.current = Math.min(offset.current, diff)
    const time = (when: number | null) => (when === null ? null : when + offset.current)
    const timing = { deadline: time(result.deadline), fallbackAt: time(result.fallbackAt) }
    let next: EventState
    if ('partial' in result) {
      if (
        !current?.member ||
        !result.member ||
        current.phase === 'lobby' ||
        current.pairs !== result.pairs ||
        current.count !== result.count
      ) {
        queued.current = 2
        return
      }
      const { partial, member, ...fields } = result
      next = {
        ...current,
        ...fields,
        ...timing,
        totals: result.totals,
        member: { ...current.member, vote: member.vote, partnerVote: member.partnerVote },
      }
    } else next = { ...result, ...timing }
    latest.current = next
    set(next)
    connection(false)
  }, [])
  const denied = useCallback(
    (e: unknown) => {
      if (!(e instanceof RequestError) || ![401, 403, 404].includes(e.status)) return false
      blocked.current = true
      latest.current = null
      set(null)
      if (host && e.status === 403) {
        try {
          if (localStorage.getItem('santa-last-host') === code)
            localStorage.removeItem('santa-last-host')
        } catch {}
      }
      fail(issue(e))
      return true
    },
    [code, host],
  )
  // At most one read in flight. A later full snapshot takes priority over a vote-only update.
  const read = useCallback(
    async (level: number) => {
      if (blocked.current || latest.current?.phase === 'ended') return
      if (working.current || reading.current) {
        queued.current = Math.max(queued.current, level)
        return
      }
      reading.current = true
      const request = ++seq.current
      const summary =
        !recommendationsOnly &&
        level === 1 &&
        !host &&
        latest.current?.member &&
        latest.current.phase !== 'lobby'
      try {
        if (recommendationsOnly && level === 1 && !host && latest.current?.member) {
          const network = await api<Network>(path + '?network=1')
          const current = latest.current
          if (request === seq.current && current?.member) {
            // 방 알림보다 개인 알림이 먼저 도착한 경우 상대 닉네임도 가져온다.
            if (
              network.signals.some((s) => !current.member?.people.some((p) => p.id === s.peer)) ||
              JSON.stringify(current.member.network?.blocked) !== JSON.stringify(network.blocked)
            )
              queued.current = 2
            else {
              const next = { ...current, member: { ...current.member, network } }
              latest.current = next
              set(next)
              connection(false)
            }
          }
          return
        }
        const result = await api<EventState | EventSummary>(path + (summary ? '?summary=1' : ''))
        if (request === seq.current) accept(result)
      } catch (e) {
        if (request === seq.current) {
          if (recommendationsOnly && level === 1) queued.current = 2
          else if (!denied(e)) connection(true)
        }
      } finally {
        reading.current = false
        const next = queued.current
        queued.current = 0
        if (next) void read(next)
      }
    },
    [path, host, accept, denied],
  )
  const refresh = useCallback(() => {
    void read(2)
  }, [read])
  const roundUpdate = useCallback(() => {
    void read(1)
  }, [read])
  const ended = state?.phase === 'ended'
  const online = useMailboxSocket(
    ended ? undefined : state?.realtime,
    refresh,
    recommendationsOnly ? undefined : roundUpdate,
    recommendationsOnly
      ? { privateTopic: state?.member?.network?.realtime?.topic, notify: roundUpdate }
      : undefined,
  )
  useEffect(() => {
    if (ended) return
    const update = () => {
      if (!document.hidden) refresh()
    }
    if (!latest.current && !reading.current) update()
    document.addEventListener('visibilitychange', update)
    window.addEventListener('online', update)
    window.addEventListener('pageshow', update)
    return () => {
      document.removeEventListener('visibilitychange', update)
      window.removeEventListener('online', update)
      window.removeEventListener('pageshow', update)
    }
  }, [refresh, ended])
  const active = !!state?.member || !!state?.host
  useEffect(() => {
    if (ended || (!active && !stale)) return
    let checks = 0
    const interval = setInterval(
      () => {
        if (document.hidden) return
        const live = latest.current
        const playing = live?.phase === 'game' || live?.phase === 'result'
        if (!online || stale || !playing || ++checks % 4 === 0) refresh()
        else roundUpdate()
      },
      online && !stale ? (recommendationsOnly ? 24000 : 9000) : 4000,
    )
    return () => clearInterval(interval)
  }, [active, refresh, roundUpdate, ended, online, stale])
  const act: Action = async (action, data = {}, fieldError, done) => {
    if (working.current || blocked.current) return
    working.current = true
    seq.current++
    lock(true)
    fail('')
    try {
      const result = await api<EventState | EventSummary>(path, { ...data, action })
      accept(result)
      done?.()
    } catch (e) {
      if (
        e instanceof RequestError &&
        fieldError &&
        e.field &&
        ['nickname', 'birthDate', 'confirmed', 'consent'].includes(e.field)
      ) {
        fieldError(e.field as JoinField, issue(e))
      } else if (!host || !denied(e)) {
        fail(issue(e))
        queued.current = 2
      }
    } finally {
      working.current = false
      lock(false)
      const next = queued.current
      queued.current = 0
      if (next) void read(next)
    }
  }
  const controls = state ? { state, busy, act } : null
  if (!state || !controls)
    return (
      <main className="ev ev-mobile ev-loading">
        <Art name="laptop" />
        <h2>{error || (stale ? '연결을 기다리는 중이에요' : '모임을 여는 중이에요')}</h2>
        {(error || stale) && (
          <>
            <button
              className="secondary"
              onClick={() => {
                blocked.current = false
                fail('')
                refresh()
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
          {state.count}명이 함께한 모임이 끝났어요.
          <br />
          궁합 목록과 이 모임의 대화는 닫혔어요. 내 운세는 계속 볼 수 있어요.
        </p>
        <a className="primary" href={host ? '/event' : '/result'}>
          {host ? '모임 시작 화면' : '내 신년운세 보기'}
        </a>
      </main>
    )
  return (
    <div className={'ev ' + (host ? 'ev-host' : 'ev-mobile')}>
      {host && state.host ? (
        <>
          <div className="ev-top">
            <Mark />
            <span>
              <i className={online ? 'online' : ''} />
              {recommendationsOnly ? '우리 모임' : stages[state.phase]} · 주최자 화면
            </span>
          </div>
          {recommendationsOnly ? (
            <GatheringBoard {...controls} refresh={refresh} />
          ) : (
            <Board key={state.phase + state.round} {...controls} refresh={refresh} />
          )}
        </>
      ) : !state.member ? (
        <App
          eventCode={code}
          onEventReady={async (profile) => {
            own.current = profile
            await act(
              'joinProfile',
              { profileId: profile.id, nickname: profile.nickname, consent: true },
              (field, msg) => (field === 'nickname' ? setConflict(msg) : fail(msg)),
            )
          }}
          renderJoin={(profile) => (
            <Join
              key={profile.id}
              {...controls}
              me={profile}
              conflict={conflict}
              joined={(p) => {
                own.current = p
              }}
            />
          )}
        />
      ) : recommendationsOnly ? (
        <NetworkRoom
          member={state.member}
          code={code}
          online={online}
          act={act}
          busy={busy}
          profile={own.current}
          refresh={refresh}
          sync={roundUpdate}
        />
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
    </div>
  )
}
