import { redirect } from 'next/navigation'
import App from '@/components/App'

export default async function Page({ params }: { params: Promise<{ page?: string[] }> }) {
  const { page } = await params
  if (page?.[0] === 'input' || page?.[0] === 'tarot') redirect('/event/join')
  return <App />
}
