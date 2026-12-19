import { pair, type ChatMessage, type Couple, type Entry, type Mine, type Signal } from './domain'

// Only /demo routes import this module. Each tab keeps its own fictional inbox.
const storageKey = 'santa:demo-inbox:v1'
const viewer: Mine = {
  id: 'demo-b',
  nickname: '눈송이',
  animal: 3,
  element: 2,
  yin: false,
  tarot: 1,
  eligible: true,
  is_seed: false,
  is_shared: true,
  allow_signal: true,
  headline: '온기를 나누는 작은 약속',
  ai_result: null,
}
function friend(id: string, nickname: string, animal: number, element: number, headline: string): Entry {
  const p = { ...viewer, id, nickname, animal, element, yin: true, tarot: 0, headline }
  return { ...p, ...pair(viewer, p) }
}
const friends = [
  friend('demo-a', '겨울밤', 4, 3, '작은 약속이 만드는 커다란 변화'),
  friend('demo-c', '귤한조각', 2, 1, '두근거리는 겨울 산책'),
  friend('demo-d', '별사탕', 7, 2, '따뜻한 코코아 같은 하루'),
]
const course: Couple = {
  headline: '두 사람의 첫 번째 겨울',
  theme: '작은 선물에 담긴 취향부터 서로의 새해 소원까지 하나씩 나눠 봐.',
  steps: [
    {
      title: '소품 가게에서',
      detail: '서로를 닮은 물건을 하나씩 골라 봐. 마음에 든 이유도 들려줘.',
      tip: '작은 장식 하나로 말문을 열어 봐.',
    },
    {
      title: '창가가 보이는 카페',
      detail: '따뜻한 음료를 마시며 올해 가장 웃겼던 순간을 한 가지씩 얘기해 봐.',
      tip: '커피와 코코아, 서로의 취향을 맞혀 봐.',
    },
    {
      title: '트리 옆 산책길',
      detail: '불이 켜진 트리 아래에서 내년의 소원을 하나씩 빌어 봐.',
      tip: '두 사람의 다음 겨울을 그려 봐.',
    },
  ],
  avoid: '처음부터 늦은 시간까지 무리해서 약속을 잡지 않기',
  fallback: true,
}
type State = { items: Signal[]; messages: ChatMessage[] }
function initial(): State {
  return {
    items: friends.map((other, i) => ({
      id: 'sample-' + i,
      other,
      incoming: true,
      status: 'PENDING',
      created_at: new Date(Date.now() - (i + 1) * 180000).toISOString(),
    })),
    messages: [],
  }
}
function save(state: State) {
  sessionStorage.setItem(storageKey, JSON.stringify(state))
}
function load(): State {
  const raw = sessionStorage.getItem(storageKey)
  if (raw) return JSON.parse(raw)
  const state = initial()
  save(state)
  return state
}
function add(state: State, room: Signal, mine: boolean, body: string, ago = 0) {
  const created_at = new Date(Date.now() - ago).toISOString()
  state.messages.push({ id: String(state.messages.length), mine, body, created_at })
  room.last_message = body
  room.last_at = created_at
}
export function simulate(url: string, raw: unknown) {
  const data = raw as { action?: string; body?: string } | undefined
  const state = load()
  if (url === 'me') return viewer
  if (url === 'demo/reset') {
    save(initial())
    return { ok: true }
  }
  if (url === 'signals/inbox')
    return {
      items: state.items.filter((s) => s.status !== 'DECLINED'),
      pendingCount: state.items.filter((s) => s.status === 'PENDING').length,
    }
  const [type, id, action] = url.split('/')
  if (type === 'compat') {
    const signal = state.items.find((s) => s.other.id === id)
    if (signal)
      return {
        person: signal.other,
        signal,
        ai: {
          headline: '서로 다른 리듬이 잘 맞아요',
          summary: '한 사람이 먼저 방향을 잡으면 다른 한 사람이 그 안에 즐거움을 더해요.',
          strengths: ['처음 가는 가게를 탐색할 때', '각자 좋아하는 것을 번갈아 고를 때'],
          caution: '상대에게도 선택할 시간을 줘요.',
          icebreaker: '이번 겨울에 꼭 해 보고 싶은 게 있어요?',
          fallback: true,
        },
      }
  }
  const room = state.items.find((s) => s.id === id)
  if (type !== 'signals' || !room) throw Error('체험용 신호를 다시 선택해 줘.')
  if (action === 'respond' && room.status === 'PENDING') {
    if (data?.action === 'ACCEPT') {
      for (const s of state.items)
        if (s.status === 'PENDING') s.status = s === room ? 'ACCEPTED' : 'DECLINED'
      add(state, room, false, '안녕하세요! 신호 받아 주셔서 반가워요 ☃️', 125000)
      add(state, room, true, '저도요! 추천에 나온 소품 가게 어때요?', 72000)
      add(state, room, false, '좋아요. 서로 닮은 오너먼트 하나씩 골라 볼까요?', 30000)
    } else room.status = 'DECLINED'
    save(state)
    return { accepted: data?.action === 'ACCEPT' }
  }
  if (room.status !== 'ACCEPTED') throw Error('이미 끝난 대화예요.')
  if (action === 'course') return { other: room.other, course }
  if (action === 'leave') {
    room.status = 'CLOSED'
    delete room.last_message
    state.messages = []
    save(state)
    return { ok: true }
  }
  if (action === 'messages') {
    const body = data?.body?.trim()
    if (body) {
      add(state, room, true, body)
      save(state)
      const first = state.items,
        sent = state.messages.at(-1)?.created_at
      setTimeout(() => {
        const latest = load(),
          current = latest.items.find((s) => s.id === room.id)
        if (
          current?.status !== 'ACCEPTED' ||
          current.created_at !== first.find((s) => s.id === room.id)?.created_at ||
          latest.messages.at(-1)?.created_at !== sent
        )
          return
        const replies = [
          '좋아요! 몇 시쯤 만나는 게 편하세요?',
          '카페도 가까운 곳으로 찾아볼까요?',
          '그럼 따뜻하게 입고 만나요. 벌써 기대돼요!',
        ]
        add(latest, current, false, replies[Math.floor((latest.messages.length - 4) / 2) % 3])
        save(latest)
        window.dispatchEvent(new Event('santa-demo'))
      }, 950)
    }
    return { messages: state.messages }
  }
  throw Error('체험 모드에서 열 수 없는 화면이야.')
}
