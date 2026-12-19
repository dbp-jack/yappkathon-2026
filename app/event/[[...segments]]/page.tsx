import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { EventRoom, EventStart } from '@/components/Event'
import '../event.css'

export const metadata: Metadata = {
  title: '산타의 궁합 게임 · Santa YAPP',
  description: '현장에서 QR로 만나 둘만의 궁합을 확인하고 밸런스 게임을 즐겨요.',
  robots: { index: false, follow: false },
}
export default async function EventPage({ params }: { params: Promise<{ segments?: string[] }> }) {
  const { segments = [] } = await params
  if (!segments.length) return <EventStart />
  const host = segments.length === 2 && segments[0] === 'host'
  const code = segments.at(-1)?.toUpperCase()
  if ((!host && segments.length !== 1) || !code || !/^[A-Z0-9]{8}$/.test(code)) notFound()
  return <EventRoom key={host + '-' + code} host={host} code={code} />
}
