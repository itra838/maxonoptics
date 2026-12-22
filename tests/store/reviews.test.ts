import { afterEach, describe, expect, it, vi } from 'vitest'
import sample from '@/data/store/sample-reviews.json'
import { loadCatalog } from '@/lib/commerce/catalog-schema'
import { loadPlaceholderProducts } from '@/lib/commerce/placeholder-catalog'
import { getSampleRatings, getSampleReviews, summarize } from '@/lib/store/reviews'

afterEach(() => vi.unstubAllEnvs())

describe('sample reviews', () => {
  it('exist only for placeholder products', () => {
    const fake = new Set(loadPlaceholderProducts().map((p) => p.handle))
    const real = new Set(loadCatalog().products.map((p) => p.handle))
    for (const h of Object.keys(sample.reviews)) {
      expect(fake.has(h), h).toBe(true)
      expect(real.has(h), h).toBe(false)
    }
  })
  it('never load once the real catalog is on, or for a real product', async () => {
    const handle = Object.keys(sample.reviews)[0]
    expect((await getSampleReviews({ handle, placeholder: true })).length).toBeGreaterThan(0)
    expect(await getSampleReviews({ handle, placeholder: false })).toEqual([])
    vi.stubEnv('NEXT_PUBLIC_PLACEHOLDER_PRODUCTS', 'off')
    expect(await getSampleReviews({ handle, placeholder: true })).toEqual([])
    expect(await getSampleRatings()).toEqual({})
  })
  it('summarize to a rating and a spread', () => {
    expect(summarize([])).toBeNull()
    const s = summarize(Object.values(sample.reviews)[0] as never)!
    expect(s.spread.reduce((a, b) => a + b)).toBe(s.count)
  })
})
