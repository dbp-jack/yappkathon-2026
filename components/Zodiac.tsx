import Image from 'next/image'
import { useId } from 'react'
import { animals } from '@/lib/domain'

export function YappuZodiac({
  animal,
  size,
  loading,
}: {
  animal: number
  size: number
  loading?: 'eager' | 'lazy'
}) {
  return (
    <Image
      className="zodiac"
      src={`/art/yappu-zodiac/${String(animal + 1).padStart(2, '0')}.webp`}
      alt={animals[animal] + '띠'}
      width={size}
      height={size}
      loading={loading}
      unoptimized
    />
  )
}

const colors = [
  '#b3afce',
  '#df9d67',
  '#ffa243',
  '#fff5ea',
  '#65c8ae',
  '#9bc873',
  '#b9734b',
  '#fff0d4',
  '#c07e58',
  '#fff9e4',
  '#e3a55e',
  '#feadb6',
]
export function Zodiac({ animal: n, size = 108 }: { animal: number; size?: number }) {
  const uid = useId().replace(/:/g, '')
  const color = colors[n],
    dark = '#402820',
    pink = '#fa918a',
    vanilla = '#fff1d5'
  const scarf = [
    '#d73940',
    '#225d54',
    '#ca3039',
    '#d24255',
    '#bd263d',
    '#cb3854',
    '#0d7866',
    '#ce3346',
    '#138068',
    '#008572',
    '#237e70',
    '#b2334b',
  ][n]
  const fluff = color
  const eyes = n === 6 ? 35 : n === 9 ? 40 : 36
  return (
    <svg
      role="img"
      aria-label={animals[n] + '띠'}
      width={size}
      height={size}
      viewBox="0 0 120 120"
      className="zodiac"
    >
      <defs>
        <linearGradient id={'shade' + uid} x2="0.18" y2="1">
          <stop stopColor="white" stopOpacity=".32" />
          <stop offset=".53" stopColor="white" stopOpacity="0" />
          <stop offset="1" stopColor="#692800" stopOpacity=".18" />
        </linearGradient>
      </defs>
      <ellipse cx="60" cy="110" rx="37" ry="5" fill="#78371e" opacity=".12" />
      <rect x="32" y="69" width="56" height="42" rx="20" fill={color} />
      <ellipse cx="60" cy="95" rx="18" ry="15" fill={vanilla} />
      {[-1, 1].map((t) => (
        <g key={t} transform={'translate(60) scale(' + t + ' 1)'}>
          <ellipse cx="20" cy="104" rx="12" ry="8" fill={fluff} />
          <ellipse cx="27" cy="85" rx="11" ry="13" fill={fluff} />
          {[0, 2, 8].includes(n) && (
            <>
              <circle cx={n === 8 ? 39 : 30} cy={n === 8 ? 52 : 31} r={n === 0 ? 20 : 16} fill={color} />
              <circle
                cx={n === 8 ? 39 : 30}
                cy={n === 8 ? 52 : 31}
                r={n === 0 ? 13 : 10}
                fill={n === 2 ? dark : pink}
              />
            </>
          )}
          {n === 3 && (
            <g transform="rotate(12 19 23)">
              <rect x="7" y="2" width="22" height="53" rx="11" fill={color} />
              <rect x="13" y="9" width="10" height="32" rx="5" fill="#ffc1b6" />
            </g>
          )}
          {[1, 4, 7].includes(n) && (
            <>
              <path d="M15 33Q38 31 33 9Q57 39 24 46" fill="#edb559" />
              <ellipse cx="39" cy="42" rx="16" ry="10" fill={color} transform="rotate(32 39 42)" />
            </>
          )}
          {n === 6 && <path d="M10 37Q31 -13 34 22L32 42" fill={color} />}
          {n === 10 && <path d="M18 29Q41 12 52 46Q61 85 32 69Z" fill="#93512e" />}
          {n === 11 && <path d="M14 33Q42 -1 44 30L39 51" fill={pink} />}
        </g>
      ))}
      {n === 9 && <path d="M43 36Q24 5 49 16Q60 -8 69 16Q99 5 77 38" fill="#ec4836" />}
      {n === 6 && <path d="M39 32Q48 2 74 17L84 39" fill="#744631" />}
      <rect x="21" y="76" width="78" height="18" rx="9" fill={scarf} />
      <path d="M79 86l12 14" stroke={scarf} strokeWidth="13" strokeLinecap="round" />
      <path d="M27 86q33 10 66 0" stroke="#ffdf92" strokeDasharray="3 5" strokeWidth="2" fill="none" />
      <rect
        x={n === 6 ? 24 : 16}
        y={n === 3 ? 30 : 23}
        width={n === 6 ? 72 : 88}
        height={n === 3 ? 52 : 60}
        rx="30"
        fill={fluff}
      />
      <rect
        x={n === 6 ? 24 : 16}
        y={n === 3 ? 30 : 23}
        width={n === 6 ? 72 : 88}
        height={n === 3 ? 52 : 60}
        rx="30"
        fill={'url(#shade' + uid + ')'}
      />
      {n === 7 && (
        <>
          {Array.from({ length: 7 }, (_, i) => (
            <circle key={i} cx={25 + i * 11.6} cy={26 + Math.abs(i - 3) * 4} r="11" fill="#fffaeb" />
          ))}
          <ellipse cx="60" cy="58" rx="31" ry="23" fill="#f1bd90" />
        </>
      )}
      {n === 2 && (
        <path
          d="M46 24l4 12 4-13m2 0 4 16 4-16m2 0 4 13 4-12M17 48l12 5-12 3m86-8-12 5 12 3"
          fill="#82402c"
        />
      )}
      {n === 4 && <path d="M43 31l7-15 10 12 9-16 7 20" fill="#ffcc65" />}
      {n === 8 && <path d="M60 42C24 14 14 76 60 81C106 76 96 14 60 42" fill="#ffdbad" />}
      {n === 6 && <path d="M38 31Q54 7 82 28L59 43 60 32 40 42Z" fill="#673524" />}
      {[0, 1].map((x) => (
        <g key={x}>
          <ellipse cx={x ? 91 : 29} cy="64" rx="7" ry="4" fill="#fc746d" opacity=".56" />
          <ellipse cx={x ? 120 - eyes : eyes} cy="53" rx="4.5" ry="5.6" fill={dark} />
          <circle cx={(x ? 120 - eyes : eyes) - 1.2} cy="51" r="1.4" fill="white" />
        </g>
      ))}
      {[1, 4, 6, 11].includes(n) ? (
        <>
          <ellipse cx="60" cy="66" rx="19" ry="12" fill={n === 11 ? '#fa828c' : vanilla} />
          <path d="M54 64v3m12-3v3" stroke={dark} strokeWidth="3" strokeLinecap="round" />
        </>
      ) : n === 9 ? (
        <path d="M49 62L60 54 71 62 60 71Z" fill="#fba21c" />
      ) : n === 5 ? (
        <path d="M55 65q5 4 10 0m-5 2v7l4 4m-4-4-4 4" stroke="#e2354f" strokeWidth="3" fill="none" />
      ) : (
        <>
          <ellipse cx="60" cy="65" rx="16" ry="11" fill={vanilla} />
          <path d="M54 60Q60 56 66 60Q60 71 54 60" fill={dark} />
          <path
            d="M52 66q4 6 8 0 4 6 8 0"
            stroke={dark}
            strokeWidth="1.7"
            fill="none"
            strokeLinecap="round"
          />
        </>
      )}
      <circle cx="76" cy="89" r="5" fill="#f5bd44" />
      <circle cx="75" cy="87" r="1.8" fill="white" />
    </svg>
  )
}
