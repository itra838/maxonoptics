'use client'
// The planning steps: the same bar on the main page and in every window of the path, and a line at the
// bottom of each window with the step before and the step after.
import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Check } from 'lucide-react'
import type { PlanStep, StepId } from '@/lib/sky-planner/plan-path'

export interface PathState {
  steps: PlanStep[]
  /** steps already settled for this target or night */
  done: ReadonlySet<StepId>
  /** the target being planned */
  target: string | null
  /** targets on the list */
  listed: number
  go: (id: StepId) => void
}
/** Null while the visitor has the planning steps hidden: then every window stands on its own. */
export const PathContext = createContext<PathState | null>(null)
export const usePath = () => useContext(PathContext)

/** `go`, when given, runs instead of the usual jump, so a window can save its work first. */
export function PathBar({ current, go, className = '' }: { current: StepId; go?: (id: StepId) => void; className?: string }) {
  const path = usePath()
  const row = useRef<HTMLOListElement>(null)
  // On a phone the row is wider than the screen: keep the current step in sight.
  useEffect(() => {
    // A frame later: the window around it opens after this runs, and has no size before.
    const raf = requestAnimationFrame(() => {
      const ol = row.current
      const li = ol?.querySelector<HTMLElement>('[aria-current]')?.parentElement
      if (ol && li) ol.scrollLeft = li.offsetLeft - (ol.clientWidth - li.offsetWidth) / 2
    })
    return () => cancelAnimationFrame(raf)
  }, [current])
  if (!path) return null
  return (
    <nav aria-label="Planning steps" className={`min-w-0 ${className}`}>
      <ol ref={row} className="sp-path">
        {path.steps.map((s, i) => {
          const here = s.id === current
          const done = !here && path.done.has(s.id)
          return (
            <li key={s.id}>
              <button type="button" className="sp-path-step" data-tour={`step-${s.id}`} data-done={done || undefined} aria-current={here ? 'step' : undefined} onClick={() => (go ?? path.go)(s.id)}>
                <span className="sp-path-dot sp-num" aria-hidden>{done ? <Check className="size-3" /> : i + 1}</span>
                {s.label}
                {s.id === 'list' && path.listed > 0 && <span className="sp-num text-[var(--sp-text-3)]"><span className="sr-only">, </span>{path.listed}<span className="sr-only"> saved</span></span>}
                {done && <span className="sr-only">, done</span>}
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

/** The bottom line of a window: back, anything extra, and the next step. */
export function PathFooter({ back, next, children }: { back: { label: string; onClick: () => void } | null; next: { label: string; onClick: () => void } | null; children?: ReactNode }) {
  return (
    <div className="sticky bottom-0 mt-auto z-10 flex items-center gap-2 border-t border-[var(--sp-border)] bg-[var(--sp-panel)] px-4 py-2.5 pb-[max(10px,env(safe-area-inset-bottom))] sm:px-5">
      {back && (
        <button type="button" className="sp-btn sp-btn-ghost -ml-2 px-2.5" onClick={back.onClick} aria-label={`Back: ${back.label}`}>
          <ArrowLeft className="size-4 shrink-0" aria-hidden />
          <span className="max-sm:hidden">{back.label}</span>
        </button>
      )}
      <span className="flex-1" />
      {children}
      {next && (
        <button type="button" className="sp-btn sp-btn-primary min-w-0" onClick={next.onClick}>
          <span className="truncate">{next.label}</span>
          <ArrowRight className="size-4 shrink-0" aria-hidden />
        </button>
      )}
    </div>
  )
}
