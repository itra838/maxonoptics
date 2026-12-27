import { Suspense } from 'react'
import { Crumbs } from '@/components/store/bits'
import { PartsList } from '@/components/store/PartsList'
import { pageMeta } from '@/lib/seo/meta'

export const metadata = pageMeta({ path: '/list', title: 'Parts list', description: 'A list of parts from MaxonOptics, with today\'s prices. Print it, send it on or put it in your cart.' })

export default function Page() {
  return (
    <div className="wrap max-w-[980px]! pb-16">
      <Crumbs trail={[{ href: '/', label: 'Home' }, { label: 'Parts list' }]} data={false} />
      <h1 className="h-page mb-4">Parts list</h1>
      <Suspense fallback={<p className="dim min-h-[50vh]">Loading the list</p>}><PartsList /></Suspense>
    </div>
  )
}
