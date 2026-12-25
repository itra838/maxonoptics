'use client'
// A dialog with tabs, for groups of features that would crowd the dashboard.
import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

export interface FeatureTab<K extends string> {
  key: K
  label: string
}

export function FeatureSheet<K extends string>({ title, subtitle, tabs = [], tab, onTab, path, footer, onClose, children }: { title: string; subtitle: string; tabs?: readonly FeatureTab<K>[]; tab?: K; onTab?: (k: K) => void; /** the planning steps, for windows on that path */ path?: ReactNode; footer?: ReactNode; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])
  const move = (e: React.KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const next = tabs[(tabs.findIndex((t) => t.key === tab) + step + tabs.length) % tabs.length].key
    onTab?.(next)
    document.getElementById(`sp-tab-${next}`)?.focus()
  }
  return (
    <dialog
      ref={ref}
      aria-labelledby="sp-feature-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
      className={`sp-sheet m-auto ${path ? 'sp-sheet-path' : 'w-[min(760px,calc(100vw-24px))]'} rounded-2xl border border-[var(--sp-border-strong)] bg-[var(--sp-panel)] p-0 text-[var(--sp-text)] shadow-[0_30px_80px_-20px_rgb(0_0_0_/_0.9)]`}
    >
      <header className="sticky top-0 z-10 border-b border-[var(--sp-border)] bg-[var(--sp-panel)] px-4 pt-3 sm:px-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="sp-feature-title" className="text-[18px] font-semibold tracking-[-0.01em]">
              {title}
            </h2>
            <p className="text-[12.5px] text-[var(--sp-text-3)]">{subtitle}</p>
          </div>
          <button type="button" onClick={() => ref.current?.close()} aria-label="Close" className="sp-btn sp-btn-icon shrink-0">
            <X className="size-4" aria-hidden />
          </button>
        </div>
        {path && <div className={`mt-2 ${tabs.length ? '' : 'pb-2'}`}>{path}</div>}
        {tabs.length > 0 && <div role="tablist" aria-label={title} className="sp-tabs mt-2 -mb-px flex gap-1 overflow-x-auto" onKeyDown={move}>
          {tabs.map((t) => (
            <button key={t.key} id={`sp-tab-${t.key}`} type="button" role="tab" aria-selected={tab === t.key} aria-controls="sp-tabpanel" tabIndex={tab === t.key ? 0 : -1} onClick={() => onTab?.(t.key)} className="sp-tab">
              {t.label}
            </button>
          ))}
        </div>}
      </header>
      <div {...(tabs.length ? { id: 'sp-tabpanel', role: 'tabpanel', 'aria-labelledby': `sp-tab-${tab}` } : {})} className="p-4 sm:p-5">
        {children}
      </div>
      {footer}
    </dialog>
  )
}

export function Fact({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="sp-label">{label}</dt>
      <dd className="sp-num mt-0.5 text-[15px] font-medium">{value}</dd>
      {note && <dd className="text-[11.5px] text-pretty text-[var(--sp-text-3)]">{note}</dd>}
    </div>
  )
}
/** Told before anything that needs a dark sky, on nights that don't have one. */
export function BrightNight({ kind, night }: { kind: 'sun' | 'twilight' | null; night: string }) {
  if (!kind) return null
  return (
    <p className="rounded-xl border border-[var(--sp-border-strong)] bg-[var(--sp-panel-2)] px-3.5 py-2.5 text-[13px] text-pretty">
      {kind === 'sun' ? `The Sun doesn’t set here on ${night}, so nothing but the Sun, the Moon and the brightest planets can be seen.` : `It doesn’t get fully dark here on ${night}: only bright objects show in the twilight.`}
    </p>
  )
}
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
export const Note = ({ children }: { children: ReactNode }) => <p className="text-[12px] text-pretty text-[var(--sp-text-3)]">{children}</p>

export function Choice<T extends string | number>({ label, options, value, onChange }: { label: string; options: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="sp-seg flex-wrap" role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  )
}
