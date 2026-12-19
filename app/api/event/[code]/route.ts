import { createHash, createHmac, randomBytes, randomInt } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { pair, type Entry, type Profile } from '@/lib/domain'
import { createBody, localCourse, localReading } from '@/lib/fortune'
import { recommendationsOnly, type EventChat, type EventState, type Network } from '@/lib/event'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const sha = (value: string) => createHash('sha256').update(value).digest('hex')
const secret = () => randomBytes(32).toString('hex')
const networkWrites = ['wave', 'answer', 'demoPass', 'mute', 'block', 'closeThread', 'say']
const messageBody = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .refine((s) => !s.includes('\u0000'))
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
  createBody.pick({ nickname: true }).extend({
    action: z.literal('joinProfile'),
    profileId: z.uuid(),
    consent: z.literal(true),
  }),
  z.object({ action: z.literal('wave'), target: z.uuid() }),
  z.object({ action: z.literal('answer'), signalId: z.uuid(), accept: z.boolean() }),
  z.strictObject({ action: z.literal('demoPass'), signalId: z.uuid(), simulated: z.literal(true) }),
  z.object({ action: z.literal('mute'), enabled: z.boolean() }),
  z.object({ action: z.literal('block'), target: z.uuid(), blocked: z.boolean() }),
  z.object({ action: z.literal('closeThread'), signalId: z.uuid() }),
  z.object({ action: z.literal('say'), signalId: z.uuid(), body: messageBody, clientId: z.uuid() }),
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
    body: messageBody,
  }),
])

type JoinField = 'nickname' | 'birthDate' | 'confirmed' | 'consent'
const errors: Record<string, [number, string, JoinField?]> = {
  no_room: [404, '행사 코드를 다시 확인해 줘.'],
  host_only: [403, '현재 주최자 기기에서만 진행할 수 있어.'],
  invalid_backup: [403, '백업이 올바르지 않거나 이미 사용됐어. 최신 백업을 확인해 줘.'],
  ended: [409, '이미 끝난 행사야.'],
  recommendations_only: [403, '이 모임에서 사용할 수 없는 기능이야.'],
  consent_required: [400, '모임에 내 카드를 등록하려면 동의가 필요해.', 'consent'],
  signals_off: [409, '지금은 상대방이 신호를 받지 않아.'],
  signal_exists: [409, '이 모임에서 이미 신호를 주고받은 상대야.'],
  wrong_party: [403, '이 신호에 대해 요청할 권한이 없어.'],
  signal_handled: [409, '신호 상태가 달라졌어. 다시 확인해 줘.'],
  simulation_only: [400, '결제 체험에는 실제 결제 정보가 필요하지 않아.'],
  key_reused: [409, '이미 다른 메시지에 사용한 전송 번호야.'],
  stale_round: [409, '라운드가 바뀌었어. 현재 질문을 확인해 줘.'],
  need_people: [409, '두 명 이상 모이면 매칭을 시작할 수 있어.'],
  need_pair: [409, '한 쌍이 매칭되면 시작해 줘. 30초가 지나면 짝 없이 시작할 수도 있어.'],
  wait_for_votes: [409, '아직 투표 중이야. 먼저 공개하려면 조기 마감을 선택해 줘.'],
  time_up: [409, '이번 라운드의 투표 시간이 끝났어.'],
  wrong_phase: [409, '지금은 이 동작을 할 수 없어. 현재 단계를 확인해 줘.'],
  join_first: [403, '먼저 행사에 참가해 줘.'],
  profile_needed: [401, '먼저 내 운세 카드를 만든 뒤 다시 들어와 줘.'],
  profile_changed: [409, '운세 카드가 바뀌었어. 현재 카드를 확인하고 다시 참가해 줘.'],
  age_required: [403, '만 14세 이상 확인 후 참가할 수 있어.', 'confirmed'],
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
      if (
        parts.length !== 3 ||
        JSON.parse(Buffer.from(parts[1], 'base64url').toString()).role !== 'anon'
      )
        return
    } catch {
      return
    }
  }
  return { url, key, topic }
}

type Card = Pick<Profile, 'id' | 'nickname' | 'animal' | 'element' | 'yin' | 'tarot'>
type PrivateState = Omit<Network, 'realtime'> & { topic: string }

function network({ enabled, blocked, signals, topic }: PrivateState): Network {
  return { enabled, blocked, signals, realtime: socketConfig(topic) }
}

type Snapshot = Omit<EventState, 'member' | 'realtime'> & {
  topic?: string
  member?: {
    me: Card
    people: Card[]
    incoming: string[]
    sent: string[]
    network?: PrivateState
    busyElsewhere?: boolean
    vote?: 0 | 1
    partnerVote?: 0 | 1
    match?: { id: string; other: Card; first: boolean }
  }
}

function profile(card: Card): Profile {
  // 행사 안에서 보이는 카드일 뿐 일반 피드 공개·신호 동의를 의미하지 않는다.
  const p = { ...card, is_seed: false, is_shared: false, allow_signal: false, headline: '' }
  p.headline = localReading(p).headline
  return p
}

function state({ topic, member, ...summary }: Snapshot): EventState {
  const result: EventState = recommendationsOnly
    ? {
        code: summary.code,
        phase: summary.phase,
        count: summary.count,
        serverNow: summary.serverNow,
        round: 0,
        pairs: 0,
        votes: 0,
        deadline: null,
        fallbackAt: null,
        host: summary.host,
        realtime: socketConfig(topic),
      }
    : { ...summary, realtime: socketConfig(topic) }
  if (!member || (recommendationsOnly && (summary.host || summary.phase === 'ended'))) return result
  const me = profile(member.me)
  const asEntry = (card: Card): Entry => {
    const other = profile(card)
    return { ...other, ...pair(me, other) }
  }
  if (recommendationsOnly) {
    const people = member.people
      .map((card) => ({
        id: card.id,
        nickname: card.nickname,
        animal: card.animal,
        element: card.element,
        ...pair(me, card),
      }))
      .sort((a, b) => b.score - a.score)
    result.member = {
      me: { ...me, ai_result: { ...localReading(me), fallback: true }, eligible: true },
      people,
      incoming: [],
      sent: [],
      network: member.network ? network(member.network) : undefined,
    }
    return result
  }
  const { match, people, network: privateState, ...personal } = member
  result.member = { ...personal, me, people: people.map(asEntry) }
  if (privateState) result.member.network = network(privateState)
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
    if (recommendationsOnly && (query.has('chat') || query.has('summary')))
      fail(errors.recommendations_only[1], 403)
    if (
      (query.has('thread') || query.has('network')) &&
      (!recommendationsOnly || post || host || (query.has('thread') && query.has('network')))
    )
      fail(errors.no_chat[1], 403)
    if (post) {
      if (req.headers.get('x-santa') !== '1' || req.headers.get('sec-fetch-site') === 'cross-site')
        fail('접속 경로를 확인해 줘.', 403)
      if (Number(req.headers.get('content-length')) > 4096) fail('입력이 너무 길어.')
    }
    const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    if (code === 'ROOMS' && !post) {
      const sessions: Record<string, string> = {}
      for (const { name, value } of req.cookies.getAll()) {
        const room = /^santa_event_([A-Z0-9]{8})$/.exec(name)
        if (room && /^[0-9a-f]{64}$/.test(value)) sessions[room[1]] = sha(value)
      }
      if (!Object.keys(sessions).length) return NextResponse.json({ rooms: [] })
      const { data, error } = await db.rpc(
        recommendationsOnly ? 'event_network_rooms' : 'event_room_list',
        {
          p_sessions: sessions,
        },
      )
      if (error) fail('참가한 방을 불러오지 못했어. 잠시 뒤 다시 확인해 줘.', 503)
      const rooms = recommendationsOnly
        ? data.map(({ code, phase }: Pick<EventState, 'code' | 'phase'>) => ({ code, phase }))
        : data
      return NextResponse.json({ rooms })
    }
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
      if (
        recommendationsOnly &&
        !['joinProfile', 'end', 'backup', 'restore', ...networkWrites].includes(input?.action)
      )
        fail(errors.recommendations_only[1], 403)
      if (networkWrites.includes(input?.action) && (host || !recommendationsOnly))
        fail(errors.wrong_party[1], 403)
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
        if (input?.action === 'join')
          fail('행사 참가 방식이 바뀌었어. 새로고침 후 내 운세로 참가해 줘.', 409)
        const parsed = memberActions.safeParse(input)
        if (!parsed.success) {
          if (input?.action === 'joinProfile') {
            if (input.consent !== true) fail(errors.consent_required[1], 400, 'consent')
            if (parsed.error.issues.some((issue) => issue.path[0] === 'nickname'))
              fail('닉네임은 한글, 영문, 숫자, 띄어쓰기, 밑줄로 1~10자까지 가능해.', 400, 'nickname')
            fail(errors.profile_changed[1], 409)
          }
          if (input?.action === 'demoPass') fail(errors.simulation_only[1])
          if (input?.action === 'say' && parsed.error.issues.some((issue) => issue.path[0] === 'body'))
            fail('메시지는 1~500자로 보내 줘.')
          fail('요청 내용을 확인해 줘.')
        }
        const command = parsed.data
        action = command.action
        if (command.action === 'joinProfile') {
          const token = cookie(req, 'santa_session')
          if (!token) fail(errors.profile_needed[1], 401)
          if (command.nickname.replace(/\D/g, '').length >= 8)
            fail('닉네임에 연락처를 쓰지 말아 줘.', 400, 'nickname')
          data = {
            profileId: command.profileId,
            profileHash: sha(token),
            nickname: command.nickname,
            consent: command.consent,
          }
          // 첫 입장 요청이 겹쳐도 같은 운세의 두 응답에 동일한 모임 쿠키를 준다.
          session ??= createHmac('sha256', token).update('event-session-v1/' + code).digest('hex')
        } else {
          data = command
        }
      }
    } else if (query.has('thread')) {
      const thread = z.uuid().safeParse(query.get('thread'))
      if (!thread.success) fail(errors.no_chat[1], 403)
      action = 'thread'
      data = { signalId: thread.data }
    } else if (query.get('network') === '1') {
      action = 'network'
    } else if (query.has('chat')) {
      const matchId = query.get('chat')
      if (host || !z.uuid().safeParse(matchId).success) fail(errors.no_chat[1], 403)
      action = 'chat'
      data = { matchId }
    } else if (!host && query.get('summary') === '1') {
      action = 'summary'
    }
    if (host && !owner && action !== 'restore') fail(errors.host_only[1], 403)
    const result = await db.rpc(recommendationsOnly ? 'event_network_action' : 'event_action', {
      p_code: code,
      p_action: action,
      p_host: owner ? sha(owner) : null,
      p_session: session ? sha(session) : null,
      // 클라이언트가 본문으로 보낸 플래그는 사용하지 않는다.
      p_data: recommendationsOnly ? { ...data, recommendationsOnly: true } : data,
    })
    if (result.error) {
      if (result.error.code === '23505') fail(errors.taken[1], 409)
      const known = errors[result.error.message]
      if (known) fail(known[1], known[0], known[2])
      fail('행사 소식을 불러오지 못했어. 잠시 후 다시 확인해 줘.', 503)
    }
    // 상대 구독 주소는 서버 메타데이터다. 응답 본문이나 브로드캐스트에 넣지 않는다.
    const { _notify, ...payload } = result.data
    if (post) {
      const topics: string[] = recommendationsOnly
        ? action === 'end' || action === 'restore'
          ? [payload.topic]
          : (_notify ?? [])
        : payload.topic
          ? [payload.topic]
          : []
      const event =
        action === 'block'
          ? 'roster'
          : ['vote', 'game', 'next', 'reveal'].includes(action)
            ? 'round'
            : 'refresh'
      // 커밋된 요청은 알림 실패로 중복 실행하지 않는다. 알림에는 빈 객체만 전달한다.
      await Promise.allSettled(
        topics
          .filter(Boolean)
          .map(async (topic) => db.channel(topic).httpSend(event, {}, { timeout: 1500 })),
      )
    }
    if (action === 'backup' && issued)
      return NextResponse.json(
        { code, token: issued },
        { headers: { 'Cache-Control': 'private, no-store' } },
      )
    if (action === 'restore' && issued)
      return issue(NextResponse.json({ code }), 'santa_host_' + code, issued)
    if (action === 'network') return NextResponse.json(network(payload))
    if (action === 'message' || action === 'chat' || action === 'thread' || action === 'say')
      return NextResponse.json<EventChat>({ messages: payload.messages })
    if (!recommendationsOnly && payload.partial) {
      const { topic, ...summary } = payload
      return NextResponse.json(summary)
    }
    const res = NextResponse.json(state(payload))
    return action === 'joinProfile' && session ? issue(res, memberName, session) : res
  } catch (error) {
    if (error instanceof Response) return error
    return NextResponse.json({ error: '행사 진행 중 연결이 끊겼어. 다시 시도해 줘.' }, { status: 500 })
  }
}
export { route as GET, route as POST }
