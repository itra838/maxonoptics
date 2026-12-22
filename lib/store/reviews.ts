// Reviews. Real ones will come from the review provider once the store sells. Until then, invented sample
// reviews fill the layout on invented placeholder products, and every one is labelled as a sample. They must
// never reach structured data or a real product (FTC 16 CFR Part 465).
import { isConceptStore } from '@/lib/commerce'
import type { StoreItem } from './item'

export interface Review {
  name: string
  date: string
  rating: 1 | 2 | 3 | 4 | 5
  title: string
  body: string
  setup: string[]
  /** 1 hard to integrate, 5 dropped straight in */
  ease: 1 | 2 | 3 | 4 | 5
  solved: string
  photo?: string
}

export interface ReviewSummary { count: number; average: number; ease: number; spread: [number, number, number, number, number] }

export async function getSampleReviews(item: Pick<StoreItem, 'handle' | 'placeholder'>): Promise<Review[]> {
  if (!isConceptStore() || !item.placeholder) return []
  const { default: data } = await import('@/data/store/sample-reviews.json')
  return ((data.reviews as Record<string, unknown>)[item.handle] ?? []) as Review[]
}

export async function getSampleRatings(): Promise<Record<string, ReviewSummary>> {
  if (!isConceptStore()) return {}
  const { default: data } = await import('@/data/store/sample-reviews.json')
  return Object.fromEntries(Object.entries(data.reviews).map(([h, r]) => [h, summarize(r as Review[])!]))
}

export function summarize(reviews: Review[]): ReviewSummary | null {
  if (!reviews.length) return null
  const mean = (f: (r: Review) => number) => reviews.reduce((t, r) => t + f(r), 0) / reviews.length
  const spread: ReviewSummary['spread'] = [0, 0, 0, 0, 0]
  for (const r of reviews) spread[r.rating - 1]++
  return { count: reviews.length, average: mean((r) => r.rating), ease: mean((r) => r.ease), spread }
}
