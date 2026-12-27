// Says the page is gone, then offers the ways people usually mean to go.
import Link from 'next/link'
import { ArrowRight, Search } from 'lucide-react'
import { TOOLS } from '@/lib/store/site'

const WAYS = [
  ['/collections/telescopes', 'Telescopes', 'And cameras, mounts, filters and the parts between them'],
  ['/choose', 'Help me choose', 'Four questions, then two or three answers'],
  ['/setups', 'Complete setups', 'Every part already checked against the others'],
  ['/tools', `${TOOLS.length} free tools`, 'Sky map, power check, spacing and more'],
  ['/articles', 'Articles', 'Plain answers, with their sources'],
  ['/help', 'Help and policies', 'Shipping, returns, warranty and contact'],
]

export function NotFound() {
  return (
    <div className="wrap py-10 md:py-16">
      <h1 className="h-page">We can&apos;t find that page</h1>
      <p className="dim prose mt-1.5">The address may have changed, or the product may no longer be sold. Search for it, or start from one of these.</p>
      <form action="/search" role="search" className="mt-5 flex max-w-[560px] gap-2">
        <input name="q" type="search" required aria-label="Search the site" placeholder="Search products, tools, help" className="field min-w-0 flex-1" />
        <button type="submit" className="btn btn-act"><Search className="size-4" strokeWidth={2} aria-hidden />Search</button>
      </form>
      <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {WAYS.map(([href, title, text]) => <li key={href}><Link href={href} className="group flex h-full items-center justify-between gap-3 rounded-lg border border-[var(--line)] p-4"><span><b className="font-[650] group-hover:underline">{title}</b><span className="small dim block">{text}</span></span><ArrowRight className="size-4 shrink-0 text-[var(--act)]" strokeWidth={2} aria-hidden /></Link></li>)}
      </ul>
    </div>
  )
}
