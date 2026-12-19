export const animals = [
  '쥐',
  '소',
  '호랑이',
  '토끼',
  '용',
  '뱀',
  '말',
  '양',
  '원숭이',
  '닭',
  '개',
  '돼지',
]
export const epithets = [
  '별을 모으는',
  '묵묵히 걷는',
  '겨울을 깨우는',
  '달빛을 엮는',
  '소원을 띄우는',
  '비밀을 품은',
  '눈밭을 달리는',
  '온기를 나누는',
  '웃음을 훔친',
  '새벽을 여는',
  '곁을 지키는',
  '복을 나르는',
]
export const cards = ['별', '태양', '운명의 수레바퀴', '연인', '절제', '세계', '마법사']
export const elements = ['목', '화', '토', '금', '수']
export const elemental = ['새싹', '불꽃', '대지', '은빛', '물결']
export const labels = {
  support: '나를 채워 주는 인연',
  supported: '내가 힘이 되는 인연',
  same: '닮은꼴 인연',
  spark: '서로 자극되는 인연',
}
export type Relation = keyof typeof labels
export type Step = { title: string; detail: string; tip: string }
export type Reading = {
  headline: string
  prediction: string
  newYear: string
  outdoor: number
  together: number
  happyMoment: string
  trap: string
  tarotMessage: string
  home: Step[]
  out: Step[]
  fallback: boolean
}
export type MatchReading = {
  headline: string
  summary: string
  strengths: string[]
  caution: string
  icebreaker: string
  fallback: boolean
}
export type Couple = { headline: string; theme: string; steps: Step[]; avoid: string; fallback: boolean }
export type Profile = {
  id: string
  nickname: string
  element: number
  yin: boolean
  animal: number
  tarot: number
  is_seed: boolean
  is_shared: boolean
  allow_signal: boolean
  headline: string
}
export type Mine = Profile & { eligible: boolean; canConfirmAge?: boolean; ai_result: Reading | null }
export type Pair = { score: number; relation: Relation }
export type Entry = Profile & Pair
export type Signal = {
  id: string
  other: Entry
  incoming: boolean
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'CLOSED'
  last_message?: string | null
  last_at?: string | null
  created_at: string
}
export type Letters = {
  items: Signal[]
  pendingCount: number
  realtime?: { url: string; key: string; topic: string }
}
export type ChatMessage = { id: string; mine: boolean; body: string; created_at: string }
export type Detail = { person: Entry; signal: Signal | null; ai: MatchReading }
type PairInput = Pick<Profile, 'id' | 'element' | 'yin'>
export function pair(me: PairInput, other: PairInput): Pair {
  const gap = (me.element - other.element + 5) % 5
  const relation = (['same', 'support', 'spark', 'spark', 'supported'] as const)[gap]
  let salt = 0
  for (const ch of [me.id, other.id].sort().join()) salt = (Math.imul(salt, 31) + ch.charCodeAt(0)) >>> 0
  return {
    relation,
    score:
      { same: 72, support: 84, supported: 84, spark: 64 }[relation] +
      (me.yin !== other.yin ? 6 : 0) +
      (salt % 8),
  }
}
export const titleOf = (p: Pick<Profile, 'animal'>) => epithets[p.animal] + ' ' + animals[p.animal]
export const kstDate = (date = new Date()) =>
  new Date(date.getTime() + 9 * 3600000).toISOString().slice(0, 10)
