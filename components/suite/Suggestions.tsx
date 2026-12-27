'use client'
// "What would help": the quiet list of suggestions every tool shares. Text only, no pictures and no
// cart button. It leads with the reason, then what costs nothing, then a button that only opens the
// product page, where the full specs are. Hiding one sticks in this browser.
import Link from 'next/link'
import { useMemo, useSyncExternalStore, type ReactNode } from 'react'
import { useCart, useRig } from '@/components/store/client'
import type { Suggestion } from '@/lib/suggest/core'
import { rememberReason } from '@/lib/suggest/reason'

const KEY = 'maxon.suggestions.hidden.v1'
const NONE: string[] = []
let hidden: string[] | null = null
const listeners = new Set<() => void>()
function read(): string[] {
  if (hidden === null) {
    try {
      const v: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? '[]')
      hidden = Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 50) : NONE
    } catch {
      hidden = NONE
    }
  }
  return hidden
}
function write(next: string[]) {
  hidden = next
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // Private browsing: hidden for this visit only.
  }
  listeners.forEach((l) => l())
}
const subscribe = (cb: () => void) => {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

const LEAD: Record<Suggestion['kind'], string> = { add: 'Worth a look', swap: 'Better suited', tip: 'Costs nothing' }

export function Suggestions<T extends Suggestion>({ list, className = '', heading = 'What would help', empty, action, note, newTab = false }: {
  list: T[]
  className?: string
  heading?: string
  /** Shown when there is nothing to suggest. Without it the whole section disappears. */
  empty?: string
  /** Something to do with a suggestion inside the tool */
  action?: (s: T) => ReactNode
  note?: ReactNode
  /** Opens products in a new tab, where leaving the page would lose what is on it, such as an opened photo */
  newTab?: boolean
}) {
  const off = useSyncExternalStore(subscribe, read, () => NONE)
  const rig = useRig()
  const { cart } = useCart()
  // Never suggest what someone already has in their rig or cart.
  const have = useMemo(() => new Set([...rig.handles, ...(cart?.lines.nodes.map((l) => l.merchandise.product.handle) ?? [])]), [rig.handles, cart])
  const open = list.filter((s) => !s.picks.length || !s.picks.every((p) => have.has(p.handle)))
  const shown = open.filter((s) => !off.includes(s.id))
  const away = open.filter((s) => off.includes(s.id))
  if (!open.length && !empty && !note) return null
  return (
    <section className={`sug ${className}`} aria-labelledby="sug-h">
      <div className="sug-head">
        <h2 id="sug-h">{heading}</h2>
        {away.length > 0 && <button type="button" className="sug-link" onClick={() => write(read().filter((id) => !away.some((s) => s.id === id)))}>Show {away.length} hidden</button>}
      </div>
      {note}
      {shown.length === 0 && away.length === 0 && empty && <p className="sug-empty">{empty}</p>}
      {shown.length > 0 && (
        <ul>
          {shown.map((s) => (
            <li key={s.id}>
              <div className="sug-text">
                <h3>{s.title}</h3>
                <p>{s.why}</p>
                {s.free && <p className="sug-free"><b>Try first, for free:</b> {s.free}</p>}
              </div>
              <div className="sug-side">
                <p className="sug-lead">{LEAD[s.kind]}</p>
                {s.picks.map((p) => (
                  <div key={p.handle} className="sug-pick">
                    <p className="sug-name">{p.title}{p.version && `, ${p.version}`}</p>
                    <p className="sug-price">{p.price}. {p.stock}.</p>
                    <Link href={p.href} className="sug-btn" target={newTab ? '_blank' : undefined} onClick={() => rememberReason(p.handle, s, newTab)} aria-label={`View product: ${p.title}${p.version && `, ${p.version}`}${newTab ? ', opens in a new tab' : ''}`}>View product</Link>
                  </div>
                ))}
                <div className="sug-actions">
                  {action?.(s)}
                  <button type="button" className="sug-link" aria-label={`Hide this suggestion: ${s.title}`} onClick={() => write([...new Set([...read(), s.id])])}>Hide</button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
