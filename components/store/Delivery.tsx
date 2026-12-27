'use client'
// What it costs at the door and when it gets there.
import { useSyncExternalStore } from 'react'
import { cartDeliveryLine, deliveryLine } from '@/lib/store/delivery'
import { usd, type ItemVariant, type Stock } from '@/lib/store/item'
import { shippingFee } from '@/lib/store/shipping'

const MINUTE = 60_000
const tick = (changed: () => void) => { const t = setInterval(changed, MINUTE); return () => clearInterval(t) }
/** The current minute, or null on the server, so that a prebuilt page never carries an old date. */
function useNow(): Date | null {
  const minute = useSyncExternalStore(tick, () => Math.floor(Date.now() / MINUTE), () => null)
  return minute === null ? null : new Date(minute * MINUTE)
}

export function Delivered({ variant: v }: { variant: ItemVariant }) {
  const line = deliveryLine(v.stock, v.grams, useNow())
  if (!line) return null
  return <p className="leading-snug"><b className="font-[650]">{usd(Math.round((v.price + shippingFee(v.price, v.grams)) * 100) / 100)} delivered.</b> {line}</p>
}

export function CartDelivery({ parts }: { parts: { stock: Stock; grams: number | null }[] }) {
  const line = cartDeliveryLine(parts, useNow())
  return line && <p className="small">{line}</p>
}
