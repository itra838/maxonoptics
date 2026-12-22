'use client'
import Link from 'next/link'
import { CartLines, CartTotals, CheckoutLink } from './Cart'
import { useCart } from './client'

export function CartPage() {
  const { cart, ready, busy, error } = useCart()
  if (!ready) return <p className="dim min-h-[60vh]">Loading your cart</p>
  if (!cart?.lines.nodes.length) return (
    <div className="grid min-h-[50vh] content-start justify-items-start gap-4 border-t border-[var(--line)] pt-8">
      <p className="h-sub font-[650]">Nothing in here yet</p>
      <p className="dim">Start from a setup where every part is already checked against the others.</p>
      <Link href="/setups" className="btn btn-act">See complete setups</Link>
    </div>
  )
  return (
    <div className="grid gap-x-14 gap-y-8 lg:grid-cols-[1fr_360px]">
      <div className="min-w-0 border-t border-[var(--line)]">{error && <p role="alert" className="tint-no mt-4 rounded-md p-3 small text-[var(--bad)]">{error}</p>}<CartLines cart={cart} busy={busy} /></div>
      <aside aria-label="Order summary" className="grid gap-4 self-start rounded-lg bg-[var(--wash)] p-5 lg:sticky lg:top-[124px]"><CartTotals cart={cart} /><CheckoutLink /><p className="small">Unsure about a part? <Link href="/setup-check" className="link">Ask for a setup check</Link>.</p></aside>
    </div>
  )
}
