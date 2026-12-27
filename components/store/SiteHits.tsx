'use client'
// Tools, setups and help pages that match the search, above the products.
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { ArrowRight } from 'lucide-react'
import { searchSite } from '@/lib/store/site-search'
import type { Setup } from '@/lib/store/setups'

export function SiteHits({ setups }: { setups: Pick<Setup, 'slug' | 'name' | 'goal' | 'story'>[] }) {
  const q = (useSearchParams().get('q') ?? '').trim()
  const hits = searchSite(q, setups)
  if (!hits.length) return null
  return (
    <section aria-label="Tools, setups and help" className="mb-7">
      <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {hits.map((h) => <li key={h.href}><Link href={h.href} className="group flex h-full items-center justify-between gap-3 rounded-lg bg-[var(--wash)] p-3.5"><span className="min-w-0"><span className="small dim block">{h.kind}</span><b className="font-[650] group-hover:underline">{h.title}</b><span className="small dim block">{h.text}</span></span><ArrowRight className="size-4 shrink-0 text-[var(--act)]" strokeWidth={2} aria-hidden /></Link></li>)}
      </ul>
    </section>
  )
}
