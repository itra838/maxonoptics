'use client'
// One parts list to print, send or buy. The list itself lives in the address.
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useState, useSyncExternalStore } from 'react'
import { Check, Link2, Printer } from 'lucide-react'
import { findConflicts } from '@/lib/store/conflicts'
import { usd } from '@/lib/store/item'
import { decodeList, encodeList, readRows } from '@/lib/store/parts-list'
import { quoteShipping, rigOffer } from '@/lib/store/shipping'
import { CONTACT_EMAIL } from '@/lib/store/site'
import { cartActions, useCart, useCatalogue } from './client'
import { Drawing } from './Drawing'

const never = () => () => {}
const today = () => new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
const cents = (v: number) => Math.round(v * 100) / 100

export function PartsList() {
  const params = useSearchParams()
  const all = useCatalogue(true)
  const { busy } = useCart()
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null)
  const date = useSyncExternalStore(never, today, () => '')
  const lines = decodeList(params.get('p'))
  const sets = Math.min(50, Math.max(1, Math.floor(Number(params.get('sets')) || 1)))
  if (!lines.length) return (
    <div className="grid justify-items-start gap-4 border-t border-[var(--line)] py-8">
      <p className="h-sub font-[650]">This list is empty</p>
      <p className="dim prose">Make one from your cart, from My rig or from a complete setup, then send the link to whoever is paying, helping or deciding.</p>
      <div className="flex flex-wrap gap-3"><Link href="/setups" className="btn btn-act">See complete setups</Link><Link href="/rig" className="btn btn-line">Open My rig</Link></div>
    </div>
  )
  if (!all) return <p className="dim min-h-[50vh] border-t border-[var(--line)] py-8">Loading the list</p>
  const { rows: one, gone } = readRows(lines, all)
  const rows = one.map((r) => ({ ...r, quantity: r.quantity * sets }))
  const items = rows.map((r) => r.item)
  const subtotal = cents(rows.reduce((t, r) => t + r.variant.price * r.quantity, 0))
  const offer = rigOffer(items, subtotal)
  const ship = quoteShipping(rows.map((r) => ({ grams: r.variant.grams, quantity: r.quantity })), subtotal, offer.earned)
  const clash = findConflicts(items)
  const buyable = rows.filter((r) => r.variant.stock.canBuy)
  const copy = () => navigator.clipboard.writeText(window.location.href).then(() => setCopied('yes'), () => setCopied('no'))
  const mail = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Question about a parts list')}&body=${encodeURIComponent(`The list: ${typeof window === 'undefined' ? '' : `${window.location.origin}/list?p=${encodeList(lines)}${sets > 1 ? `&sets=${sets}` : ''}`}\n\nMy question: `)}`
  return (
    <div className="plist">
      <div className="mb-6 flex flex-wrap items-center gap-3 print:hidden">
        <button type="button" className="btn btn-act" disabled={busy || !buyable.length} onClick={() => cartActions.add(buyable.map((r) => ({ merchandiseId: r.variant.id, quantity: r.quantity })))}>Add all to cart</button>
        <button type="button" className="btn btn-line" onClick={copy}>{copied === 'yes' ? <Check className="size-4" strokeWidth={2} aria-hidden /> : <Link2 className="size-4" strokeWidth={2} aria-hidden />}{copied === 'yes' ? 'Link copied' : 'Copy the link'}</button>
        <button type="button" className="btn btn-line" onClick={() => window.print()}><Printer className="size-4" strokeWidth={1.75} aria-hidden />Print or save as PDF</button>
        <p role="status" className="small dim">{copied === 'no' ? 'Your browser didn\'t allow copying. Copy the address at the top of the page instead.' : copied === 'yes' ? 'Anyone with the link sees this list.' : ''}</p>
      </div>
      <p className="small dim">Prices on {date}{sets > 1 ? `, for ${sets} sets` : ''}. They can change until you order. Sales tax is not included.</p>
      {gone > 0 && <p className="tint-needs mt-3 rounded-md p-3 small">{gone === 1 ? 'One part on this list is' : `${gone} parts on this list are`} no longer sold here and left out.</p>}
      {clash.length > 0 && <ul className="tint-no mt-3 grid gap-1 rounded-md p-3 small">{clash.map((c) => <li key={c.a.handle + c.b.handle}><b className="font-[600]">{c.a.title}</b> and <b className="font-[600]">{c.b.title}</b> don&apos;t work together. {c.why}</li>)}</ul>}
      <table className="tbl mt-4">
        <thead><tr><th scope="col">Part</th><th scope="col" className="!text-right max-sm:hidden">Each</th><th scope="col" className="!text-right">Qty</th><th scope="col" className="!text-right">Total</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.variant.id}>
              <th scope="row"><span className="flex items-start gap-3"><span className="plate h-12 w-16 shrink-0 rounded max-sm:!hidden"><Drawing item={r.item} /></span><span className="min-w-0"><Link href={`/products/${r.item.handle}`} className="tlink font-[600]">{r.item.title}</Link>{r.variant.title && <span className="small dim block">{r.variant.title}</span>}<span className="small dim block font-[450]">{r.variant.sku}. {r.variant.stock.label}.<span className="sm:hidden"> {usd(r.variant.price)} each.</span></span></span></span></th>
              <td className="!text-right max-sm:hidden">{usd(r.variant.price)}</td><td className="!text-right">{r.quantity}</td><td className="!text-right font-[650]">{usd(cents(r.variant.price * r.quantity))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="ml-auto mt-4 grid max-w-[340px] gap-1.5">
        <div className="flex justify-between"><dt>Subtotal</dt><dd>{usd(subtotal)}</dd></div>
        <div className="flex justify-between"><dt>Shipping, estimated</dt><dd>{ship.total ? usd(ship.total) : 'Free'}</dd></div>
        <div className="flex justify-between border-t border-[var(--line)] pt-1.5 text-[18px] font-[700]"><dt>Total before tax</dt><dd>{usd(cents(subtotal + ship.total))}</dd></div>
      </dl>
      <p className="small dim mt-6 print:hidden">Something to ask about this list? <a href={mail} className="link">Email it to us</a>.</p>
      <p className="small dim mt-6 hidden print:block">MaxonOptics, {CONTACT_EMAIL}. Shipping is for the 48 contiguous states.</p>
    </div>
  )
}
