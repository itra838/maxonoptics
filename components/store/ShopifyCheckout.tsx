'use client'
import Link from 'next/link'
import { useEffect } from 'react'
import { useCart } from './client'

/** For old links to /checkout: a cart held by Shopify goes straight on to its checkout. The cart buttons never come here then. */
export function ShopifyCheckout() {
  const { cart, ready } = useCart()
  const url = cart?.lines.nodes.length ? cart.checkoutUrl : ''
  const hosted = /^https:\/\//.test(url)
  useEffect(() => { if (hosted) window.location.replace(url) }, [hosted, url])
  if (!ready || hosted) return <h1 className="h-page">Opening the checkout</h1>
  if (!url) return (
    <>
      <h1 className="h-page">Your cart is empty</h1>
      <p className="prose">Add something to it first, then check out from there.</p>
      <Link href="/collections/all" className="btn btn-act">See everything in the store</Link>
    </>
  )
  return (
    <>
      <h1 className="h-page">This page isn’t built yet</h1>
      <p className="prose">MaxonOptics is a concept store. The products are samples, and we don&apos;t take orders or payments. Your cart stays saved in this browser.</p>
      <div className="flex flex-wrap gap-2"><Link href="/cart" className="btn btn-act">Back to my cart</Link><Link href="/setups" className="btn btn-line">See complete setups</Link></div>
    </>
  )
}
