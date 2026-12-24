'use client'
// Tutorial for the instrument-style tools. A frame follows each part of the page while a small card
// explains it. The framed controls stay usable, and "try it" steps move on once you have used them.
// Opens by itself on the first visit, and again from "Replay tutorial".
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'

export interface ToolTourStep {
  /** Matches data-tour on the page */
  anchor: string
  title: string
  body: string
  try?: { hint: string }
}
export interface ToolTourConfig {
  /** localStorage key that remembers the tutorial was seen */
  key: string
  steps: ToolTourStep[]
}

const listeners = new Set<() => void>()
const seenNow = new Set<string>()
function readSeen(key: string): boolean {
  if (seenNow.has(key)) return true
  try {
    return window.localStorage.getItem(key) === '1'
  } catch {
    return true // Storage blocked: do not open it on every visit.
  }
}
const subscribe = (cb: () => void) => {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}
/** Null while rendering on the server */
export const useTourSeen = (key: string): boolean | null => useSyncExternalStore(subscribe, () => readSeen(key), () => null)
function markSeen(key: string) {
  seenNow.add(key)
  try {
    window.localStorage.setItem(key, '1')
  } catch {}
  listeners.forEach((l) => l())
}

const find = (anchor: string) => document.querySelector<HTMLElement>(`[data-tour="${anchor}"]`)
const PAD = 8
const GAP = 14

/** Waits a frame before looking for its parts: some only appear together with the tutorial, once the browser's saved data is read. */
export function ToolTour({ config, onDone }: { config: ToolTourConfig; onDone: () => void }) {
  const [steps, setSteps] = useState<ToolTourStep[] | null>(null)
  useEffect(() => {
    const raf = requestAnimationFrame(() => setSteps(config.steps.filter((s) => find(s.anchor))))
    return () => cancelAnimationFrame(raf)
  }, [config])
  return steps && <TourCard config={config} steps={steps} onDone={onDone} />
}

function TourCard({ config, steps, onDone }: { config: ToolTourConfig; steps: ToolTourStep[]; onDone: () => void }) {
  const [i, setI] = useState(0)
  const [used, setUsed] = useState(false)
  const [box, setBox] = useState<{ top: number; left: number; width: number; height: number; vw: number; vh: number } | null>(null)
  const [cardH, setCardH] = useState(220)
  const card = useRef<HTMLDivElement>(null)
  const step = steps[i]

  const finish = () => {
    markSeen(config.key)
    onDone()
  }
  const go = (n: number) => {
    setUsed(false)
    if (n >= steps.length) finish()
    else setI(Math.max(0, n))
  }

  useLayoutEffect(() => {
    const el = step && find(step.anchor)
    if (!el) return
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    // A part taller than the screen starts at its top, with room left for the card below.
    const tall = el.offsetHeight > window.innerHeight * 0.55
    window.scrollBy({ top: tall ? el.getBoundingClientRect().top - 24 : el.getBoundingClientRect().top - (window.innerHeight - el.offsetHeight) / 3, behavior: calm ? 'auto' : 'smooth' })
    let last = ''
    const measure = () => {
      const r = el.getBoundingClientRect()
      const next = { top: Math.round(r.top), left: Math.round(r.left), width: Math.round(r.width), height: Math.round(r.height), vw: document.documentElement.clientWidth, vh: window.innerHeight }
      const key = Object.values(next).join()
      if (key !== last) {
        last = key
        setBox(next)
      }
      if (card.current) setCardH(card.current.offsetHeight)
    }
    // Once at once, then every frame while the page scrolls and the tool changes size.
    measure()
    let raf = 0
    const tick = () => {
      measure()
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [step])

  useEffect(() => {
    card.current?.focus({ preventScroll: true })
  }, [i])

  // Waits for a pause in the typing or dragging, so a half-entered number does not end the step.
  useEffect(() => {
    const el = step?.try && find(step.anchor)
    if (!el) return
    let timer = 0
    const onInput = () => {
      setUsed(true)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => go(i + 1), 2200)
    }
    el.addEventListener('input', onInput)
    return () => {
      window.clearTimeout(timer)
      el.removeEventListener('input', onInput)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return finish()
      // Arrow keys belong to the field while one has focus.
      if (e.target instanceof Element && e.target.closest('input, select, textarea')) return
      if (e.key === 'ArrowRight') go(i + 1)
      else if (e.key === 'ArrowLeft') go(i - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!step) return null
  const vw = box?.vw ?? 1200
  const vh = box?.vh ?? 800
  const width = Math.min(360, vw - 24)
  const ring = box && { top: box.top - PAD, left: Math.max(2, box.left - PAD), width: Math.min(vw - 4, box.width + PAD * 2), height: box.height + PAD * 2 }
  let top = vh - cardH - 16
  let left = (vw - width) / 2
  if (ring) {
    left = Math.min(Math.max(12, ring.left), vw - width - 12)
    const below = ring.top + ring.height + GAP
    const right = ring.left + ring.width + GAP
    if (below + cardH < vh) top = below
    else if (ring.top - GAP - cardH > 0) top = ring.top - GAP - cardH
    else if (right + width + 12 < vw) {
      left = right
      top = Math.max(16, ring.top)
    } else if (ring.left - GAP - width > 12) {
      left = ring.left - GAP - width
      top = Math.max(16, ring.top)
    }
  }
  top = Math.max(12, Math.min(vh - cardH - 12, top))

  return (
    <>
      {ring && <div className="bf-tour-ring" style={ring} aria-hidden />}
      <div ref={card} role="dialog" aria-label={`Tutorial, step ${i + 1} of ${steps.length}: ${step.title}`} tabIndex={-1} className="bf-tour-card" style={{ top, left, width }}>
        <div className="bf-tour-top">
          <span className="bf-n">{i + 1} / {steps.length}</span>
          <button type="button" className="bf-link" onClick={finish}>Skip tutorial</button>
        </div>
        <h2>{step.title}</h2>
        <p>{step.body}</p>
        {step.try && <p className="bf-tour-try" aria-live="polite">{used ? 'That’s it. Moving on when you pause.' : step.try.hint}</p>}
        <div className="bf-tour-nav">
          <button type="button" className="bf-btn" disabled={i === 0} onClick={() => go(i - 1)}>Back</button>
          <button type="button" className="bf-btn bf-tour-next" onClick={() => go(i + 1)}>{i === steps.length - 1 ? 'Done' : 'Next'}</button>
        </div>
        <span className="bf-tour-progress" style={{ transform: `scaleX(${(i + 1) / steps.length})` }} aria-hidden />
      </div>
    </>
  )
}
