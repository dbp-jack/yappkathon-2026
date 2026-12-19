import type { Metadata, Viewport } from 'next'
import 'pretendard/dist/web/variable/pretendardvariable.css'
import '@fontsource/jua/400.css'
import '@fontsource/damion/latin-400.css'
import './style.css'

export const metadata: Metadata = {
  title: '산타의 신년운세 · Santa YAPP',
  description:
    '나의 열두 띠와 타로 한 장으로 여는 크리스마스. 산타가 준비한 하루와 새해 인연을 만나 보세요.',
  openGraph: {
    title: '산타의 신년운세',
    description: '나에게 도착한 크리스마스 편지 한 통',
    images: ['/art/yappu-share.jpg'],
  },
  metadataBase: new URL(
    'https://' + (process.env.VERCEL_PROJECT_PRODUCTION_URL || 'yappkathon-santa-2026.vercel.app'),
  ),
  icons: { icon: '/art/yappu-santa.png' },
}
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#073c37',
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  )
}
