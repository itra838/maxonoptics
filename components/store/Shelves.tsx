'use client'
// Tabs over rows of products. The rows are rendered on the server and arrive as children.
import Link from 'next/link'
import { useId, useRef, useState } from 'react'

export function Shelves({ label, shelves }: { label: string; shelves: { id: string; title: string; body: React.ReactNode; more?: string }[] }) {
  const [at, setAt] = useState(0)
  const id = useId()
  const tabs = useRef<HTMLDivElement>(null)
  const go = (k: number) => { const next = (k + shelves.length) % shelves.length; setAt(next); tabs.current?.querySelectorAll<HTMLElement>('[role=tab]')[next]?.focus() }
  return (
    <>
      <div ref={tabs} role="tablist" aria-label={label} className="shelf-tabs">
        {shelves.map((s, k) => (
          <button
            key={s.id} type="button" role="tab" id={`${id}-t${k}`} aria-selected={k === at} aria-controls={`${id}-p${k}`} tabIndex={k === at ? 0 : -1} onClick={() => setAt(k)}
            onKeyDown={(e) => { const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: shelves.length - 1 }[e.key]; if (to !== undefined) { e.preventDefault(); go(to) } }}
          >{s.title}</button>
        ))}
      </div>
      {shelves.map((s, k) => <div key={s.id} role="tabpanel" id={`${id}-p${k}`} aria-labelledby={`${id}-t${k}`} hidden={k !== at}>{s.body}{s.more && <p className="mt-2"><Link href={s.more} className="link inline-flex min-h-11 items-center">{s.id === 'sale' ? 'See everything on sale' : `See all in ${s.title}`}</Link></p>}</div>)}
    </>
  )
}
