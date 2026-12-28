import { ShopifyCheckout } from '@/components/store/ShopifyCheckout'
import { pageMeta } from '@/lib/seo/meta'

export const metadata = pageMeta({ path: '/checkout', title: 'Checkout', description: 'MaxonOptics is a concept store and takes no orders yet.' })

export default function Page() {
  return <div className="wrap grid min-h-[50vh] max-w-[720px] content-start justify-items-start gap-4 pb-20 pt-12"><ShopifyCheckout /></div>
}
