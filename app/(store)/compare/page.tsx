import { Crumbs } from '@/components/store/bits'
import { Compare } from '@/components/store/Compare'
import { pageMeta } from '@/lib/seo/meta'

export const metadata = pageMeta({ path: '/compare', title: 'Compare products', description: 'The products you picked, side by side.' })

export default function Page() {
  return (
    <div className="wrap">
      <Crumbs trail={[{ href: '/', label: 'Home' }, { label: 'Compare' }]} />
      <h1 className="h-page mb-6">Compare products</h1>
      <Compare />
    </div>
  )
}
