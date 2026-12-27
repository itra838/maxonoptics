'use client'
// The pictures of one product: a row that swipes, with a small button for each.
import { useRef, useState } from 'react'

export interface Slide { id: string; label: string; body: React.ReactNode; /** What the small button shows. Without one it shows the label */ thumb?: React.ReactNode }

export function Gallery({ slides, title }: { slides: Slide[]; title: string }) {
  const track = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState(0)
  const show = (k: number) => {
    const t = track.current
    t?.scrollTo({ left: k * t.clientWidth, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }
  if (slides.length < 2) return <div className="shot plate rounded-lg">{slides[0]?.body}</div>
  return (
    <>
      <div ref={track} className="shots rounded-lg" role="region" aria-label={`Pictures of the ${title}`} tabIndex={0} onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}>
        {slides.map((s) => <div key={s.id} className="shot plate" role="group" aria-label={s.label}>{s.body}</div>)}
      </div>
      <div className="shot-tabs">
        {slides.map((s, k) => <button key={s.id} type="button" aria-label={`Show ${s.label}`} aria-current={k === at || undefined} className={s.thumb ? 'plate' : 'shot-soon'} onClick={() => show(k)}>{s.thumb ?? s.label}</button>)}
      </div>
    </>
  )
}
