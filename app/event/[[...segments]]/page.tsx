import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { EventRoom, EventStart } from '@/components/Event'
import '../event.css'
import '../network.css'

export const metadata: Metadata = {
  title: '우리 모임 궁합 · Santa YAPP',
  description: 'QR로 모임에 들어와 타로 한 장을 뽑고, 내 운세와 우리 모임의 궁합을 확인해요.',
  robots: { index: false, follow: false },
}
export default async function EventPage({ params }: { params: Promise<{ segments?: string[] }> }) {
  const { segments = [] } = await params
  if (!segments.length) return <EventStart />
  const mode = segments[0]
  if (segments.length === 1 && (mode === 'create' || mode === 'join'))
    return <EventStart mode={mode} />
  const host = segments.length === 2 && segments[0] === 'host'
  const code = segments.at(-1)?.toUpperCase()
  if ((!host && segments.length !== 1) || !code || !/^[A-Z0-9]{8}$/.test(code)) notFound()
  return <EventRoom key={host + '-' + code} host={host} code={code} />
}
