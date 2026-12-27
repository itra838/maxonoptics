'use client'
import Link from 'next/link'
import { useState } from 'react'
import { usd, type ItemVariant, type StoreItem } from '@/lib/store/item'
import { listHref } from '@/lib/store/parts-list'
import { StockLine } from './bits'
import { cartActions, useCart } from './client'
import { Drawing } from './Drawing'

interface Part { role: string; handle: string; title: string; variant: ItemVariant; item: StoreItem }

export function SetupParts({ parts }: { parts: Part[] }) {
  const { busy, error } = useCart()
  const [off, setOff] = useState<string[]>([])
  const chosen = parts.filter((p) => p.variant.stock.canBuy && !off.includes(p.variant.id))
  const total = chosen.reduce((t, p) => t + p.variant.price, 0)
  return (
    <>
      <ul className="border-t border-[var(--line)]">
        {parts.map((p) => (
          <li key={p.variant.id} className="grid grid-cols-[18px_72px_1fr_auto] items-center gap-x-4 border-b border-[var(--line)] py-3 md:grid-cols-[18px_84px_1fr_170px_84px]">
            <input type="checkbox" className="check" aria-label={`Include ${p.title}`} disabled={!p.variant.stock.canBuy} checked={chosen.includes(p)} onChange={(e) => setOff(e.target.checked ? off.filter((x) => x !== p.variant.id) : [...off, p.variant.id])} />
            <span className="plate aspect-[4/3] rounded"><Drawing item={p.item} /></span>
            <span className="min-w-0"><span className="small dim block">{p.role}</span><Link href={`/products/${p.handle}`} className="tlink font-[600]">{p.title}</Link>{p.variant.title && <span className="small dim block">{p.variant.title}</span>}<span className="block md:hidden"><StockLine stock={p.variant.stock} /></span></span>
            <span className="hidden md:block"><StockLine stock={p.variant.stock} /></span>
            <span className="text-right font-[650]">{usd(p.variant.price)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
        <p className="text-[24px] font-[700]" role="status">{usd(Math.round(total * 100) / 100)}</p>
        <button type="button" disabled={busy || !chosen.length} className="btn btn-act" onClick={() => cartActions.add(chosen.map((p) => ({ merchandiseId: p.variant.id, quantity: 1 })))}>Add {chosen.length} {chosen.length === 1 ? 'part' : 'parts'} to cart</button>
        <Link href={listHref(parts.filter((p) => !off.includes(p.variant.id)).flatMap((p) => (p.variant.sku ? [{ sku: p.variant.sku, quantity: 1 }] : [])))} className="btn btn-line">Share or print this list</Link>
        <p className="small dim">Untick what you already own.</p>
      </div>
      {error && <p role="alert" className="small mt-2 text-[var(--bad)]">{error}</p>}
    </>
  )
}
