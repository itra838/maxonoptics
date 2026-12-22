import type { Metadata } from 'next'
import Link from 'next/link'
import { OwnerNote } from '@/components/store/bits'

export const metadata: Metadata = { title: 'Checkout', robots: { index: false } }

export default function Page() {
  return (
    <div className="wrap grid max-w-[720px] justify-items-start gap-4 pb-20 pt-12">
      <h1 className="h-page">Checkout isn&apos;t open yet</h1>
      <p className="prose">We can&apos;t take orders at the moment. Your cart is saved in this browser, so it will be here when you come back.</p>
      <Link href="/cart" className="btn btn-act">Back to my cart</Link>
      <OwnerNote>This page disappears once the store is connected to Shopify. Checkout then goes straight to Shopify&apos;s secure payment page.</OwnerNote>
    </div>
  )
}
