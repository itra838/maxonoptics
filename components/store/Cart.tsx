'use client'
import Link from 'next/link'
import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import { ArrowRight, Check, Minus, Plus, Trash2, TriangleAlert, X } from 'lucide-react'
import { FINAL_SALE_LABEL, formatMoney, getComplianceFlags, getInventoryStatus, isConceptStore, type Cart, type CartLine } from '@/lib/commerce'
import { findConflicts, findMissing, rigFillers } from '@/lib/store/advice'
import { usd, type StoreItem } from '@/lib/store/item'
import { cartLines, quoteShipping, rigOffer, FREE_OVER, RIG_RETURN_DAYS } from '@/lib/store/shipping'
import { CartDelivery } from './Delivery'
import { FreeShipping } from './FreeShipping'
import { PromiseLines } from './Promise'
import { cartActions, useCart, useCatalogue, useRig } from './client'
import { Drawing } from './Drawing'

function Line({ line, item, busy }: { line: CartLine; item?: StoreItem; busy: boolean }) {
  const m = line.merchandise
  const flags = getComplianceFlags(m.product.optics)
  const mode = getInventoryStatus({ optics: m.product.optics }, m).mode
  const variant = item?.variants.find((v) => v.id === m.id)
  const name = `${m.product.title}${m.title && m.title !== 'Default Title' ? `, ${m.title}` : ''}`
  const max = m.quantityAvailable !== null && mode === 'in_stock' ? m.quantityAvailable : Infinity
  return (
    <li className="grid grid-cols-[84px_1fr] gap-3 border-b border-[var(--line)] py-4">
      <span className="plate aspect-[4/3] self-start rounded">{item && <Drawing item={item} />}</span>
      <div className="min-w-0">
        <div className="flex justify-between gap-3">
          <Link href={`/products/${m.product.handle}`} className="tlink font-[600] leading-snug">{m.product.title}</Link>
          <span className="font-[650]">{formatMoney(line.cost.totalAmount)}</span>
        </div>
        {m.title && m.title !== 'Default Title' && <p className="small dim">{m.title}</p>}
        {variant && mode !== 'in_stock' && <p className={`small stock-${variant.stock.mode}`}>{variant.stock.label}{variant.stock.detail ? `. ${variant.stock.detail}` : ''}</p>}
        {flags.finalSale && <p className="small text-[var(--warn)]">{FINAL_SALE_LABEL}</p>}
        {flags.hazmatGroundOnly && <p className="small dim">Lithium battery over 100 Wh. Ships by ground only.</p>}
        <div className="mt-2 flex items-center justify-between">
          <div className="inline-flex items-center rounded-md border border-[var(--line-2)]">
            <button type="button" disabled={busy} className="grid size-9 place-items-center" aria-label={`One fewer ${name}`} onClick={() => cartActions.setQuantity(line.id, line.quantity - 1)}><Minus className="size-4" strokeWidth={2} aria-hidden /></button>
            <span className="min-w-7 text-center font-[600]"><span className="sr">Quantity </span>{line.quantity}</span>
            <button type="button" disabled={busy || line.quantity >= max} className="grid size-9 place-items-center disabled:text-[#8f99b0]" aria-label={`One more ${name}`} onClick={() => cartActions.setQuantity(line.id, line.quantity + 1)}><Plus className="size-4" strokeWidth={2} aria-hidden /></button>
          </div>
          <button type="button" disabled={busy} className="grid size-9 place-items-center text-[var(--ink-2)]" aria-label={`Remove ${name}`} onClick={() => cartActions.setQuantity(line.id, 0)}><Trash2 className="size-4" strokeWidth={1.75} aria-hidden /></button>
        </div>
      </div>
    </li>
  )
}

/** The compatibility check on the whole basket, counting gear saved in the shopper's rig. */
function Advice({ items, all }: { items: StoreItem[]; all: StoreItem[] }) {
  const rig = useRig()
  const owned = rig.items.filter((r) => !items.some((i) => i.handle === r.handle))
  const conflicts = findConflicts(items, owned)
  const missing = findMissing(items, all, owned).slice(0, 4)
  if (!conflicts.length && !missing.length) return null
  return (
    <section aria-label="Fit check for this cart" className="grid gap-3 py-4">
      {conflicts.length > 0 && (
        <div className="tint-no rounded-md p-3">
          <h3 className="fit fit-no !text-[14px]"><TriangleAlert strokeWidth={2} aria-hidden />These won&apos;t work together</h3>
          <ul className="mt-1.5 grid gap-1.5 small">{conflicts.map((c) => <li key={c.a.handle + c.b.handle}><b className="font-[600]">{c.a.title}</b> and <b className="font-[600]">{c.b.title}</b>. {c.why}</li>)}</ul>
        </div>
      )}
      {missing.length > 0 && (
        <div className="tint-needs rounded-md p-3">
          <h3 className="text-[14px] font-[650] text-[var(--warn)]">You&apos;ll also need, unless you own one</h3>
          <ul className="mt-1 grid gap-2 small">
            {missing.map(({ for: f, pick }) => (
              <li key={pick.handle} className="grid grid-cols-[1fr_auto] items-center gap-x-3">
                <span><Link href={`/products/${pick.handle}`} className="font-[600] underline underline-offset-2">{pick.title}{pick.variantTitle && `, ${pick.variantTitle}`}</Link> for the {f.title}. {pick.why}</span>
                <button type="button" disabled={!pick.canBuy} className="btn btn-line btn-sm" onClick={() => cartActions.add([{ merchandiseId: pick.variantId, quantity: 1 }])}>Add {usd(pick.price)}<span className="sr">, {pick.title}</span></button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

export function CartLines({ cart, busy }: { cart: Cart; busy: boolean }) {
  const all = useCatalogue(true)
  const items = all ? cart.lines.nodes.flatMap((l) => all.find((i) => i.handle === l.merchandise.product.handle) ?? []) : []
  return (
    <>
      {all && <Advice items={[...new Map(items.map((i) => [i.handle, i])).values()]} all={all} />}
      <ul>{cart.lines.nodes.map((l) => <Line key={l.id} line={l} busy={busy} item={all?.find((i) => i.handle === l.merchandise.product.handle)} />)}</ul>
    </>
  )
}

const money = (v: number) => formatMoney({ amount: v.toFixed(2), currencyCode: 'USD' })

export function CartTotals({ cart }: { cart: Cart }) {
  const all = useCatalogue(true)
  const subtotal = Number(cart.cost.subtotalAmount.amount)
  const items = all ? cart.lines.nodes.flatMap((l) => all.find((i) => i.handle === l.merchandise.product.handle) ?? []) : []
  const offer = rigOffer(items, subtotal)
  const s = quoteShipping(cartLines(cart), subtotal, offer.earned)
  const heavy = s.oversize + s.freight
  const rig = useRig()
  const fillers = all && !offer.earned ? rigFillers(items, subtotal, s.total, all, rig.items) : []
  const parts = all ? cart.lines.nodes.flatMap((l) => {
    const item = all.find((i) => i.handle === l.merchandise.product.handle)
    const v = item?.variants.find((x) => x.id === l.merchandise.id) ?? item?.variants[0]
    return v ? [{ stock: v.stock, grams: v.grams }] : []
  }) : []
  const final = cart.lines.nodes.filter((l) => getComplianceFlags(l.merchandise.product.optics).finalSale).length
  return (
    <div className="grid gap-1.5">
      <p className="flex justify-between"><span>Subtotal</span><span>{formatMoney(cart.cost.subtotalAmount)}</span></p>
      {all && <>
        <p className="flex justify-between"><span>{s.freight ? 'Freight shipping' : s.oversize ? 'Oversize shipping' : 'Shipping'}, estimated</span><span>{s.total ? money(s.total) : 'Free'}</span></p>
        <p className="flex justify-between border-t border-[var(--line)] pt-1.5 text-[17px] font-[650]"><span>Delivered, before tax</span><span>{money(subtotal + s.total)}</span></p>
        <CartDelivery parts={parts} />
        {offer.earned
          ? <p className="fit fit-fits small"><Check strokeWidth={2.25} aria-hidden />Complete rig: it all ships free, with {RIG_RETURN_DAYS} days to return.</p>
          : <>
            {s.toFree !== null && <p className="small">Add {usd(s.toFree)} and {heavy ? 'the smaller boxes ship' : 'this order ships'} free. The minimum is {usd(FREE_OVER)}.</p>}
            {fillers.length > 0 ? <FreeShipping fillers={fillers} fee={s.total} /> : offer.next && <p className="small">{offer.next} to make it a <Link href="/help#rig-offer" className="link">complete rig</Link>. Then {heavy ? 'the freight is free too' : 'everything ships free'} and returns run {RIG_RETURN_DAYS} days.</p>}
          </>}
      </>}
      <p className="small dim">Rates and dates are for the 48 contiguous states.</p>
      <PromiseLines rig={offer.earned} finalSale={!final ? 'none' : final === cart.lines.nodes.length ? 'all' : 'some'} />
    </div>
  )
}

export function CartDrawer() {
  const { cart, open, busy, error, ready, added } = useCart()
  const ref = useRef<HTMLDialogElement>(null)
  const path = usePathname()
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  useEffect(() => { cartActions.close() }, [path])
  const has = Boolean(cart?.lines.nodes.length)
  return (
    <dialog ref={ref} className="drawer" aria-labelledby="cart-title" onClose={cartActions.close} onClick={(e) => { if (e.target === ref.current) cartActions.close() }}>
      <div className="drawer-in">
        <div className="flex items-center justify-between border-b border-[var(--line)] py-2 pl-5 pr-2">
          <h2 id="cart-title" className="h-sub">{added.length ? `Added ${added.length > 1 ? `${added.length} items ` : ''}to your cart` : 'Your cart'}</h2>
          <button type="button" className="grid size-11 place-items-center" aria-label="Close cart" onClick={cartActions.close}><X className="size-5" strokeWidth={1.75} aria-hidden /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-5">
          {error && <p role="alert" className="tint-no mt-4 rounded-md p-3 small text-[var(--bad)]">{error}</p>}
          {open && has && cart && <CartLines cart={cart} busy={busy} />}
          {ready && !has && (
            <div className="grid justify-items-start gap-4 py-10">
              <p className="h-sub font-[650]">Nothing in here yet</p>
              <p className="dim">Here are some good places to start.</p>
              <ul className="grid w-full gap-2">{EMPTY_LINKS.map(([href, label]) => <li key={href}><Link href={href} className="btn btn-line w-full !justify-between">{label}<ArrowRight className="size-4 text-[var(--act)]" strokeWidth={2} aria-hidden /></Link></li>)}</ul>
            </div>
          )}
        </div>
        {has && cart && (
          <div className="grid gap-3 border-t border-[var(--line)] px-5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-4">
            <CartTotals cart={cart} />
            <div className="grid grid-cols-2 gap-2"><Link href="/cart" className="btn btn-line">View cart</Link><CheckoutLink /></div>
          </div>
        )}
      </div>
    </dialog>
  )
}

export const EMPTY_LINKS = [['/choose', 'Help me choose'], ['/collections/all', 'Everything in the store'], ['/setups', 'Complete setups']] as const

/** Shopify's hosted checkout once the store sells. The concept store goes to our own page first, which says that nothing is for sale. */
export function CheckoutLink() {
  const { cart } = useCart()
  const url = (!isConceptStore() && cart?.checkoutUrl) || '/checkout'
  return url.startsWith('/') ? <Link href={url} className="btn btn-act">Check out</Link> : <a href={url} className="btn btn-act">Check out</a>
}
