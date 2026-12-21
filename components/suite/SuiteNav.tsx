'use client'
// Way back from any tool: to the suite menu, and to the store. Rendered once by app/tools/layout.tsx,
// over the top 44px of the page, so tools leave that strip clear.
import Link from 'next/link'
import { useSelectedLayoutSegment } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'

const LINK =
  'inline-flex h-11 items-center gap-1.5 text-[13px] text-[#aab6d3] hover:text-white focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[#8fb2ff]'

export function SuiteNav() {
  const onMenu = useSelectedLayoutSegment() === null
  return (
    <nav aria-label="Suite" className="suite-nav pointer-events-none absolute inset-x-0 top-0 z-20 flex justify-between px-4 font-sans sm:px-5 print:hidden *:pointer-events-auto">
      {onMenu ? <span /> : (
        <Link href="/tools" className={LINK}>
          <ArrowLeft className="size-3.5" strokeWidth={1.5} aria-hidden />
          All tools
        </Link>
      )}
      <Link href="/" className={LINK}>Back to store</Link>
    </nav>
  )
}
