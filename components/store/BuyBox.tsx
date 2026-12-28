'use client'
import Link from 'next/link'
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import { BatteryWarning, RotateCcwSquare, Truck } from 'lucide-react'
import { FINAL_SALE_LABEL, getComplianceFlags } from '@/lib/commerce'
import { checkRig, worst } from '@/lib/store/fit'
import { usd, type StoreItem } from '@/lib/store/item'
import { shippingFee, shippingLine } from '@/lib/store/shipping'
import type { Pick } from '@/lib/store/sheet'
import { VERSION_PARAM } from '@/lib/suggest/core'
import type { Filler } from '@/lib/store/advice'
import { FitLabel, StockLine } from './bits'
import { Delivered } from './Delivery'
import { FreeShipping } from './FreeShipping'
import { RigButton } from './actions'
import { cartActions, useCart, useLive, useRig } from './client'
import { Drawing } from './Drawing'

/** The shopper's own gear against this product, or an invitation to add it. */
function RigVerdict({ item }: { item: StoreItem }) {
  const rig = useRig()
  const others = rig.items.filter((r) => r.handle !== item.handle)
  if (!others.length) return null
  const checks = checkRig(item, others)
  const fit = worst(checks)
  return (
    <div className={`rounded-md p-3 tint-${fit ?? 'unknown'}`}>
      <p className="flex items-center justify-between gap-3"><b className="text-[14px] font-[650]">With your rig</b><Link href="/rig" className="small underline underline-offset-2">Edit</Link></p>
      {fit ? <ul className="mt-1.5 grid gap-1.5 small">{checks.slice(0, 5).map((c) => <li key={c.part.handle}><FitLabel fit={c.verdict.fit}>{c.part.title}</FitLabel><span className="block pl-5">{c.verdict.why}</span></li>)}</ul> : <p className="small mt-1">Nothing in your rig connects to this directly.</p>}
    </div>
  )
}

const never = () => () => {}

export function BuyBox({ item: built, required, fillers = [], children }: { item: StoreItem; required: Pick[]; /** Small extras that make this product ship free */ fillers?: Filler[]; children?: React.ReactNode }) {
  const item = useLive(built)
  const name = useId()
  const [chosen, setId] = useState<string | null>(null)
  // A link from one of the tools names the version it means, such as the filter size.
  const linked = useSyncExternalStore(never, () => new URLSearchParams(window.location.search).get(VERSION_PARAM), () => null)
  const id = chosen ?? (item.variants.find((v) => linked !== null && v.sku === linked) ?? item.variants.find((v) => v.stock.canBuy) ?? item.variants[0]).id
  const [with_, setWith] = useState<string[]>([])
  const { busy, error } = useCart()
  const v = item.variants.find((x) => x.id === id) ?? item.variants[0]
  const flags = getComplianceFlags(item.o)
  const add = useRef<HTMLButtonElement>(null)
  const [stuck, setStuck] = useState(false)
  useEffect(() => {
    if (!add.current) return
    const o = new IntersectionObserver(([e]) => setStuck(!e.isIntersecting))
    o.observe(add.current)
    return () => o.disconnect()
  }, [])
  const extras = required.filter((p) => with_.includes(p.variantId))
  const total = v.price + extras.reduce((t, p) => t + p.price, 0)
  const buy = () => cartActions.add([v.id, ...extras.map((p) => p.variantId)].map((merchandiseId) => ({ merchandiseId, quantity: 1 })))
  const label = !v.stock.canBuy ? 'Out of stock' : v.stock.mode === 'pre_order' ? 'Pre-order' : v.stock.mode === 'built_to_order' ? 'Order, built for you' : 'Add to cart'
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <p className="text-[30px] font-[700] leading-none tracking-tight"><span className="sr">Price </span>{usd(v.price)}</p>
        {v.was !== null && v.was > v.price && <p className="dim"><s>{usd(v.was)}</s> <span className="font-[600] text-[var(--ok)]">Save {usd(Math.round((v.was - v.price) * 100) / 100)}</span></p>}
        <StockLine stock={v.stock} detail />
      </div>
      <Delivered variant={v} />
      {item.optionName && (
        <fieldset>
          <legend className="label">{item.optionName}</legend>
          <div className="flex flex-wrap gap-2">
            {item.variants.map((x) => (
              <label key={x.id} className={`opt ${x.stock.canBuy ? '' : 'dim'}`}>
                <input type="radio" name={name} className="sr" checked={x.id === v.id} onChange={() => setId(x.id)} />
                <span>{x.title}{item.priceMax > item.price && <span className="dim ml-2 font-[500]">{usd(x.price)}</span>}{!x.stock.canBuy && <span className="block text-[12.5px] font-[500]">Out of stock</span>}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <RigVerdict item={item} />
      {required.length > 0 && (
        <fieldset className="rounded-md border border-[var(--line-2)] p-3">
          <legend className="px-1 text-[14px] font-[650]">You&apos;ll also need, unless you own one</legend>
          <div className="grid gap-2.5">
            {required.map((p) => (
              <label key={p.variantId} className="grid grid-cols-[18px_1fr_auto] items-start gap-2.5 small">
                <input type="checkbox" className="check mt-0.5" disabled={!p.canBuy} checked={with_.includes(p.variantId)} onChange={(e) => setWith(e.target.checked ? [...with_, p.variantId] : with_.filter((x) => x !== p.variantId))} />
                <span><b className="font-[600]">{p.title}{p.variantTitle && `, ${p.variantTitle}`}</b><span className="dim block">{p.why}</span></span><span className="font-[650]">{usd(p.price)}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="flex flex-wrap gap-2">
        <button ref={add} type="button" disabled={!v.stock.canBuy || busy} className="btn btn-act min-w-[200px] flex-1 !min-h-[50px] !text-[16px]" onClick={buy}>{label}{extras.length > 0 && ` with ${extras.length} more, ${usd(total)}`}</button>
      </div>
      {error && <p role="alert" className="small text-[var(--bad)]">{error}</p>}
      <p className="flex gap-2 small"><Truck className="size-[18px] shrink-0" strokeWidth={1.75} aria-hidden /><span>{shippingLine(v.price, v.grams)} <Link href="/help#shipping" className="link">Shipping rates</Link><span className="dim block">For the 48 contiguous states, before sales tax.</span></span></p>
      {fillers.length > 0 && v.stock.canBuy && <FreeShipping fillers={fillers} fee={shippingFee(v.price, v.grams)} also={v.id} />}
      {flags.finalSale && <p className="flex gap-2 small"><RotateCcwSquare className="size-[18px] shrink-0" strokeWidth={1.75} aria-hidden /><span><b className="font-[650]">{FINAL_SALE_LABEL}.</b> Check the size before ordering.</span></p>}
      {flags.hazmatGroundOnly && <p className="flex gap-2 small"><BatteryWarning className="size-[18px] shrink-0" strokeWidth={1.75} aria-hidden />Lithium battery over 100 Wh{flags.unNumber ? ` (${flags.unNumber})` : ''}. Ships by ground only.</p>}
      {children}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--line)] pt-4"><RigButton handle={item.handle} className="btn btn-line btn-sm" /><p className="small dim flex-1 basis-48">Own this already? Save it, and every other product here says whether it fits. <Link href="/rig" className="link">My rig</Link></p></div>
      <div className={`stickybar ${stuck ? 'on' : ''}`} inert={!stuck}>
        <div className="wrap flex items-center gap-4">
          <span className="plate hidden h-12 w-16 shrink-0 rounded sm:grid"><Drawing item={item} /></span>
          <p className="min-w-0 flex-1"><span className="block truncate font-[600]">{item.title}</span><span className="small dim">{v.title && `${v.title}. `}<b className="font-[650] text-[var(--ink)]">{usd(v.price)}</b></span></p>
          <button type="button" disabled={!v.stock.canBuy || busy} className="btn btn-act shrink-0" onClick={buy}>{label}</button>
        </div>
      </div>
    </div>
  )
}

/** The rest of the rig, as one tick list with one button. */
export function SetupPicker({ picks, own }: { picks: Pick[]; own: { id: string; price: number; canBuy: boolean } }) {
  const { busy } = useCart()
  const [on, setOn] = useState(picks.filter((p) => p.need && p.canBuy).map((p) => p.variantId))
  const chosen = picks.filter((p) => on.includes(p.variantId))
  const ids = [...(own.canBuy ? [own.id] : []), ...chosen.map((p) => p.variantId)]
  const total = (own.canBuy ? own.price : 0) + chosen.reduce((t, p) => t + p.price, 0)
  return (
    <>
      <ul>
        {picks.map((p) => (
          <li key={p.variantId} className="grid grid-cols-[18px_1fr_auto] items-start gap-3 border-b border-[var(--line)] py-3.5">
            <input id={`set-${p.variantId}`} type="checkbox" className="check mt-1" disabled={!p.canBuy} checked={on.includes(p.variantId)} onChange={(e) => setOn(e.target.checked ? [...on, p.variantId] : on.filter((x) => x !== p.variantId))} />
            <div><label htmlFor={`set-${p.variantId}`} className="font-[600]">{p.title}{p.variantTitle && `, ${p.variantTitle}`}</label>{p.need && <span className="ml-2 text-[13px] font-[600] text-[var(--warn)]">Needed</span>}<p className="small dim">{p.why} {p.stockLabel}. <Link href={`/products/${p.handle}`} className="link">Details<span className="sr"> for {p.title}</span></Link></p></div>
            <span className="font-[650]">{usd(p.price)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex flex-wrap items-center gap-4"><button type="button" disabled={busy || !ids.length} className="btn btn-act" onClick={() => cartActions.add(ids.map((merchandiseId) => ({ merchandiseId, quantity: 1 })))}>Add {ids.length} {ids.length === 1 ? 'item' : 'items'} to cart</button><p className="text-[17px] font-[650]" role="status">{usd(Math.round(total * 100) / 100)}<span className="small dim ml-2 font-[500]">{own.canBuy ? 'including this product' : 'this product is out of stock'}</span></p></div>
    </>
  )
}
