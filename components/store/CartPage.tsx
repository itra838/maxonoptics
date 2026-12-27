'use client'
import Link from 'next/link'
import { ArrowRight, RotateCcw, ShieldCheck } from 'lucide-react'
import { CartLines, CartTotals, CheckoutLink, EMPTY_LINKS } from './Cart'
import { listHref } from '@/lib/store/parts-list'
import { useCart } from './client'

export function CartPage() {
  const { cart, ready, busy, error } = useCart()
  if (!ready) return <p className="dim min-h-[60vh]">Loading your cart</p>
  if (!cart?.lines.nodes.length) return (
    <div className="grid min-h-[50vh] content-start justify-items-start gap-4 border-t border-[var(--line)] pt-8">
      <p className="h-sub font-[650]">Nothing in here yet</p>
      <p className="dim">Here are some good places to start.</p>
      <ul className="grid w-full max-w-[380px] gap-2">{EMPTY_LINKS.map(([href, label]) => <li key={href}><Link href={href} className="btn btn-line w-full !justify-between">{label}<ArrowRight className="size-4 text-[var(--act)]" strokeWidth={2} aria-hidden /></Link></li>)}</ul>
    </div>
  )
  return (
    <div className="grid gap-x-14 gap-y-8 lg:grid-cols-[1fr_360px]">
      <div className="min-w-0 border-t border-[var(--line)]">{error && <p role="alert" className="tint-no mt-4 rounded-md p-3 small text-[var(--bad)]">{error}</p>}<CartLines cart={cart} busy={busy} /></div>
      <aside aria-label="Order summary" className="grid gap-4 self-start rounded-lg bg-[var(--wash)] p-5 lg:sticky lg:top-[124px]"><CartTotals cart={cart} /><CheckoutLink /><Link href={listHref(cart.lines.nodes.flatMap((l) => (l.merchandise.sku ? [{ sku: l.merchandise.sku, quantity: l.quantity }] : [])))} className="btn btn-line">Share or print this list</Link><ul className="grid gap-2 small"><li className="flex gap-2"><RotateCcw className="size-[18px] shrink-0" strokeWidth={1.75} aria-hidden /><span>No restocking fee on returns</span></li><li className="flex gap-2"><ShieldCheck className="size-[18px] shrink-0" strokeWidth={1.75} aria-hidden /><span>Two-year warranty</span></li></ul><p className="small">Not sure about something? <Link href="/setup-check" className="link">Ask us</Link>.</p></aside>
    </div>
  )
}
