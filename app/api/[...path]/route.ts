import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { createHash, createHmac, randomBytes } from 'node:crypto'
import { z } from 'zod'
import { personal, compatibility, couple } from '@/lib/ai'
import { calculate, createBody, localReading } from '@/lib/fortune'
import { pair, type Profile, type Mine, type Signal } from '@/lib/domain'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 30
const fields = 'id,nickname,animal,element,yin,tarot,is_seed,is_shared,allow_signal,ai_result'
const hash = (s: string) => createHash('sha256').update(s).digest('hex')
const json = (v: unknown) => NextResponse.json(v)
function fail(message: string, status = 400): never {
  throw NextResponse.json({ error: message }, { status })
}
function check<T>(r: { data: T; error: unknown }): T {
  if (r.error) fail('우체국이 잠시 바빠요. 다시 시도해 주세요.', 503)
  return r.data
}
function card(p: Mine): Profile {
  const { id, nickname, animal, element, yin, tarot, is_seed, is_shared, allow_signal } = p
  return {
    id,
    nickname,
    animal,
    element,
    yin,
    tarot,
    is_seed,
    is_shared,
    allow_signal,
    headline: p.ai_result?.headline ?? localReading(p).headline,
  }
}
type Row = {
  id: string
  from_id: string
  to_id: string
  status: Signal['status']
  created_at: string
  couple_course?: unknown
  last_message?: string | null
  last_at?: string
}

// 서버 전용 키를 잘못 설정해도 브라우저에 전달하지 않는다.
function socketConfig(inboxKey: string) {
  const key = process.env.SUPABASE_PUBLISHABLE_KEY?.trim()
  const url = process.env.SUPABASE_URL
  if (!url || !inboxKey || !key || key === process.env.SUPABASE_SERVICE_ROLE_KEY) return
  if (!key.startsWith('sb_publishable_')) {
    try {
      const parts = key.split('.')
      if (parts.length !== 3) return
      const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString())
      if (claims.role !== 'anon') return
    } catch {
      return
    }
  }
  return { url, key, topic: 'santa:' + inboxKey }
}

async function route(req: NextRequest) {
  try {
    const [a, b, c, d] = req.nextUrl.pathname.split('/').slice(2)
    const get = req.method === 'GET',
      post = req.method === 'POST'
    if (d) fail('없는 주소예요.', 404)
    if (
      !get &&
      (req.headers.get('x-santa') !== '1' || req.headers.get('sec-fetch-site') === 'cross-site')
    )
      fail('다시 접속해 주세요.', 403)
    if (Number(req.headers.get('content-length')) > 4096) fail('입력이 너무 길어요.')
    const body = get ? {} : await req.json().catch(() => ({}))
    const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const cookie = req.cookies.get('santa_session')?.value
    const token = cookie && /^[a-f0-9]{64}$/.test(cookie) ? hash(cookie) : null
    const limited = async (bucket: string, cap: number) => {
      if (!check(await db.rpc('permit', { k: bucket, cap })))
        fail('잠시 쉬었다가 10분 뒤 다시 시도해 줘.', 429)
    }
    const ip = req.headers.get('x-real-ip') ?? 'local'
    if (a === 'profiles' && !b && post) {
      const data = createBody
        .extend({
          createOnly: z.boolean().optional(),
          eventCode: z
            .string()
            .regex(/^[A-Z0-9]{8}$/)
            .optional(),
          requestId: z.uuidv4().optional(),
        })
        .safeParse(body)
      if (!data.success) fail('닉네임과 생년월일을 다시 확인해 줘.')
      const values = calculate({ ...data.data, confirmed: true })
      const issue = (key: string, payload: unknown) => {
        const res = json(payload)
        res.cookies.set('santa_session', key, {
          maxAge: 86400 * 30,
          httpOnly: true,
          secure: !!process.env.VERCEL,
          path: '/',
          sameSite: 'lax',
        })
        return res
      }
      if (data.data.eventCode) {
        const { eventCode, requestId, confirmed } = data.data
        if (!requestId || !confirmed || !values.eligible) fail('만 14세 이상인지 확인해 주세요.')
        // 브라우저의 선택 1회에만 쓰는 무작위 키. 쿠키 원문·생년월일은 저장하지 않는다.
        const key = createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!)
          .update('santa-event-v1/' + eventCode + '/' + requestId)
          .digest('hex')
        const result = await db.rpc('santa_event_profile', {
          p_code: eventCode,
          p_previous: token,
          p_owner: hash(key),
          p_bucket: hash(ip),
          p_card: { ...values, reading: { ...localReading(values), fallback: true } },
        })
        if (result.error?.message === 'rate_limited')
          fail('새 운세 요청이 많아요. 잠시 후 다시 시도해 주세요.', 429)
        if (result.error?.message === 'no_room') fail('모임이 끝났거나 코드를 찾을 수 없어요.', 409)
        if (result.error?.message === 'profile_changed')
          fail('이미 만든 운세가 있어요. 새로고침해 주세요.', 409)
        const profile = check(result) as Mine
        return issue(key, { profileId: profile.id, profile })
      }
      await limited('new' + hash(ip), 100)
      const key = randomBytes(32).toString('hex')
      const issued = await db.rpc('santa_issue_profile', {
        p_previous: token,
        p_next: hash(key),
        p_create_only: data.data.createOnly === true,
        p_card: {
          ...values,
          eligible: values.eligible && data.data.confirmed,
          age_qualified: values.eligible,
        },
      })
      if (issued.error?.message === 'active_match')
        fail('지금 매칭 중이야. 대화를 마친 뒤 운세를 다시 뽑아 줘.', 409)
      if (issued.error?.message === 'profile_changed')
        fail('이미 만든 운세가 있어. 새로고침해서 내 카드를 확인해 줘.', 409)
      return issue(key, { profileId: check(issued) })
    }
    const me = token
      ? (check(
          await db
            .from('profiles')
            .select(fields + ',eligible,inbox_key,age_qualified')
            .eq('session_hash', token)
            .maybeSingle(),
        ) as (Mine & { inbox_key: string; age_qualified: boolean | null }) | null)
      : null
    const mine = () =>
      me && {
        ...card(me),
        eligible: me.eligible,
        canConfirmAge: me.age_qualified === true,
        ai_result: me.ai_result,
      }
    if (get && a === 'me') return json(mine())
    if (!me) fail('먼저 내 운세를 뽑아 줘.', 401)
    const self = me.id
    const target = async (id: string) => {
      if (!z.uuid().safeParse(id).success || id === self) fail('찾을 수 없는 카드야.', 404)
      const person = check(
        await db
          .from('profiles')
          .select(fields)
          .eq('id', id)
          .eq('is_shared', true)
          .eq('is_seed', false)
          .maybeSingle(),
      ) as Mine | null
      if (!person) fail('더 이상 공개되지 않는 카드야.', 404)
      return { ...card(person), ...pair(me, person) }
    }
    const budget = async () => limited('ai' + self, 15)
    if (a === 'profiles' && b) {
      if (!c && get) return json(b === self ? mine() : await target(b))
      if (b !== self) fail('내 카드만 바꿀 수 있어.', 403)
      if (c === 'verify-age' && post) {
        if (me.eligible) return json({ ok: true })
        if (body?.confirmed !== true) fail('만 14세 이상인지 확인해 줘.')
        if (!me.age_qualified) {
          const parsed = createBody
            .pick({ birthDate: true })
            .extend({ confirmed: z.literal(true) })
            .safeParse(body)
          if (!parsed.success) fail('양력 생년월일과 만 14세 이상 동의를 확인해 줘.')
          await limited('age:' + self, 10)
          let values: ReturnType<typeof calculate>
          try {
            values = calculate({ ...parsed.data, nickname: me.nickname, birthHour: null, choice: 0 })
          } catch {
            fail('생년월일을 다시 확인해 줘.')
          }
          if (!values.eligible) fail('만 14세 이상만 참여할 수 있어.', 403)
          if (values.animal !== me.animal || values.element !== me.element || values.yin !== me.yin)
            fail('내 운세를 만든 생년월일과 띠·오행·음양이 달라. 날짜를 다시 확인해 줘.')
        }
        // 원래 카드와 공개 설정은 유지한다. 생년월일은 저장하지 않는다.
        const updated = check(
          await db
            .from('profiles')
            .update({ eligible: true, age_qualified: true })
            .eq('id', self)
            .eq('session_hash', token!)
            .select('id')
            .maybeSingle(),
        )
        if (!updated) fail('내 카드가 바뀌었어. 새로고침 후 다시 확인해 줘.', 409)
        return json({ ok: true })
      }
      if (c === 'generate' && post) {
        if (me.ai_result) return json(me.ai_result)
        await budget()
        const result = await personal(me)
        const stored = check(
          await db
            .from('profiles')
            .update({ ai_result: result })
            .eq('id', self)
            .is('ai_result', null)
            .select('ai_result')
            .maybeSingle(),
        )
        return json(
          stored?.ai_result ??
            check(await db.from('profiles').select('ai_result').eq('id', self).single())!.ai_result,
        )
      }
      if (c === 'share' && req.method === 'PATCH') {
        const parsed = z.object({ isShared: z.boolean(), allowSignal: z.boolean() }).safeParse(body)
        if (!parsed.success) fail('공개 설정을 확인해 줘.')
        const { isShared, allowSignal } = parsed.data
        if (isShared && (!me.eligible || !me.ai_result))
          fail('운세를 확인한 만 14세 이상만 공유할 수 있어.', 403)
        check(
          await db
            .from('profiles')
            .update({ is_shared: isShared, allow_signal: isShared && allowSignal })
            .eq('id', self),
        )
        if (!isShared)
          check(
            await db
              .from('signals')
              .delete()
              .or('from_id.eq.' + self + ',to_id.eq.' + self),
          )
        else if (!allowSignal)
          check(await db.from('signals').delete().eq('to_id', self).eq('status', 'PENDING'))
        return json({ ok: true })
      }
    }
    if (!me.eligible) fail('공유와 신호는 만 14세 이상 확인이 필요해.', 403)
    // The DB notification can lag when replication is starting. A second, payload-free
    // WebSocket wake-up after commit lets the peer read through the same membership check.
    const wakePeer = async (signalId: string) => {
      try {
        const result = await db
          .from('signals')
          .select(
            'from_id,sender:profiles!signals_from_id_fkey(inbox_key),recipient:profiles!signals_to_id_fkey(inbox_key)',
          )
          .eq('id', signalId)
          .or('from_id.eq.' + self + ',to_id.eq.' + self)
          .maybeSingle()
        const row = result.data as unknown as {
          from_id: string
          sender: { inbox_key: string }
          recipient: { inbox_key: string }
        } | null
        if (!row) return
        const peer = row.from_id === self ? row.recipient : row.sender
        if (!peer?.inbox_key) return
        await db.channel('santa:' + peer.inbox_key).httpSend('refresh', {}, { timeout: 1500 })
      } catch {
        // A committed message must not be submitted twice when the relay is unavailable.
      }
    }
    const allSignals = async () => {
      const rows = check(
        await db
          .from('santa_inbox')
          .select('id,from_id,to_id,status,created_at,last_message,last_at')
          .or('from_id.eq.' + self + ',to_id.eq.' + self)
          .order('last_at', { ascending: false }),
      ) as Row[]
      if (!rows.length) return []
      const others = check(
        await db
          .from('profiles')
          .select(fields)
          .eq('is_shared', true)
          .eq('is_seed', false)
          .in(
            'id',
            rows.map((s) => (s.to_id === self ? s.from_id : s.to_id)),
          ),
      ) as unknown as Mine[]
      return rows.flatMap((s): Signal[] => {
        const incoming = s.to_id === self
        const p = others.find((x) => x.id === (incoming ? s.from_id : s.to_id))
        if (!p) return []
        return [
          {
            id: s.id,
            created_at: s.created_at,
            status: s.status,
            last_message: s.last_message ?? undefined,
            last_at: s.last_at,
            incoming,
            other: { ...card(p), ...pair(me, p) },
          },
        ]
      })
    }
    if (a === 'feed' && get) {
      const filter = req.nextUrl.searchParams.get('tab')
      const profiles = check(
        await db
          .from('santa_feed')
          .select(fields)
          .neq('id', self)
          .eq('is_shared', true)
          .order('created_at', { ascending: false })
          .limit(300),
      ) as unknown as Mine[]
      return json(
        profiles
          .map((p) => ({ ...card(p), ...pair(me, p) }))
          .filter((p) => !filter || filter === 'all' || filter === p.relation)
          .slice(0, 30),
      )
    }
    if (a === 'compat' && get && b) {
      const person = await target(b)
      const existing = check(
        await db.from('readings').select('result').eq('from_id', self).eq('to_id', b).maybeSingle(),
      )
      let ai = existing?.result
      if (!ai) {
        await budget()
        ai = await compatibility(me, person)
        check(
          await db
            .from('readings')
            .upsert({ from_id: self, to_id: b, result: ai }, { ignoreDuplicates: true }),
        )
      }
      return json({ person, signal: (await allSignals()).find((s) => s.other.id === b) ?? null, ai })
    }
    if (a === 'signals' && !b && post) {
      if (!me.is_shared) fail('내 결과를 먼저 피드에 공유해 줘.')
      if (!z.uuid().safeParse(body?.toId).success) fail('받는 사람을 확인해 줘.')
      const r = await db.rpc('send_signal', { sender: self, recipient: body.toId })
      if (r.error?.message.includes('already_matched'))
        fail('이미 대화 중인 사람이 있어. 한 번에 한 명과만 만날 수 있어.', 409)
      if (r.error)
        fail(
          r.error.code === '23505'
            ? '이미 주고받은 신호가 있어.'
            : r.error.message.includes('daily_limit')
              ? '오늘의 신호 5개를 모두 썼어.'
              : '지금은 신호를 받을 수 없어.',
        )
      await wakePeer(r.data)
      return json({ id: r.data })
    }
    if ((a === 'signals' && b === 'inbox' && get) || (a === 'matches' && get)) {
      const items = await allSignals()
      return json(
        a === 'matches'
          ? items.filter((s) => s.status === 'ACCEPTED')
          : {
              items,
              pendingCount: items.filter((s) => s.incoming && s.status === 'PENDING').length,
              realtime: socketConfig(me.inbox_key),
            },
      )
    }
    if (a === 'signals' && z.uuid().safeParse(b).success) {
      if (c === 'messages' && (get || post)) {
        let content: string | null = null
        if (post) {
          const sent = z.string().trim().min(1).max(500).safeParse(body?.body)
          if (!sent.success || sent.data.includes('\u0000')) fail('메시지는 1~500자로 보내 줘.')
          content = sent.data
          await limited('message:' + self, 180)
        }
        const messages = check(await db.rpc('room_messages', { actor: self, room: b, content }))
        if (!messages) fail('종료되었거나 참여할 수 없는 대화야.', 403)
        if (post) await wakePeer(b)
        return json({ messages })
      }
      if (c === 'leave' && post) {
        const closed = check(
          await db
            .from('signals')
            .update({ status: 'CLOSED', closed_at: new Date().toISOString() })
            .eq('id', b)
            .eq('status', 'ACCEPTED')
            .or('from_id.eq.' + self + ',to_id.eq.' + self)
            .select('id')
            .maybeSingle(),
        )
        if (!closed) fail('이미 종료되었거나 참여할 수 없는 대화야.', 403)
        await wakePeer(b)
        return json({ ok: true })
      }
      if (c === 'respond' && post) {
        if (!['ACCEPT', 'DECLINE'].includes(body?.action)) fail('응답을 선택해 줘.')
        const ok = body.action === 'ACCEPT'
        const response = await db.rpc('respond_signal', { actor: self, request_id: b, approved: ok })
        if (response.error?.code === '23505' || !check(response))
          fail('이미 선택이 끝난 신호야. 신호함을 확인해 줘.', 409)
        await wakePeer(b)
        return json({ accepted: ok })
      }
      if (c === 'course' && post) {
        const s = check(
          await db
            .from('signals')
            .select('*')
            .eq('id', b)
            .eq('status', 'ACCEPTED')
            .or('from_id.eq.' + self + ',to_id.eq.' + self)
            .maybeSingle(),
        ) as Row | null
        if (!s) fail('수락된 신호가 없어.', 403)
        const other = await target(s.from_id === self ? s.to_id : s.from_id)
        let course = s.couple_course
        if (!course) {
          await budget()
          const result = await (s.from_id === self ? couple(me, other) : couple(other, me))
          const row = check(
            await db
              .from('signals')
              .update({ couple_course: result })
              .eq('id', b)
              .eq('status', 'ACCEPTED')
              .is('couple_course', null)
              .select('couple_course')
              .maybeSingle(),
          )
          course =
            row?.couple_course ??
            check(
              await db
                .from('signals')
                .select('couple_course')
                .eq('id', b)
                .eq('status', 'ACCEPTED')
                .maybeSingle(),
            )?.couple_course
          if (!course) fail('이미 종료된 대화야.', 403)
        }
        return json({ other, course })
      }
    }
    fail('없는 주소예요.', 404)
  } catch (err) {
    if (err instanceof Response) return err
    return NextResponse.json({ error: '잠깐, 편지를 불러오지 못했어. 다시 시도해 줘.' }, { status: 500 })
  }
}
export { route as GET, route as POST, route as PATCH }
