'use client'
import Link from 'next/link'
import { useCart } from './client'

/** The concept store's last step. With a cart held by the Shopify test store it leads on to that checkout, which takes no real payments. */
export function ShopifyCheckout() {
  const { cart } = useCart()
  const url = cart?.lines.nodes.length ? cart.checkoutUrl : ''
  const ready = /^https:\/\//.test(url)
  return (
    <>
      <h1 className="h-page">{ready ? 'You can look, but you can’t order yet' : 'This page isn’t built yet'}</h1>
      <p className="prose">MaxonOptics is a concept store. The products are samples, and we don&apos;t take orders or payments. Your cart stays saved in this browser.</p>
      <div className="flex flex-wrap gap-2"><Link href="/cart" className="btn btn-act">Back to my cart</Link>{ready ? <a href={url} className="btn btn-line">Open the Shopify test checkout</a> : <Link href="/setups" className="btn btn-line">See complete setups</Link>}</div>
      {ready && <p className="small dim">The test checkout is for our own team. It opens on Shopify and asks for a password first.</p>}
    </>
  )
}
