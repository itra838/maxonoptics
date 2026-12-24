import { Suspense } from 'react'
import { ArticleHits } from '@/components/store/ArticleHits'
import { CollectionLive } from '@/components/store/Collection'
import { getItems, slim } from '@/components/store/data'
import { getArticles, toCard } from '@/lib/articles/content'
import { getSampleRatings } from '@/lib/store/reviews'
import { pageMeta } from '@/lib/seo/meta'

export const metadata = pageMeta({ path: '/search', title: 'Search', description: 'Search products and articles.' })

export default async function SearchPage() {
  const [items, ratings] = await Promise.all([getItems(), getSampleRatings()])
  return (
    <div className="wrap">
      <h1 className="h-page pb-5 pt-8">Search results</h1>
      <Suspense fallback={<p className="dim min-h-[60vh]">Searching</p>}><CollectionLive collection="search" items={items.map(slim)} ratings={ratings} /></Suspense>
      <Suspense fallback={null}><ArticleHits articles={getArticles().map(toCard)} /></Suspense>
    </div>
  )
}
