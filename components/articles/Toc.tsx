'use client'
import { useEffect, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { Heading } from '@/lib/articles/content'

export function Toc({ headings }: { headings: Heading[] }) {
  const [here, setHere] = useState(headings[0]?.id)
  useEffect(() => {
    const seen = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) setHere(e.target.id) }, { rootMargin: '-100px 0px -65% 0px' })
    headings.forEach((h) => { const el = document.getElementById(h.id); if (el) seen.observe(el) })
    return () => seen.disconnect()
  }, [headings])
  const list = <ol>{headings.map((h) => <li key={h.id}><a href={`#${h.id}`} aria-current={here === h.id ? 'true' : undefined}>{h.text}</a></li>)}</ol>
  return (
    <nav aria-label="On this page" className="toc">
      <div className="toc-wide"><p className="font-[650]">On this page</p>{list}</div>
      <details className="facet toc-small"><summary>On this page<ChevronDown className="size-4" strokeWidth={1.75} aria-hidden /></summary>{list}</details>
    </nav>
  )
}
