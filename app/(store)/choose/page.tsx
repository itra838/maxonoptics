import { Suspense } from 'react'
import { Crumbs } from '@/components/store/bits'
import { Chooser } from '@/components/store/Chooser'
import { pageMeta } from '@/lib/seo/meta'

export const metadata = pageMeta({ path: '/choose', title: 'Help me choose a telescope', description: 'Four short questions, then two or three telescopes or complete setups that suit you, with the reasons and what to know before you buy.' })

export default function Page() {
  return (
    <div className="wrap pb-16">
      <Crumbs trail={[{ href: '/', label: 'Home' }, { label: 'Help me choose' }]} />
      <h1 className="h-page">Help me choose</h1>
      <p className="dim prose mb-6 mt-1">Four short questions, then two or three answers with the reasons. No email, no account.</p>
      <Suspense fallback={<div className="min-h-[70vh]" />}><Chooser /></Suspense>
    </div>
  )
}
