import { generateText, Output } from 'ai'
import { createGoogleGenerativeAI } from '@ai-sdk/google'
import { createOpenAI } from '@ai-sdk/openai'
import { z } from 'zod'
import { cards, elements, labels, pair, titleOf, type Profile } from './domain'
import { localCompat, localCourse, localReading } from './fortune'

const short = z.string().min(1).max(36)
const text = z.string().min(1).max(100)
const step = z.object({ title: short, detail: text, tip: text })
const percent = z.number().int().min(0).max(100)
const reading = z.object({
  headline: short,
  prediction: text,
  newYear: text,
  outdoor: percent,
  together: percent,
  happyMoment: text,
  trap: text,
  tarotMessage: text,
  home: z.array(step).length(3),
  out: z.array(step).length(3),
})
const compat = z.object({
  headline: short,
  summary: text,
  strengths: z.array(text).length(2),
  caution: text,
  icebreaker: text,
})
const course = z.object({ headline: short, theme: text, steps: z.array(step).length(3), avoid: text })
const modelId = 'nvidia/nemotron-3.5-lightning-free'

async function model() {
  if (process.env.USE_MOCK_AI === 'true') return null
  // Direct providers are opt-in. The public deployment uses only a zero-price model.
  const key = process.env.LLM_API_KEY
  if (key && process.env.LLM_MODEL) {
    if (process.env.LLM_PROVIDER === 'gemini')
      return createGoogleGenerativeAI({ apiKey: key })(process.env.LLM_MODEL)
    if (process.env.LLM_PROVIDER === 'openai')
      return createOpenAI({ apiKey: key })(process.env.LLM_MODEL)
  }
  if (
    process.env.LLM_PROVIDER !== 'gateway' ||
    (!process.env.VERCEL_OIDC_TOKEN && !process.env.AI_GATEWAY_API_KEY)
  )
    return null
  const r = await fetch('https://ai-gateway.vercel.sh/v1/models', {
    next: { revalidate: 300 },
    signal: AbortSignal.timeout(2200),
  })
  const m = (await r.json()).data.find((x: { id: string }) => x.id === modelId)
  return m?.pricing.input === '0' && m?.pricing.output === '0' ? modelId : null
}
const context = (p: Profile) => [titleOf(p), elements[p.element], p.yin ? '음' : '양', cards[p.tarot]]
async function write<T extends Record<string, unknown>>(schema: z.ZodType<T>, task: string, example: T) {
  const timeout = AbortSignal.timeout(15000)
  try {
    const chosen = await model()
    if (chosen)
      for (let i = 0; i < 2 && !timeout.aborted; i++) {
        try {
          const r = await generateText({
            model: chosen,
            output: Output.object({ schema }),
            maxRetries: 0,
            abortSignal: timeout,
            maxOutputTokens: 2500,
            system:
              '크리스마스 우체국의 산타야. 자연스럽고 따뜻한 한국어 반말로 짧게 써. 구체적인 장면과 행동을 제안해. 제공된 띠, 오행, 음양, 타로, 궁합은 고정이야. 단정적 예언, 불행, 건강, 돈, 연애 확률, 상호명, 실제 지명, 연락처 요청은 금지야. 제목은 18자 이내, 설명은 60자 이내야. 모든 항목을 한국어로 써.',
            prompt:
              task + ' 예시 구조를 따라 완전히 새로운 내용을 만들어 줘. ' + JSON.stringify(example),
          })
          const data = schema.parse(r.output)
          if (/https?:|\d{3}[- ]?\d{3,4}[- ]?\d{4}|사망|죽음|질병|투자|불행/.test(JSON.stringify(data)))
            throw Error('unsafe content')
          return { ...data, fallback: false }
        } catch (e) {
          if (timeout.aborted || (e as { statusCode?: number }).statusCode) break
        }
      }
  } catch {
    /* No free endpoint available. Use the local reading. */
  }
  return { ...example, fallback: true }
}
export const personal = (a: Profile) =>
  write(
    reading,
    context(a) +
      ' 성향과 타로가 담긴 크리스마스 운세, 2027년의 작은 행운 한 가지, 혼자 하는 집과 외출 미션 각각 오후·노을·저녁 순으로 3단계. outdoor와 together는 각각 외출·함께하는 성향 0~100.',
    localReading(a),
  )
export const compatibility = (a: Profile, b: Profile) =>
  write(
    compat,
    context(a) +
      ' 과 ' +
      context(b) +
      '의 궁합. ' +
      labels[pair(a, b).relation] +
      ' 서로 잘 맞는 점 두 가지와 대화 시작 문장.',
    localCompat(a, b),
  )
export const couple = (a: Profile, b: Profile) =>
  write(
    course,
    context(a) +
      ' 과 ' +
      context(b) +
      '의 첫 만남 크리스마스 데이트. 사람 많은 공개된 장소에서 시작, 대화, 마무리 3단계. tip에 궁합 근거.',
    localCourse(a, b),
  )
