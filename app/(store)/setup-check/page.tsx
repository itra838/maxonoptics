import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import { Crumbs } from '@/components/store/bits'
import { SetupCheckForm } from '@/components/store/SetupCheckForm'

export const metadata: Metadata = { title: 'Ask for a setup check', description: 'List what you own and what you want to add, and find out whether it works together.', alternates: { canonical: '/setup-check' } }

export default function Page() {
  return (
    <div className="wrap grid gap-x-16 gap-y-8 pb-16 lg:grid-cols-[1fr_340px]">
      <div>
        <Crumbs trail={[{ href: '/', label: 'Home' }, { label: 'Setup check' }]} />
        <h1 className="h-page">Ask for a setup check</h1>
        <p className="dim prose mb-7 mt-1">One wrong adapter costs a clear night. List your gear before you order the part that connects it.</p>
        <Suspense fallback={<div className="min-h-[520px]" />}><SetupCheckForm /></Suspense>
      </div>
      <aside className="self-start rounded-lg bg-[var(--wash)] p-5 lg:mt-14">
        <h2 className="h-sub">Want an answer now?</h2>
        <p className="mt-2">Add your gear to <Link href="/rig" className="link">My rig</Link>. It checks load, threads, sensor size, spacing and power on the spot.</p>
        <p className="mt-3">For an unusual train of adapters, the <Link href="/tools/backfocus" className="link">Backfocus calculator</Link> works to a tenth of a millimeter.</p>
      </aside>
    </div>
  )
}
