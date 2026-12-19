import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { createHash, randomBytes } from 'node:crypto'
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
  couple_course: unknown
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
      const data = createBody.safeParse(body)
      if (!data.success) fail('닉네임과 생년월일을 다시 확인해 줘.')
      const values = calculate(data.data)
      await limited('new' + hash(ip), 100)
      const key = randomBytes(32).toString('hex')
      const p = check(
        await db
          .from('profiles')
          .insert({ ...values, session_hash: hash(key) })
          .select('id')
          .single(),
      )!
      if (token) check(await db.from('profiles').delete().eq('session_hash', token))
      const res = json({ profileId: p.id })
      res.cookies.set('santa_session', key, {
        maxAge: 86400 * 30,
        httpOnly: true,
        secure: !!process.env.VERCEL,
        path: '/',
        sameSite: 'lax',
      })
      return res
    }
    const me: Mine | null = token
      ? (check(
          await db
            .from('profiles')
            .select(fields + ',eligible')
            .eq('session_hash', token)
            .maybeSingle(),
        ) as Mine | null)
      : null
    if (get && a === 'me')
      return json(me ? { ...card(me), eligible: me.eligible, ai_result: me.ai_result } : null)
    if (!me) fail('먼저 내 운세를 뽑아 줘.', 401)
    const self = me.id
    const target = async (id: string) => {
      if (!z.uuid().safeParse(id).success || id === self) fail('찾을 수 없는 카드야.', 404)
      const person = check(
        await db.from('profiles').select(fields).eq('id', id).eq('is_shared', true).maybeSingle(),
      ) as Mine | null
      if (!person) fail('더 이상 공개되지 않는 카드야.', 404)
      return { ...card(person), ...pair(me, person) }
    }
    const budget = async () => limited('ai' + self, 15)
    if (a === 'profiles' && b) {
      if (!c && get)
        return json(
          b === self ? { ...card(me), eligible: me.eligible, ai_result: me.ai_result } : await target(b),
        )
      if (b !== self) fail('내 카드만 바꿀 수 있어.', 403)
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
    const allSignals = async () => {
      check(await db.rpc('accept_demo', { sender: self }))
      const rows = check(
        await db
          .from('signals')
          .select('id,from_id,to_id,status,created_at')
          .or('from_id.eq.' + self + ',to_id.eq.' + self)
          .order('created_at', { ascending: false }),
      ) as Row[]
      if (!rows.length) return []
      const others = check(
        await db
          .from('profiles')
          .select(fields)
          .eq('is_shared', true)
          .in(
            'id',
            rows.map((s) => (s.to_id === self ? s.from_id : s.to_id)),
          ),
      ) as unknown as Mine[]
      return rows.flatMap((s): Signal[] => {
        const incoming = s.to_id === self
        const p = others.find((x) => x.id === (incoming ? s.from_id : s.to_id))
        if (!p || (incoming && s.status === 'DECLINED')) return []
        return [
          {
            id: s.id,
            created_at: s.created_at,
            status: s.status === 'DECLINED' ? 'PENDING' : s.status,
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
          .from('profiles')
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
      if (r.error)
        fail(
          r.error.code === '23505'
            ? '이미 주고받은 신호가 있어.'
            : r.error.message.includes('daily_limit')
              ? '오늘의 신호 5개를 모두 썼어.'
              : '지금은 신호를 받을 수 없어.',
        )
      return json({ id: r.data })
    }
    if ((a === 'signals' && b === 'inbox' && get) || (a === 'matches' && get)) {
      const items = await allSignals()
      return json(
        a === 'matches'
          ? items.filter((s) => s.status === 'ACCEPTED')
          : { items, pendingCount: items.filter((s) => s.incoming && s.status === 'PENDING').length },
      )
    }
    if (a === 'signals' && post && z.uuid().safeParse(b).success) {
      if (c === 'respond') {
        if (!['ACCEPT', 'DECLINE'].includes(body?.action)) fail('응답을 선택해 줘.')
        const ok = body.action === 'ACCEPT'
        const row = check(
          await db
            .from('signals')
            .update({ status: ok ? 'ACCEPTED' : 'DECLINED', responded_at: new Date().toISOString() })
            .eq('id', b)
            .eq('to_id', self)
            .eq('status', 'PENDING')
            .select('id')
            .maybeSingle(),
        )
        if (!row) fail('이미 처리된 신호야.', 409)
        return json({ accepted: ok })
      }
      if (c === 'course') {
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
              .is('couple_course', null)
              .select('couple_course')
              .maybeSingle(),
          )
          course =
            row?.couple_course ??
            check(await db.from('signals').select('couple_course').eq('id', b).single())!.couple_course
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
