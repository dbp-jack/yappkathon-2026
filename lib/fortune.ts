import { Solar } from 'lunar-typescript'
import { randomInt } from 'node:crypto'
import { z } from 'zod'
import { cards, elements, kstDate, labels, pair, titleOf, type Profile, type Step } from './domain'

export const createBody = z.object({
  nickname: z
    .string()
    .trim()
    .min(1)
    .max(10)
    .regex(/^[가-힣ㄱ-ㅎㅏ-ㅣa-zA-Z0-9_ ]+$/),
  birthDate: z.iso
    .date()
    .min(10)
    .refine((v) => v >= '1900-01-01' && v <= kstDate()),
  birthHour: z.number().int().min(0).max(23).nullable(),
  confirmed: z.boolean(),
  choice: z.number().int().min(0).max(6),
})
export function calculate({
  nickname,
  birthDate,
  birthHour,
  confirmed,
  choice,
}: z.infer<typeof createBody>) {
  const [year, month, day] = birthDate.split('-').map(Number)
  const lunar = Solar.fromYmdHms(year, month, day, birthHour ?? 12, 0, 0).getLunar()
  const gan = '甲乙丙丁戊己庚辛壬癸'.indexOf(lunar.getEightChar().getDayGan())
  const animal = '子丑寅卯辰巳午未申酉戌亥'.indexOf(lunar.getYearZhi())
  if (gan < 0 || animal < 0) throw new Error('calendar')
  const now = kstDate()
  return {
    nickname,
    animal,
    element: Math.floor(gan / 2),
    yin: Boolean(gan % 2),
    tarot: (randomInt(7) + choice) % 7,
    eligible: confirmed && birthDate <= String(Number(now.slice(0, 4)) - 14) + now.slice(4),
  }
}
const tarotLetters = [
  '밤하늘의 별처럼 오래 품은 소망을 한 줄로 써 봐. 방향이 조금 더 선명해질 거야.',
  '좋아한다는 말을 아끼지 마. 따뜻한 한마디가 네 하루를 더 환하게 비춰 줄 거야.',
  '익숙한 길을 한 번만 벗어나 봐. 우연히 마주친 풍경이 오늘의 선물이 될 테니까.',
  '곁에 두고 싶은 마음에 솔직해져도 좋아. 작은 안부 한 줄이면 충분해.',
  '한 가지 약속과 한 번의 쉼. 그 사이에 네가 원하던 균형이 있어.',
  '올해 끝까지 해낸 일 세 가지를 세어 봐. 다음 장은 가벼운 마음으로 펼쳐도 좋아.',
  '준비물은 이미 네 손에 있어. 미뤄 둔 작은 아이디어 하나를 꺼내 봐.',
]
const yearLetters = [
  '네가 모아 둔 작은 기록 사이에 새해의 힌트가 숨어 있어. 1월엔 마음에 남은 문장 하나를 골라 하루만 그대로 살아 봐.',
  '천천히 쌓아 온 일이 모양을 갖춰 가는 해야. 달력 첫 칸에는 오래 지키고 싶은 작은 습관 하나만 써 봐.',
  '마음속에서만 이어 가던 일을 드디어 시작하는 해. 한 번쯤은 네가 먼저 모임을 열어 봐도 좋겠어.',
  '소란스러운 하루에서도 네 리듬을 되찾는 해가 될 거야. 좋아하는 차 한 잔과 함께하는 아침을 만들어 봐.',
  '커다란 꿈을 손에 잡히는 계획으로 바꾸는 해야. 첫 달에는 그 꿈을 응원해 줄 친구 한 명에게 이야기를 들려줘.',
  '네가 오래 품은 질문이 누군가와 나눌 좋은 대화가 될 거야. 책 한 권을 골라 책갈피에 그 질문을 적어 봐.',
  '길 위에서 좋은 이야기가 기다리는 해야. 가 보지 않은 동네로 반나절 여행을 떠나 봐.',
  '온기를 나눌수록 곁이 더 포근해지는 해야. 새해 첫 주에는 고마웠던 사람에게 엽서를 한 장 보내 봐.',
  '네 엉뚱한 상상이 반가운 초대가 될 거야. 처음 해 보는 취미에 친구를 슬쩍 끌어들여 봐.',
  '아침에 남들보다 조금 일찍 발견한 장면이 네 하루를 바꿀 거야. 새해 첫 해가 뜰 때 소원 하나를 남겨 봐.',
  '익숙한 사람의 새로운 면에 마음이 움직이는 해. 자주 만나는 친구에게 어릴 때 꿈을 물어봐.',
  '넉넉한 마음으로 나눈 한 끼가 기억에 남을 거야. 새해에는 네가 좋아하는 요리 하나를 누군가에게 가르쳐 줘.',
]
const themes = [
  [
    '낯선 길 끝에서 만나는 선물',
    '작은 변화도 재밌는 모험으로 바꾸는 힘이 있어. 이번 겨울엔 지도에 없는 너만의 단골집을 만나겠어.',
    '처음 가 본 골목에서 따뜻한 빵 냄새를 맡을 때',
    '일정을 너무 촘촘하게 담지 않기',
    '초록 잎 한 장을 책갈피로 만들기',
    '처음 걷는 길의 작은 서점 들르기',
    '숲의 색을 닮은 솔잎 모으기',
  ],
  [
    '가장 먼저 불을 밝히는 사람',
    '네가 먼저 웃으면 어색했던 공기도 사르르 녹아. 오래 망설였던 안부를 전하기 좋은 크리스마스야.',
    '내가 먼저 건넨 인사에 웃음이 돌아올 때',
    '모두의 기분을 책임지려고 애쓰지 않기',
    '빨간 종이에 감사 편지 쓰기',
    '빛으로 가득한 겨울 마켓 구경하기',
    '거리의 전구를 배경으로 사진 찍기',
  ],
  [
    '따끈한 한 입이 건네는 위로',
    '늘 같은 자리에서 계절의 변화를 알아채는 너. 좋아하는 음식을 천천히 즐기면 잊고 있던 여유를 만날 거야.',
    '갓 구운 쿠키를 한 입 베어 물 때',
    '남을 챙기다 내 몫을 잊지 않기',
    '버터 쿠키에 작은 얼굴 그리기',
    '동네 빵집에서 따뜻한 파이 고르기',
    '포근한 찻집에서 한 해 돌아보기',
  ],
  [
    '손끝에 반짝이는 작은 기적',
    '무심히 지나칠 디테일도 보석처럼 찾아내는 편이야. 손으로 완성한 작은 선물이 오래 기억에 남겠어.',
    '정성 들인 포장지에 마지막 리본을 묶을 때',
    '완벽한 모양보다 만드는 순간 즐기기',
    '은빛 종이로 눈결정 오리기',
    '작은 공방에서 오너먼트 만들기',
    '소품 가게에서 새해 수첩 고르기',
  ],
  [
    '고요한 겨울에 들리는 마음',
    '다른 사람의 말 사이에 숨은 마음까지 읽는 편이야. 조용히 좋아하는 음악을 들으면 네 마음도 들릴 거야.',
    '잊고 있던 노래를 우연히 다시 들을 때',
    '혼자 생각하다 결론을 서두르지 않기',
    '나만의 겨울 음반 표지 그리기',
    '창가가 넓은 북카페에서 시 읽기',
    '물빛이 비치는 산책로 걷기',
  ],
]
const step = (title: string, detail: string, tip: string): Step => ({ title, detail, tip })
export function localReading(p: Pick<Profile, 'animal' | 'element' | 'yin' | 'tarot'>) {
  const [headline, prediction, happyMoment, trap, craft, place, walk] = themes[p.element]
  const tip = [
    '새로운 경험이 목의 기운을 깨워 줘.',
    '온기를 나누면 화의 기운이 살아나.',
    '익숙한 포근함은 토와 잘 맞아.',
    '작은 디테일을 즐기는 금의 시간이야.',
    '천천히 흐르는 순간이 수의 매력이야.',
  ][p.element]
  return {
    headline,
    prediction,
    newYear: yearLetters[p.animal],
    happyMoment,
    trap,
    outdoor: [80, 87, 28, 60, 38][p.element],
    together: p.yin ? 34 : 72,
    tarotMessage: tarotLetters[p.tarot],
    home: [
      step('손으로 여는 오후', craft + '. 좋아하는 캐럴 한 곡을 틀어 둬.', tip),
      step(
        '창가의 작은 불빛',
        '방의 큰 불은 끄고 작은 조명 아래 따뜻한 코코아 한 잔을 준비해 봐.',
        happyMoment,
      ),
      step(
        '내년의 나에게',
        cards[p.tarot] + ' 카드를 떠올리며 새해에 꼭 해볼 일 하나를 편지에 적어 봐.',
        '편지는 새해 첫날 열어 봐.',
      ),
    ],
    out: [
      step('느긋한 출발', place + '. 서두르지 말고 좋아하는 색을 세 가지 찾아봐.', tip),
      step(
        '노을이 내릴 때',
        walk + '. 오늘 가장 예뻤던 장면을 사진 한 장으로 남겨 봐.',
        '근처에 따뜻하게 쉴 곳도 찾아 둬.',
      ),
      step(
        '집으로 오는 길',
        '작은 조각 케이크를 하나 골라서 오늘의 나에게 선물해 줘.',
        cards[p.tarot] + ' 카드가 건넨 말을 떠올려 봐.',
      ),
    ],
  }
}
export function localCompat(a: Profile, b: Profile) {
  const { relation } = pair(a, b)
  const reason = {
    support: '상대의 작은 제안이 네가 망설이던 첫걸음을 가볍게 만들어 줘.',
    supported: '네가 무심히 건넨 응원 덕에 상대가 새로운 길을 발견할 수 있어.',
    same: '비슷한 곳에서 웃음이 터지는 두 사람이야. 첫 대화도 편안할 거야.',
    spark: '서로 다른 리듬 덕분에 평소라면 그냥 지나쳤을 재미를 발견할 거야.',
  }
  return {
    headline: labels[relation],
    summary: reason[relation],
    strengths: [
      themes[a.element][2],
      a.element === b.element ? '서로 말하지 않아도 편안하게 쉴 수 있을 때' : themes[b.element][2],
    ],
    caution: '상대의 속도를 미리 정하지 말고 하고 싶은 걸 하나씩 물어봐.',
    icebreaker: '겨울이 되면 제일 먼저 생각나는 노래가 있어?',
  }
}
export function localCourse(a: Profile, b: Profile) {
  const places = ['작은 서점', '겨울 마켓', '동네 베이커리', '소품 가게', '음반 가게']
  return {
    headline: '두 사람의 첫 번째 겨울',
    theme: localCompat(a, b).summary,
    steps: [
      step(
        places[a.element] + '에서',
        '서로를 닮은 물건을 하나씩 골라 봐. 마음에 든 이유도 들려줘.',
        titleOf(a) + '의 취향으로 시작해 봐.',
      ),
      step(
        '창가가 보이는 카페',
        '따뜻한 음료를 마시며 올해 가장 웃겼던 순간을 한 가지씩 얘기해 봐.',
        elements[b.element] + '의 기운과 함께 천천히 가까워질 시간.',
      ),
      step(
        '트리 옆 산책길',
        '불이 켜진 트리 아래에서 내년의 소원을 하나씩 빌어 봐.',
        titleOf(b) + '의 또 다른 모습을 발견할지도 몰라.',
      ),
    ],
    avoid: '처음부터 늦은 시간까지 무리해서 약속을 잡지 않기',
  }
}
