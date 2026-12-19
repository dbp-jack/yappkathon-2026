import Image from 'next/image'
export function Art({
  name,
  alt = '',
  className = '',
  priority = false,
}: {
  name: string
  alt?: string
  className?: string
  priority?: boolean
}) {
  return (
    <Image
      src={'/art/' + name + '.png'}
      alt={alt}
      className={className}
      width={name === 'yappu-letter' ? 1200 : 600}
      height="600"
      priority={priority}
      sizes={
        name === 'yappu-letter' ? '(max-width: 470px) 115vw, 520px' : '(max-width: 470px) 42vw, 200px'
      }
    />
  )
}
export function Stars() {
  return (
    <div className="stars" aria-hidden>
      {Array.from({ length: 58 }, (_, i) => (
        <i
          key={i}
          className={i % 8 === 0 ? 'twinkle' : ''}
          style={{
            left: ((i * 53.37) % 100) + '%',
            top: ((i * 31.79) % 94) + '%',
            width: 2 + (i % 4),
            animationDelay: -(i % 9) * 0.41 + 's',
            opacity: 0.28 + (i % 7) / 11,
          }}
        />
      ))}
    </div>
  )
}
export function Lights() {
  return (
    <svg viewBox="0 0 430 114" className="lights" aria-hidden>
      <defs>
        <radialGradient id="shine">
          <stop stopColor="#fff8ce" />
          <stop offset=".2" stopColor="#fff4aa" />
          <stop offset=".35" stopColor="#ffbf41" stopOpacity=".44" />
          <stop offset="1" stopColor="#ffc025" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="bauble" cx=".3" cy=".25" r=".8">
          <stop stopColor="#ffb986" />
          <stop offset=".38" stopColor="#f75535" />
          <stop offset="1" stopColor="#a40f22" />
        </radialGradient>
        <path id="goldstar" d="M0-13 3-4 13-3 5 3 8 13 0 7-8 13-5 3-13-3-3-4Z" fill="#ffcc63" />
      </defs>
      <path d="M-7 44Q88 34 140 -8M290 -8Q342 34 437 44" stroke="#082722" strokeWidth="2" fill="none" />
      {[0, 1].map((i) => (
        <g key={i} transform={i ? 'translate(430 0) scale(-1 1)' : ''}>
          {Array.from({ length: 13 }, (_, j) => (
            <g
              key={j}
              transform={
                'translate(' +
                (j * 11 - 6) +
                ' ' +
                (7 - j * j * 0.12) +
                ') rotate(' +
                ((j % 3) * 14 - 13) +
                ')'
              }
            >
              <path
                d="M-8 -15Q0 4 -11 31Q1 23 4 7Q9 20 20 23Q17 9 7 -10"
                fill={['#15684a', '#06523c', '#236449'][j % 3]}
              />
            </g>
          ))}
          <path d="M27 24v43M104 3v38" stroke="#d8b95d" strokeWidth="1" />
          <rect x="23" y="62" width="8" height="7" rx="2" fill="#fbcd64" />
          <circle cx="27" cy="81" r="15" fill="url(#bauble)" />
          <path d="M13 80q14 7 28 0m-27 5q13 6 26 0" fill="none" stroke="#ffd990" strokeWidth="1.6" />
          <use href="#goldstar" transform="translate(104 47) rotate(12)" />
          {[8, 47, 77, 126].map((x, j) => (
            <g key={j} transform={'translate(' + x + ' ' + (45 - x * x * 0.0022) + ')'}>
              <circle r="21" fill="url(#shine)" />
              <circle r="4.5" fill="#fff7c4" />
            </g>
          ))}
        </g>
      ))}
    </svg>
  )
}
export function Snow() {
  return (
    <svg className="snow" viewBox="0 0 430 268" preserveAspectRatio="none" aria-hidden>
      <defs>
        <g id="fir">
          <rect x="-4" y="-30" width="8" height="32" fill="#75543f" />
          {[0, 1, 2, 3].map((n) => (
            <g key={n} transform={'translate(0 ' + (-n * 21 - 8) + ') scale(' + (1 - n * 0.155) + ')'}>
              <path
                d="M0 -64 Q-10 -26 -38 -5Q-33 0 -16 -3 Q1 5 16 -3Q32 0 38 -5 Q10 -26 0 -64"
                fill={n % 2 ? '#1f6456' : '#175449'}
              />
              <path
                d="M0 -64Q-8 -32 -30 -16Q-33 -8 -18 -13Q-13 -6 -4 -13Q1 -5 13 -13Q21 -7 31 -16Q10 -31 0 -64"
                fill="#daefed"
              />
              <path d="M0 -64Q-9 -33 -29 -18Q-6 -29 0 -22Q13 -23 25 -18Q8 -36 0 -64" fill="#fff" />
            </g>
          ))}
        </g>
        <g id="cabin">
          <rect x="-18" y="-24" width="36" height="27" rx="2" fill="#b85838" />
          <rect x="-14" y="-41" width="6" height="16" fill="#8f473a" />
          <path d="M-23 -22L0 -43 23 -22Z" fill="#713b2e" />
          <path
            d="M-24 -21L0 -43 24 -21"
            stroke="white"
            strokeWidth="6"
            fill="none"
            strokeLinecap="round"
          />
          <rect x="-6" y="-17" width="12" height="14" rx="2" fill="#ffd36f" />
          <path d="M0 -16v12m-6 -6h12" stroke="#b85838" />
        </g>
      </defs>
      <path d="M0 126Q92 106 210 153Q330 139 430 96V268H0" fill="#b2dad6" />
      <use href="#fir" transform="translate(65 138) scale(.78)" />
      <use href="#fir" transform="translate(364 126) scale(.68)" />
      <use href="#fir" transform="translate(402 119) scale(.93)" />
      <use href="#cabin" transform="translate(383 139) scale(1.15)" />
      <use href="#cabin" transform="translate(43 140) scale(1.25)" />
      <path d="M0 138Q90 134 205 166Q353 146 430 133V268H0" fill="#e3f4f2" />
      <use href="#fir" transform="translate(2 178) scale(1.46)" />
      <use href="#fir" transform="translate(436 183) scale(1.31)" />
      <path d="M0 157Q103 183 223 166Q352 151 430 174V269H0" fill="#fdfaf2" />
      <path d="M0 190Q135 180 205 201Q341 221 430 174V269H0" fill="#f4f2e9" />
      <path d="M0 185Q138 225 269 202Q358 187 430 205V270H0" fill="#fffcf5" />
    </svg>
  )
}
