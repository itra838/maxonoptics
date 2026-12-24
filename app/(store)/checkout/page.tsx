import Link from 'next/link'
import { pageMeta } from '@/lib/seo/meta'

export const metadata = pageMeta({ path: '/checkout', title: 'Checkout', description: 'Checkout is not built yet.' })

export default function Page() {
  return (
    <div className="wrap grid min-h-[50vh] max-w-[720px] content-start justify-items-start gap-4 pb-20 pt-12">
      <h1 className="h-page">This page isn&apos;t built yet</h1>
      <p className="prose">MaxonOptics is a concept store, so it doesn&apos;t take orders or payments. Your cart stays saved in this browser.</p>
      <div className="flex flex-wrap gap-2"><Link href="/cart" className="btn btn-act">Back to my cart</Link><Link href="/setups" className="btn btn-line">See complete setups</Link></div>
    </div>
  )
}
