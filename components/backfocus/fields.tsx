'use client'
// Small controls shared across the instrument.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

const parse = (raw: string) => {
  const s = raw.trim().replace(',', '.').replace('−', '-')
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : null
}
const show = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v))

/** Decimal field. Accepts a comma or a point, commits while typing, and reports undefined when cleared. */
export function NumField({ value, onChange, label, min = 0, max = 500, unit = 'mm', placeholder, showLabel, digits }: {
  value: number | null | undefined
  onChange: (v: number | undefined) => void
  label: string
  min?: number
  max?: number
  unit?: string
  placeholder?: string
  /** Visible label. Without it, `label` names the field for assistive tech. */
  showLabel?: string
  /** Pads the resting value, so columns of figures align */
  digits?: number
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const id = useId()
  const parsed = draft === null ? null : parse(draft)
  const bad = draft !== null && draft.trim() !== '' && (parsed === null || parsed < min || parsed > max)
  const padded = typeof value === 'number' && digits !== undefined && Number(value.toFixed(digits)) === value ? value.toFixed(digits) : show(value)
  return (
    <span className="bf-stack">
      {showLabel && <label htmlFor={id} className="bf-field-label">{showLabel}</label>}
      <span className="bf-input-wrap">
        <input
          id={id} className="bf-input bf-n" type="text" inputMode="decimal" autoComplete="off"
          aria-label={showLabel ? undefined : label} aria-invalid={bad || undefined} aria-describedby={bad ? `${id}-e` : undefined}
          placeholder={placeholder} value={draft ?? padded}
          onFocus={(e) => {
            setDraft(show(value))
            const el = e.currentTarget
            requestAnimationFrame(() => el.select())
          }}
          onChange={(e) => {
            const raw = e.target.value
            setDraft(raw)
            if (raw.trim() === '') return onChange(undefined)
            const n = parse(raw)
            if (n !== null && n >= min && n <= max) onChange(n)
          }}
          onBlur={() => setDraft(null)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
        />
        {unit && <span className="bf-unit" aria-hidden>{unit}</span>}
      </span>
      {bad && <span id={`${id}-e`} className="bf-error" role="alert">Enter {min} to {max}</span>}
    </span>
  )
}

export function TextField({ value, onChange, label, max, placeholder }: {
  value: string
  onChange: (v: string) => void
  label: string
  max: number
  placeholder?: string
}) {
  const id = useId()
  return (
    <span className="bf-stack">
      <label htmlFor={id} className="bf-field-label">{label}</label>
      <input id={id} className="bf-input" type="text" maxLength={max} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
    </span>
  )
}

export function Select({ value, onChange, label, children, showLabel, className = '' }: {
  value: string
  onChange: (v: string) => void
  label: string
  children: ReactNode
  showLabel?: boolean
  className?: string
}) {
  const id = useId()
  return (
    <span className={`bf-stack ${className}`}>
      {showLabel && <label htmlFor={id} className="bf-field-label">{label}</label>}
      <select id={id} className="bf-select" aria-label={showLabel ? undefined : label} value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
    </span>
  )
}

export function Choice<T extends string>({ legend, value, onChange, options }: {
  legend: string
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode }[]
}) {
  const name = useId()
  return (
    <fieldset className="bf-choice">
      <legend>{legend}</legend>
      {options.map((o) => (
        <label key={o.value}>
          <input type="radio" name={name} checked={value === o.value} onChange={() => onChange(o.value)} />
          <span>{o.label}</span>
        </label>
      ))}
    </fieldset>
  )
}

export const Unverified = () => <span className="bf-unverified">[UNVERIFIED]</span>

export function Drawer({ title, hint, children, onOpen }: { title: string; hint?: string; children: ReactNode; onOpen?: () => void }) {
  return (
    <details className="bf-drawer" onToggle={(e) => e.currentTarget.open && onOpen?.()}>
      <summary>
        <h2>{title}</h2>
        {hint && <span className="bf-drawer-hint">{hint}</span>}
        <svg className="bf-drawer-mark" viewBox="0 0 16 16" aria-hidden>
          <path d="M2 8h12" />
          <path className="v" d="M8 2v12" />
        </svg>
      </summary>
      <div className="bf-drawer-body">{children}</div>
    </details>
  )
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // The clipboard API needs a secure page; fall back to a selection copy.
    const el = document.createElement('textarea')
    el.value = text
    el.style.cssText = 'position:fixed;opacity:0'
    document.body.append(el)
    el.select()
    const ok = document.execCommand('copy')
    el.remove()
    return ok
  }
}

export function CopyButton({ text, children, primary }: { text: string; children: string; primary?: boolean }) {
  const [state, setState] = useState<'idle' | 'done' | 'failed'>('idle')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <button
      type="button"
      className={`bf-btn ${primary ? 'bf-btn-primary' : ''}`}
      onClick={async () => {
        setState((await copyText(text)) ? 'done' : 'failed')
        clearTimeout(timer.current)
        timer.current = setTimeout(() => setState('idle'), 2000)
      }}
    >
      {/* Both labels share one cell, so the button never changes width. */}
      <span className="bf-swap">
        <span data-on={state === 'idle'}>{children}</span>
        <span data-on={state !== 'idle'} aria-live="polite">{state === 'done' ? 'Copied' : state === 'failed' ? 'Copy failed' : ''}</span>
      </span>
    </button>
  )
}
