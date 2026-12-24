import { CartPage } from '@/components/store/CartPage'
import { pageMeta } from '@/lib/seo/meta'

export const metadata = pageMeta({ path: '/cart', title: 'Cart', description: 'The parts in your cart, with shipping worked out and fit checked.' })

export default function Page() {
  return <div className="wrap pb-16"><h1 className="h-page pb-4 pt-8">Your cart</h1><CartPage /></div>
}
