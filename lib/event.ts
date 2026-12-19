import type { ChatMessage, Entry, Letters, Profile, Couple } from './domain'

export type EventState = {
  code: string
  phase: 'lobby' | 'matching' | 'game' | 'result' | 'ended'
  round: number // 1..5 when in game/result
  serverNow: number
  deadline: number | null
  fallbackAt: number | null
  count: number
  pairs: number
  votes: number
  totals?: [number, number]
  realtime?: Letters['realtime']
  host?: boolean
  member?: {
    busyElsewhere?: boolean
    me: Profile
    people: Entry[]
    incoming: string[]
    sent: string[]
    match?: { id: string; other: Entry; course: Couple }
    vote?: 0 | 1
    partnerVote?: 0 | 1
  }
}
// Round updates leave the attendee list and the current conversation untouched.
export type EventSummary = Omit<EventState, 'member' | 'host' | 'realtime'> & {
  partial: true
  member?: Pick<NonNullable<EventState['member']>, 'vote' | 'partnerVote'>
}
export type JoinedRoom = {
  code: string
  phase: Exclude<EventState['phase'], 'ended'>
  match?: { id: string; nickname: string; animal: number }
}
export type EventChat = { messages: ChatMessage[] }
export const dilemmas = [
  [
    '크리스마스 첫 약속',
    '눈 오는 야외 마켓',
    '담요 속 영화 한 편',
    '산책하고 싶은 동네나 같이 보고 싶은 영화를 물어봐요.',
  ],
  [
    '딱 하나만 받을 수 있다면?',
    '내 취향을 맞힌 선물',
    '꾹꾹 눌러 쓴 손편지',
    '아직 기억에 남는 선물은 뭐예요?',
  ],
  [
    '둘이 여행을 떠난다면?',
    '시간별로 짠 계획',
    '발길 닿는 대로',
    '지도에 저장해 둔 곳 하나씩 소개해 봐요.',
  ],
  [
    '하루 동안 생기는 초능력',
    '상대의 마음 읽기',
    '좋았던 순간 다시 살기',
    '어떤 순간에 이 능력을 써 보고 싶어요?',
  ],
  [
    '새해 첫 순간엔?',
    '카운트다운 보며 환호',
    '고요한 새벽 해돋이',
    '새해에 꼭 같이 해 보고 싶은 일을 나눠 봐요.',
  ],
] as const
