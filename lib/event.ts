import type { ChatMessage, Entry, Letters, Profile, Couple, Mine } from './domain'

// 구 버전의 독점 매칭과 게임은 비활성화한 채 방 단위의 추천·신호를 제공한다.
export const recommendationsOnly = true

// 다른 참가자의 개인 타로와 프로필 설정은 모임으로 전달하지 않는다.
export type EventPeer = Pick<Entry, 'id' | 'nickname' | 'animal' | 'element' | 'score' | 'relation'>

const gifts = ['새로운 시도', '따뜻한 표현', '편안한 분위기', '세심한 관찰', '유연한 생각']
const traits = [
  '새로운 걸 시작하는',
  '마음을 바로 표현하는',
  '느긋하게 기다리는',
  '작은 차이를 알아보는',
  '상대의 이야기에 귀 기울이는',
]
const support = [
  '아이디어를 망설일 때 용기를 북돋아 줘요.',
  '떠올리기만 했던 일에 함께 불을 붙여 줘요.',
  '바쁜 하루에도 마음을 놓고 쉴 틈을 만들어 줘요.',
  '아직 막연한 계획을 하나씩 구체화해 줘요.',
  '복잡한 생각을 정리하고 새로운 관점을 찾아 줘요.',
]

// 같은 두 사람도 어느 쪽에서 보느냐에 따라 상생의 방향이 달라진다.
export function connection(me: Profile, other: EventPeer) {
  switch (other.relation) {
    case 'support':
      return ['나를 채워주는 사람', other.nickname + ' 님이 ' + support[me.element]]
    case 'supported':
      return ['내가 힘이 되는 사람', '내가 ' + other.nickname + ' 님에게 ' + support[other.element]]
    case 'same':
      return ['나와 닮은 사람', '둘 다 ' + traits[me.element] + ' 편이라 서로의 속도가 잘 맞아요.']
    case 'spark':
      return [
        '오늘 나와 운이 좋은 사람',
        '나의 ' +
          gifts[me.element] +
          ', 상대의 ' +
          gifts[other.element] +
          '. 서로 다른 장점 덕에 뜻밖의 즐거움을 찾을 수 있어요.',
      ]
  }
}

export type NetworkSignal = {
  id: string
  peer: string
  incoming: boolean
  status: 'pending' | 'accepted' | 'declined' | 'open' | 'closed'
  last?: string
  at: string
}

export type Network = {
  enabled: boolean
  blocked: { id: string; nickname: string }[]
  signals: NetworkSignal[]
  realtime?: Letters['realtime']
}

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
    me: Profile & Partial<Mine>
    network?: Network
    people: EventPeer[]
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
