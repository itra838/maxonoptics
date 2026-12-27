import type { Metadata } from 'next'
import { Suspense } from 'react'
import { Crumbs } from '@/components/store/bits'
import { CollectionLive, CollectionStatic } from '@/components/store/Collection'
import { getItems, slim } from '@/components/store/data'
import { pageMeta } from '@/lib/seo/meta'
import { discount, onSale, sortItems } from '@/lib/store/facets'
import { getSampleRatings } from '@/lib/store/reviews'

export async function generateMetadata(): Promise<Metadata> {
  return pageMeta({ path: '/sale', title: 'Sale', description: 'Every telescope, mount, camera and accessory with a reduced price, biggest discount first.', listed: (await getItems()).some(onSale) })
}

export default async function SalePage() {
  const [all, ratings] = await Promise.all([getItems(), getSampleRatings()])
  const items = sortItems(all.filter(onSale), 'saving').map(slim)
  const most = items.reduce((m, i) => Math.max(m, discount(i)), 0)
  return (
    <div className="wrap">
      <Crumbs trail={[{ href: '/', label: 'Home' }, { label: 'Sale' }]} />
      <h1 className="h-page">Sale</h1>
      <p className="dim prose mb-6 mt-1">{items.length ? `${items.length} products with a reduced price, up to ${Math.floor(most * 100)}% off. The biggest discount comes first.` : 'Nothing is reduced at the moment.'}</p>
      {items.length > 0 && <Suspense fallback={<CollectionStatic collection="sale" items={items} ratings={ratings} />}><CollectionLive collection="sale" items={items} ratings={ratings} /></Suspense>}
    </div>
  )
}
