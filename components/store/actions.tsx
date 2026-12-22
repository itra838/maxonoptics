'use client'
import Link from 'next/link'
import { useState } from 'react'
import { Check, Plus } from 'lucide-react'
import { checkRig, worst } from '@/lib/store/fit'
import type { StoreItem } from '@/lib/store/item'
import { FitLabel } from './bits'
import { cartActions, rigActions, useCompare, useRig } from './client'

/** "Fits your rig" on a card. Says nothing until the shopper has saved some gear. */
export function CardFit({ item }: { item: StoreItem }) {
  const rig = useRig()
  if (!rig.items.length || rig.items.some((r) => r.handle === item.handle)) return null
  const checks = checkRig(item, rig.items)
  const fit = worst(checks)
  if (!fit) return null
  return <p className={`tint-${fit} rounded px-2 py-1`}><FitLabel fit={fit}>{fit === 'fits' ? 'Fits your rig' : fit === 'needs' ? 'Fits your rig with an extra part' : fit === 'no' ? 'Doesn\'t fit your rig' : 'Fit not confirmed'}</FitLabel></p>
}

export function QuickAdd({ item }: { item: StoreItem }) {
  const [busy, setBusy] = useState(false)
  if (item.variants.length > 1) return <Link href={`/products/${item.handle}`} tabIndex={-1} aria-hidden className="btn btn-line btn-sm above">Choose {(item.optionName ?? 'version').toLowerCase()}</Link>
  const v = item.variants[0]
  if (!v.stock.canBuy) return <span className="small dim">Not available now</span>
  return (
    <button type="button" disabled={busy} aria-label={`Add ${item.title} to cart`} className="btn btn-line btn-sm" onClick={async () => { setBusy(true); await cartActions.add([{ merchandiseId: v.id, quantity: 1 }]); setBusy(false) }}>
      {busy ? 'Adding' : 'Add to cart'}
    </button>
  )
}

export function CompareToggle({ handle, title, bare = false }: { handle: string; title: string; bare?: boolean }) {
  const { list, toggle } = useCompare()
  return (
    <label className="above inline-flex min-h-9 items-center gap-1.5 small">
      <input type="checkbox" className="check !size-4" checked={list.includes(handle)} onChange={() => toggle(handle)} />{!bare && 'Compare'}<span className="sr">{bare && 'Compare'} {title}</span>
    </label>
  )
}

export function RigButton({ handle, className = 'btn btn-line' }: { handle: string; className?: string }) {
  const { handles } = useRig()
  const on = handles.includes(handle)
  return (
    <button type="button" aria-pressed={on} className={className} onClick={() => (on ? rigActions.remove(handle) : rigActions.add(handle))}>
      {on ? <Check className="size-4" strokeWidth={2.25} aria-hidden /> : <Plus className="size-4" strokeWidth={2.25} aria-hidden />}{on ? 'In my rig' : 'Add to my rig'}
    </button>
  )
}

/** Puts a whole parts list in the cart, or into the rig. */
export function AddAll({ ids, label }: { ids: string[]; label: string }) {
  const [busy, setBusy] = useState(false)
  return <button type="button" disabled={busy || !ids.length} className="btn btn-act" onClick={async () => { setBusy(true); await cartActions.add(ids.map((merchandiseId) => ({ merchandiseId, quantity: 1 }))); setBusy(false) }}>{busy ? 'Adding' : label}</button>
}

export function LoadRig({ handles }: { handles: string[] }) {
  const { count } = useRig()
  return <Link href="/rig" className="btn btn-line" onClick={() => rigActions.replace(handles)}>{count ? 'Replace My rig with this' : 'Open in My rig'}</Link>
}
