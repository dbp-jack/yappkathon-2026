import { createHash, randomBytes, randomInt } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { pair, type Entry, type Profile } from '@/lib/domain'
import { calculate, createBody, localCourse, localReading } from '@/lib/fortune'
import type { EventChat, EventState } from '@/lib/event'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const sha = (value: string) => createHash('sha256').update(value).digest('hex')
const secret = () => randomBytes(32).toString('hex')
const hostActions = z.discriminatedUnion('action', [
  z.object({
    action: z.enum(['matching', 'game', 'reveal', 'next', 'end']),
    round: z.number().int().min(0).max(5).optional(),
    early: z.boolean().optional(),
    unpaired: z.boolean().optional(),
  }),
  z.object({ action: z.literal('backup') }),
  z.object({ action: z.literal('restore'), token: z.string().regex(/^[0-9a-f]{64}$/) }),
])
const memberActions = z.discriminatedUnion('action', [
  createBody.pick({ nickname: true, birthDate: true }).extend({
    action: z.literal('join'),
    confirmed: z.literal(true),
  }),
  z.object({ action: z.enum(['invite', 'accept', 'cancel', 'decline']), target: z.uuid() }),
  z.object({
    action: z.literal('vote'),
    round: z.number().int().min(1).max(5),
    choice: z.union([z.literal(0), z.literal(1)]),
    summary: z.boolean().optional(),
  }),
  z.object({ action: z.literal('leave'), matchId: z.uuid() }),
  z.object({
    action: z.literal('message'),
    matchId: z.uuid(),
    body: z.string().trim().min(1).max(500).refine((s) => !s.includes('\u0000')),
  }),
])

type JoinField = 'nickname' | 'birthDate' | 'confirmed'
const errors: Record<string, [number, string, JoinField?]> = {
  no_room: [404, '행사 코드를 다시 확인해 줘.'],
  host_only: [403, '현재 주최자 기기에서만 진행할 수 있어.'],
  invalid_backup: [403, '백업이 올바르지 않거나 이미 사용됐어. 최신 백업을 확인해 줘.'],
  ended: [409, '이미 끝난 행사야.'],
  stale_round: [409, '라운드가 바뀌었어. 현재 질문을 확인해 줘.'],
  need_people: [409, '두 명 이상 모이면 매칭을 시작할 수 있어.'],
  need_pair: [409, '한 쌍이 매칭되면 시작해 줘. 30초가 지나면 짝 없이 시작할 수도 있어.'],
  wait_for_votes: [409, '아직 투표 중이야. 먼저 공개하려면 조기 마감을 선택해 줘.'],
  time_up: [409, '이번 라운드의 투표 시간이 끝났어.'],
  wrong_phase: [409, '지금은 이 동작을 할 수 없어. 현재 단계를 확인해 줘.'],
  join_first: [403, '먼저 행사에 참가해 줘.'],
  name_taken: [409, '이미 사용 중인 닉네임이야. 다른 이름을 골라 줘.', 'nickname'],
  no_target: [404, '이 방의 다른 참가자를 골라 줘.'],
  taken: [409, '이미 매칭된 사람이 있어. 다시 확인해 줘.'],
  duplicate_invite: [409, '이미 주고받은 초대가 있어.'],
  no_invite: [409, '이미 처리되었거나 취소된 초대야.'],
  already_voted: [409, '이번 라운드는 이미 투표했어.'],
  no_chat: [403, '종료되었거나 참여할 수 없는 대화야.'],
  too_fast: [429, '잠깐 쉬었다가 다시 보내 줘.'],
}

function fail(message: string, status = 400, field?: JoinField): never {
  throw NextResponse.json({ error: message, field }, { status })
}

function invalidJoin(field: PropertyKey | undefined): never {
  if (field === 'confirmed') fail('만 14세 이상인지 확인해 줘.', 400, 'confirmed')
  if (field === 'birthDate')
    fail('1900년부터 오늘까지 실제 양력 생년월일을 입력해 줘.', 400, 'birthDate')
  fail('닉네임은 한글, 영문, 숫자, 띄어쓰기, 밑줄로 1~10자까지 가능해.', 400, 'nickname')
}

function cookie(req: NextRequest, name: string) {
  const token = req.cookies.get(name)?.value
  return token && /^[0-9a-f]{64}$/.test(token) ? token : undefined
}

function issue(response: NextResponse, name: string, token: string) {
  response.cookies.set(name, token, {
    path: '/api/event',
    maxAge: 7 * 86400,
    httpOnly: true,
    secure: !!process.env.VERCEL,
    sameSite: 'lax',
  })
  return response
}

function socketConfig(topic?: string) {
  const key = process.env.SUPABASE_PUBLISHABLE_KEY?.trim()
  const url = process.env.SUPABASE_URL
  if (!url || !topic || !key || key === process.env.SUPABASE_SERVICE_ROLE_KEY) return
  if (!key.startsWith('sb_publishable_')) {
    try {
      const parts = key.split('.')
      if (parts.length !== 3 || JSON.parse(Buffer.from(parts[1], 'base64url').toString()).role !== 'anon')
        return
    } catch {
      return
    }
  }
  return { url, key, topic }
}

type Card = Pick<Profile, 'id' | 'nickname' | 'animal' | 'element' | 'yin' | 'tarot'>
type Snapshot = Omit<EventState, 'member' | 'realtime'> & {
  topic?: string
  member?: {
    me: Card
    people: Card[]
    incoming: string[]
    sent: string[]
    vote?: 0 | 1
    partnerVote?: 0 | 1
    match?: { id: string; other: Card; first: boolean }
  }
}

function profile(card: Card): Profile {
  const p = { ...card, is_seed: false, is_shared: true, allow_signal: true, headline: '' }
  p.headline = localReading(p).headline
  return p
}

function state({ topic, member, ...summary }: Snapshot): EventState {
  const result: EventState = { ...summary, realtime: socketConfig(topic) }
  if (!member) return result
  const me = profile(member.me)
  const asEntry = (card: Card): Entry => {
    const other = profile(card)
    return { ...other, ...pair(me, other) }
  }
  const { match, people, ...personal } = member
  result.member = { ...personal, me, people: people.map(asEntry) }
  if (match) {
    const other = asEntry(match.other)
    const course = match.first ? localCourse(me, other) : localCourse(other, me)
    result.member.match = { id: match.id, other, course: { ...course, fallback: true } }
  }
  return result
}

async function route(req: NextRequest) {
  try {
    const code = req.nextUrl.pathname.split('/')[3]?.toUpperCase() ?? ''
    const post = req.method === 'POST'
    const query = req.nextUrl.searchParams
    const host = query.get('host') === '1'
    if (post) {
      if (req.headers.get('x-santa') !== '1' || req.headers.get('sec-fetch-site') === 'cross-site')
        fail('접속 경로를 확인해 줘.', 403)
      if (Number(req.headers.get('content-length')) > 4096) fail('입력이 너무 길어.')
    }
    const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    if (code === 'CREATE' && post) {
      const token = secret()
      for (let attempt = 0; attempt < 3; attempt++) {
        const room = Array.from({ length: 8 }, () => alphabet[randomInt(alphabet.length)]).join('')
        const { error } = await db.from('event_rooms').insert({ code: room, host_hash: sha(token) })
        if (!error) return issue(NextResponse.json({ code: room }), 'santa_host_' + room, token)
        if (error.code !== '23505') break
      }
      fail('방을 열지 못했어. 잠시 후 다시 시도해 줘.', 503)
    }

    if (!/^[A-Z0-9]{8}$/.test(code)) fail('8자리 행사 코드를 확인해 줘.', 404)
    const owner = host ? cookie(req, 'santa_host_' + code) : undefined
    const memberName = 'santa_event_' + code
    let session = host ? undefined : cookie(req, memberName)
    let action = host ? 'host' : 'state'
    let data: Record<string, unknown> = {}
    let issued: string | undefined

    if (post) {
      const input = await req.json().catch(() => null)
      if (host) {
        const parsed = hostActions.safeParse(input)
        if (!parsed.success) {
          if (input?.action === 'restore') fail(errors.invalid_backup[1], 403)
          fail('진행 단계와 라운드를 확인해 줘.')
        }
        const command = parsed.data
        action = command.action
        if (command.action === 'backup') {
          issued = secret()
          data = { backup_hash: sha(issued) }
        } else if (command.action === 'restore') {
          issued = secret()
          data = { backup_hash: sha(command.token), host_hash: sha(issued) }
        } else {
          data = { round: command.round, early: command.early, unpaired: command.unpaired }
        }
      } else {
        if (hostActions.safeParse(input).success) fail(errors.host_only[1], 403)
        const parsed = memberActions.safeParse(input)
        if (!parsed.success) {
          if (input?.action === 'join') invalidJoin(parsed.error.issues[0]?.path[0])
          fail('요청 내용을 확인해 줘.')
        }
        const command = parsed.data
        action = command.action
        if (command.action === 'join') {
          if (command.nickname.replace(/\D/g, '').length >= 8)
            fail('닉네임에 연락처를 쓰지 말아 줘.', 400, 'nickname')
          let v: ReturnType<typeof calculate>
          try {
            v = calculate({ ...command, birthHour: null, choice: 0 })
          } catch {
            invalidJoin('birthDate')
          }
          if (!v.eligible) fail('만 14세 이상만 행사에 참여할 수 있어.', 403, 'birthDate')
          // 생년월일은 이 요청에서만 사용하고 DB에는 계산된 값만 전달한다.
          data = { nickname: v.nickname, animal: v.animal, element: v.element, yin: v.yin, tarot: v.tarot }
          session ??= secret()
        } else {
          data = command
        }
      }
    } else if (query.has('chat')) {
      const matchId = query.get('chat')
      if (host || !z.uuid().safeParse(matchId).success) fail(errors.no_chat[1], 403)
      action = 'chat'
      data = { matchId }
    } else if (!host && query.get('summary') === '1') {
      action = 'summary'
    }
    if (host && !owner && action !== 'restore') fail(errors.host_only[1], 403)
    const result = await db.rpc('event_action', {
      p_code: code,
      p_action: action,
      p_host: owner ? sha(owner) : null,
      p_session: session ? sha(session) : null,
      p_data: data,
    })
    if (result.error) {
      const known = errors[result.error.message]
      if (known) fail(known[1], known[0], known[2])
      fail('행사 소식을 불러오지 못했어. 잠시 후 다시 확인해 줘.', 503)
    }
    const payload = result.data
    if (post && payload.topic) {
      // DB 커밋 후 한 번만 전송한다. 투표 갱신 때는 후보 목록을 다시 계산하지 않는다.
      const event = ['vote', 'game', 'next', 'reveal'].includes(action) ? 'round' : 'refresh'
      try {
        await db.channel(payload.topic).httpSend(event, {}, { timeout: 1500 })
      } catch {
        // 이미 커밋된 요청은 브라우저가 재전송하지 않도록 그대로 성공 처리한다.
      }
    }
    if (action === 'backup' && issued)
      return NextResponse.json({ code, token: issued }, { headers: { 'Cache-Control': 'private, no-store' } })
    if (action === 'restore' && issued)
      return issue(NextResponse.json({ code }), 'santa_host_' + code, issued)
    if (action === 'message' || action === 'chat')
      return NextResponse.json<EventChat>({ messages: payload.messages })
    if (payload.partial) {
      const { topic, ...summary } = payload
      return NextResponse.json(summary)
    }
    const res = NextResponse.json(state(payload))
    return action === 'join' && session ? issue(res, memberName, session) : res
  } catch (error) {
    if (error instanceof Response) return error
    return NextResponse.json({ error: '행사 진행 중 연결이 끊겼어. 다시 시도해 줘.' }, { status: 500 })
  }
}
export { route as GET, route as POST }
