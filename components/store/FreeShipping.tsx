'use client'
// Names the small extras that cost less than the shipping they cancel, with the sum worked out.
import Link from 'next/link'
import type { Filler } from '@/lib/store/advice'
import { usd } from '@/lib/store/item'
import { cartActions, useCart } from './client'

const cents = (v: number) => Math.round(v * 100) / 100

export function FreeShipping({ fillers, fee, also }: { fillers: Filler[]; fee: number; /** On a product page: the product itself goes in the cart too */ also?: string }) {
  const { busy } = useCart()
  const added = cents(fillers.reduce((t, p) => t + p.price, 0))
  const less = cents(fee - added)
  if (less < 0) return null
  return (
    <div className="tint-fits rounded-md p-3 small">
      <p><b className="font-[650]">{less > 0 ? `Pay ${usd(less)} less in total.` : 'Two extras for the price of shipping.'}</b> Add {fillers.map((p, k) => <span key={p.handle}>{k > 0 && (k === fillers.length - 1 ? ' and ' : ', ')}the <Link href={`/products/${p.handle}`} className="underline underline-offset-2">{p.title}</Link> ({usd(p.price)})</span>)}, and the {usd(fee)} shipping is free.</p>
      <button type="button" disabled={busy} className="btn btn-line btn-sm mt-2.5" onClick={() => cartActions.add([...(also ? [also] : []), ...fillers.map((p) => p.variantId)].map((merchandiseId) => ({ merchandiseId, quantity: 1 })))}>{also ? `Add all ${fillers.length + 1} to cart` : fillers.length === 1 ? 'Add it' : `Add ${fillers.length === 2 ? 'both' : 'them'}`}</button>
    </div>
  )
}
