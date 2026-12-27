// Shipping estimates and the complete rig offer. Rates are flat by packed weight, for the 48 contiguous states.
// They sit close to what US ground carriers charge once residential, fuel and oversize fees are added (2026 rates).
import { getFreeShippingThreshold, type Cart } from '@/lib/commerce'
import { findConflicts } from './conflicts'
import { gramsOf, usd, type StoreItem } from './item'

const LB = 453.592
/** A parcel over this weight cannot travel with the rest of the order. */
export const PARCEL_LB = 50
export const OVERSIZE_LB = 100
export const OVERSIZE_RATE = 89
export const FREIGHT_RATE = 199

/** Everything up to 50 lb is packed together and priced by total weight. */
export const PARCEL_RATES: { upTo: number; price: number; label: string }[] = [
  { upTo: 1, price: 5.95, label: 'Up to 1 lb' },
  { upTo: 5, price: 11.95, label: '1 to 5 lb' },
  { upTo: 20, price: 19.95, label: '5 to 20 lb' },
  { upTo: PARCEL_LB, price: 39.95, label: '20 to 50 lb' },
]

export const FREE_OVER = Number(getFreeShippingThreshold()) || 75
export const RIG_MIN = 500
export const RIG_PARTS = 3
export const RETURN_DAYS = 30
export const RIG_RETURN_DAYS = 60

export const pounds = (grams: number | null) => (grams === null ? 5 : grams / LB) // an unlisted weight ships as a mid-size parcel
const cents = (v: number) => Math.round(v * 100) / 100

function parcelRate(lb: number): number {
  const full = Math.floor(lb / PARCEL_LB)
  const rest = lb - full * PARCEL_LB
  const last = rest > 0 ? PARCEL_RATES.find((r) => rest <= r.upTo)!.price : 0
  return full * PARCEL_RATES[PARCEL_RATES.length - 1].price + last
}

export interface ShipLine { grams: number | null; quantity: number }
export interface ShippingQuote {
  parcels: number
  oversize: number
  freight: number
  total: number
  /** Spend this much more and the parcels ship free. Null when they already do, or there are none. */
  toFree: number | null
}

export function quoteShipping(lines: ShipLine[], subtotal: number, rigOffer = false): ShippingQuote {
  let parcelLb = 0
  let oversize = 0
  let freight = 0
  for (const l of lines) {
    const lb = pounds(l.grams)
    if (lb > OVERSIZE_LB) freight += l.quantity * FREIGHT_RATE
    else if (lb > PARCEL_LB) oversize += l.quantity * OVERSIZE_RATE
    else parcelLb += lb * l.quantity
  }
  if (rigOffer) return { parcels: 0, oversize: 0, freight: 0, total: 0, toFree: null }
  const free = subtotal >= FREE_OVER
  const parcels = free ? 0 : cents(parcelRate(parcelLb))
  return { parcels, oversize, freight, total: cents(parcels + oversize + freight), toFree: free || !parcelLb ? null : cents(FREE_OVER - subtotal) }
}

export interface RigOffer {
  earned: boolean
  /** The next thing to do, in the shopper's words. Null when earned or when the cart is nowhere near it. */
  next: string | null
}

/** Buying the parts of one rig together, with nothing that clashes, ships everything free and doubles the return window. */
export function rigOffer(items: StoreItem[], subtotal: number): RigOffer {
  const parts = new Map(items.map((i) => [i.handle, i])).size
  const base = items.some((i) => ['scope', 'solar-scope', 'smart', 'mount'].includes(i.kind))
  if (!base) return { earned: false, next: null }
  if (findConflicts(items).length) return { earned: false, next: 'Swap the parts that clash' }
  const need: string[] = []
  if (parts < RIG_PARTS) need.push(`${RIG_PARTS - parts} more ${RIG_PARTS - parts === 1 ? 'part' : 'different parts'}`)
  if (subtotal < RIG_MIN) need.push(`${usd(cents(RIG_MIN - subtotal))} more`)
  return need.length ? { earned: false, next: `Add ${need.join(' and ')}` } : { earned: true, next: null }
}

export const cartLines = (cart: Cart): ShipLine[] => cart.lines.nodes.map((l) => ({ grams: gramsOf(l.merchandise), quantity: l.quantity }))

/** One line for the buy box: what shipping this product alone costs. */
export function shippingLine(price: number, grams: number | null): string {
  const lb = pounds(grams)
  const big = lb > OVERSIZE_LB ? `Ships by freight for ${usd(FREIGHT_RATE)}` : lb > PARCEL_LB ? `Oversize box, ships for ${usd(OVERSIZE_RATE)}` : null
  if (big) return `${big}, or free as part of a complete rig.`
  if (price >= FREE_OVER) return 'Ships free.'
  return `Ships for ${usd(parcelRate(lb))}, or free when your order reaches ${usd(FREE_OVER)}.`
}
/** What shipping this product alone costs. */
export const shippingFee = (price: number, grams: number | null) => quoteShipping([{ grams, quantity: 1 }], price).total
