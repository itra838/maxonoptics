'use client'
import Link from 'next/link'
import { useState } from 'react'
import { usd } from '@/lib/store/item'
import type { Kit } from '@/lib/store/groups'
import { listHref } from '@/lib/store/parts-list'
import { quoteShipping, rigOffer } from '@/lib/store/shipping'
import { cartActions, useCart } from './client'
import { Drawing } from './Drawing'

const SETS = [1, 5, 10]
const cents = (v: number) => Math.round(v * 100) / 100

function KitCard({ kit }: { kit: Kit }) {
  const [sets, setSets] = useState(1)
  const { busy } = useCart()
  const total = cents(kit.total * sets)
  const ship = quoteShipping(kit.parts.map((p) => ({ grams: p.variant.grams, quantity: p.quantity * sets })), total, rigOffer(kit.parts.map((p) => p.item), total).earned).total
  const lines = kit.parts.flatMap((p) => (p.variant.sku ? [{ sku: p.variant.sku, quantity: p.quantity }] : []))
  return (
    <li className="flex flex-col rounded-lg border border-[var(--line)] p-5">
      <h3 className="text-[1.2rem]">{kit.name}</h3>
      <p className="small dim">{kit.who}</p>
      <p className="mt-2">{kit.text}</p>
      <ul className="mt-4 border-t border-[var(--line)]">
        {kit.parts.map((p) => <li key={p.variant.id} className="grid grid-cols-[56px_1fr_auto] items-center gap-3 border-b border-[var(--line)] py-2.5"><span className="plate aspect-[4/3] rounded"><Drawing item={p.item} /></span><span className="min-w-0"><Link href={`/products/${p.item.handle}`} className="tlink font-[600] leading-snug">{p.item.title}{p.variant.title && `, ${p.variant.title}`}</Link><span className="small dim block">{p.why}</span></span><span className="small whitespace-nowrap">{p.quantity * sets} ×</span></li>)}
      </ul>
      <div className="mt-auto pt-5">
        <div role="group" aria-label={`How many of the ${kit.name}`} className="flex flex-wrap gap-2">{SETS.map((s) => <button key={s} type="button" aria-pressed={s === sets} className={`btn btn-sm ${s === sets ? 'btn-act' : 'btn-line'}`} onClick={() => setSets(s)}>{s} {s === 1 ? 'kit' : 'kits'}</button>)}</div>
        <p className="mt-4 text-[24px] font-[700] leading-none" role="status">{usd(total)}<span className="small dim ml-2 font-[500]">{ship ? `plus ${usd(ship)} shipping` : 'with free shipping'}</span></p>
        <div className="mt-4 flex flex-wrap gap-2"><Link href={listHref(lines, sets)} className="btn btn-act">Print an estimate</Link><button type="button" className="btn btn-line" disabled={busy} onClick={() => cartActions.add(kit.parts.map((p) => ({ merchandiseId: p.variant.id, quantity: p.quantity * sets })))}>Add to cart</button></div>
      </div>
    </li>
  )
}

export const Kits = ({ kits }: { kits: Kit[] }) => <ul className="grid gap-5 lg:grid-cols-3">{kits.map((k) => <KitCard key={k.id} kit={k} />)}</ul>
