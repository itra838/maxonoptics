import type { Metadata } from 'next'
import { Suspense } from 'react'
import { CollectionLive } from '@/components/store/Collection'
import { getItems, slim } from '@/components/store/data'
import { getSampleRatings } from '@/lib/store/reviews'

export const metadata: Metadata = { title: 'Search', robots: { index: false } }

export default async function SearchPage() {
  const [items, ratings] = await Promise.all([getItems(), getSampleRatings()])
  return (
    <div className="wrap">
      <h1 className="h-page pb-5 pt-8">Search results</h1>
      <Suspense fallback={<p className="dim min-h-[60vh]">Searching</p>}><CollectionLive collection="search" items={items.map(slim)} ratings={ratings} /></Suspense>
    </div>
  )
}
