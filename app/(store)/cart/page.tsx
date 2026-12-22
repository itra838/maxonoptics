import type { Metadata } from 'next'
import { CartPage } from '@/components/store/CartPage'

export const metadata: Metadata = { title: 'Cart', robots: { index: false } }

export default function Page() {
  return <div className="wrap pb-16"><h1 className="h-page pb-4 pt-8">Your cart</h1><CartPage /></div>
}
