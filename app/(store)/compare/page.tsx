import type { Metadata } from 'next'
import { Crumbs } from '@/components/store/bits'
import { Compare } from '@/components/store/Compare'

export const metadata: Metadata = { title: 'Compare products', robots: { index: false } }

export default function Page() {
  return (
    <div className="wrap">
      <Crumbs trail={[{ href: '/', label: 'Home' }, { label: 'Compare' }]} />
      <h1 className="h-page mb-6">Compare products</h1>
      <Compare />
    </div>
  )
}
