'use client'
// First-visit walkthrough. A spotlight ring follows each part of the dashboard while a small card
// explains it; the highlighted controls stay usable, and some steps advance when you try them
// (drag the sky, move the time slider). Shown once per browser, replayable from "Guide".
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ArrowLeft, ArrowRight, Check } from 'lucide-react'

const KEY = 'maxon.skyPlanner.tour.v1'

interface Step {
  anchor: string
  title: string
  body: string
  /** Advance automatically once the user does this on the highlighted element. */
  try?: { hint: string; event: 'drag' | 'input' }
}

const STEPS: Step[] = [
  { anchor: 'sky', title: 'Your sky, as it really looks', body: 'This is the sky above you at the chosen time: real stars and constellations, the Moon, clouds and your light pollution.', try: { hint: 'Try it: drag to look around, scroll or pinch to zoom.', event: 'drag' } },
  { anchor: 'sky', title: 'Tap anything to learn about it', body: 'Click a circled object, a planet or the Moon for a photo, a short summary, how hard it is to photograph, and whether you can see it right now.' },
  { anchor: 'time', title: 'Move through the night', body: 'Slide to any time between dusk and dawn. The sky, the rankings and the advice all follow.', try: { hint: 'Try it: drag the slider.', event: 'input' } },
  { anchor: 'conditions', title: 'Tonight’s conditions', body: 'Darkness, Moon, the live forecast and dew risk. In the hour-by-hour chart, flagged hours are too cloudy; click any hour to jump there.' },
  { anchor: 'targets', title: 'What to look at', body: '“Tonight’s best” ranks targets for your sky and gear. “All targets” lists everything, why it isn’t visible now, and when it will be.' },
  { anchor: 'simulator', title: 'Try a different sky', body: 'The sky simulator shows what a darker site, a full Moon or a clear night would change.' },
  { anchor: 'gear', title: 'Gear that helps tonight', body: 'Suggestions based on tonight’s conditions and your setup, straight from the MaxonOptics catalog.' },
  { anchor: 'edit', title: 'Change your setup any time', body: 'Update your location, time or equipment here. You can replay this guide from the Guide button.' },
]

const listeners = new Set<() => void>()
function readSeen(): boolean {
  try {
    return window.localStorage.getItem(KEY) === '1'
  } catch {
    return true // storage blocked: don't nag on every visit
  }
}
/** true/false once hydrated; null during SSR. */
export function useTourSeen(): boolean | null {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    readSeen,
    () => null,
  )
}
function markSeen() {
  try {
    window.localStorage.setItem(KEY, '1')
  } catch {}
  for (const l of listeners) l()
}

type Rect = { top: number; left: number; width: number; height: number }

export function Tour({ onDone }: { onDone: () => void }) {
  const steps = STEPS
  const [i, setI] = useState(0)
  const [rect, setRect] = useState<Rect | null>(null)
  const [tried, setTried] = useState(false)
  const [vw, setVw] = useState({ w: 1200, h: 800 })
  const cardRef = useRef<HTMLDivElement>(null)
  const step = steps[i]

  const finish = () => {
    markSeen()
    onDone()
  }
  const go = (n: number) => {
    setTried(false)
    if (n >= steps.length) finish()
    else setI(Math.max(0, n))
  }

  // Bring the anchor into view, then track its box every frame (layout shifts, scrolling).
  useLayoutEffect(() => {
    const el = document.querySelector<HTMLElement>(`[data-tour="${step?.anchor}"]`)
    if (!el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' })
    let raf = 0
    let last = ''
    const tick = () => {
      const r = el.getBoundingClientRect()
      const k = `${r.top | 0},${r.left | 0},${r.width | 0},${r.height | 0},${window.innerWidth},${window.innerHeight}`
      if (k !== last) {
        last = k
        setRect({ top: r.top, left: r.left, width: r.width, height: r.height })
        setVw({ w: window.innerWidth, h: window.innerHeight })
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [step?.anchor])

  useEffect(() => {
    cardRef.current?.focus({ preventScroll: true })
  }, [i])

  // "Try it" steps advance once the user actually does the thing.
  useEffect(() => {
    const t = step?.try
    const el = document.querySelector<HTMLElement>(`[data-tour="${step?.anchor}"]`)
    if (!t || !el) return
    let start: { x: number; y: number } | null = null
    let timer = 0
    const done = () => {
      if (timer) return
      setTried(true)
      timer = window.setTimeout(() => go(i + 1), 900)
    }
    const down = (e: PointerEvent) => (start = { x: e.clientX, y: e.clientY })
    const up = (e: PointerEvent) => {
      if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 24) done()
      start = null
    }
    const input = () => done()
    if (t.event === 'drag') {
      el.addEventListener('pointerdown', down)
      window.addEventListener('pointerup', up)
      el.addEventListener('wheel', done, { passive: true })
    } else el.addEventListener('input', input)
    return () => {
      window.clearTimeout(timer)
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointerup', up)
      el.removeEventListener('wheel', done)
      el.removeEventListener('input', input)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return
      if (e.key === 'Escape') finish()
      else if (e.key === 'ArrowRight') go(i + 1)
      else if (e.key === 'ArrowLeft') go(i - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!step) return null
  const pad = 6
  const ring = rect && {
    top: Math.max(4, rect.top - pad),
    left: Math.max(4, rect.left - pad),
    width: Math.min(vw.w - 8, rect.width + pad * 2),
    height: Math.min(vw.h - 8, rect.height + pad * 2),
  }
  // Card below the target if there is room, else above, else pinned inside the bottom of the view.
  const cardW = Math.min(340, vw.w - 24)
  const cardH = 190
  let top = vw.h - cardH - 16
  let left = (vw.w - cardW) / 2
  if (ring) {
    if (ring.top + ring.height + 14 + cardH < vw.h) top = ring.top + ring.height + 14
    else if (ring.top - 14 - cardH > 0) top = ring.top - 14 - cardH
    else top = Math.min(vw.h - cardH - 16, ring.top + ring.height - cardH - 16)
    left = Math.min(Math.max(12, ring.left + ring.width / 2 - cardW / 2), vw.w - cardW - 12)
  }

  return (
    <>
      {ring && <div className="sp-tour-ring" style={ring} aria-hidden />}
      <div
        ref={cardRef}
        role="dialog"
        aria-label={`Guide, step ${i + 1} of ${steps.length}: ${step.title}`}
        tabIndex={-1}
        className="sp-tour-card rounded-xl border border-[var(--sp-border-strong)] bg-[var(--sp-panel)] p-4 shadow-[0_24px_60px_-16px_rgb(0_0_0_/_0.9)] outline-none"
        style={{ top, left, width: cardW }}
      >
        <div className="flex items-center justify-between">
          <span className="sp-num text-[11px] tracking-[0.08em] text-[var(--sp-text-3)] uppercase">
            {i + 1} / {steps.length}
          </span>
          <button type="button" className="text-[12px] text-[var(--sp-text-3)] hover:text-[var(--sp-text-2)]" onClick={finish}>
            Skip guide
          </button>
        </div>
        <h2 className="mt-1.5 text-[15px] font-semibold">{step.title}</h2>
        <p className="mt-1 text-[13px] leading-relaxed text-[var(--sp-text-2)]">{step.body}</p>
        {step.try && (
          <p className="mt-2 flex items-center gap-1.5 text-[12.5px]" style={{ color: tried ? 'var(--sp-good)' : 'var(--sp-accent-hi)' }} aria-live="polite">
            {tried ? (
              <>
                <Check className="size-3.5" aria-hidden /> Nice, that’s it.
              </>
            ) : (
              step.try.hint
            )}
          </p>
        )}
        <div className="mt-3 flex items-center justify-between">
          <div className="flex gap-1" aria-hidden>
            {steps.map((_, k) => (
              <span key={k} className="h-1 rounded-full transition-[width,background-color] duration-200" style={{ width: k === i ? 14 : 5, background: k <= i ? 'var(--sp-accent)' : 'var(--sp-border-strong)' }} />
            ))}
          </div>
          <div className="flex gap-1.5">
            {i > 0 && (
              <button type="button" className="sp-btn sp-btn-sm sp-btn-ghost" onClick={() => go(i - 1)} aria-label="Previous step">
                <ArrowLeft className="size-3.5" aria-hidden />
              </button>
            )}
            <button type="button" className="sp-btn sp-btn-sm sp-btn-primary" onClick={() => go(i + 1)}>
              {i === steps.length - 1 ? 'Done' : 'Next'}
              {i < steps.length - 1 && <ArrowRight className="size-3.5" aria-hidden />}
            </button>
          </div>
        </div>
      </div>
    </>
  )
}
