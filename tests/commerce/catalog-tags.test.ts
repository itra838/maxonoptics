import { describe, expect, it } from 'vitest'
import { loadCatalog } from '@/lib/commerce/catalog-schema'
import { deriveProductTags } from '@/lib/commerce/catalog-tags'
import { matchesQuery } from '@/lib/commerce/search'
import { seedToProduct } from '@/lib/commerce/providers/local'

const { collections, products } = loadCatalog()
const base = products.find((p) => p.handle === 'lunt-ls60mt')!

describe('deriveProductTags', () => {
  it('adds pillar once, sku tags per variant, dedupes keeping order', () => {
    const p = { ...base, tags: ['x', 'pillar:solar', 'x', `sku:${base.variants[0].sku}`] }
    const tags = deriveProductTags(p)
    expect(tags.slice(0, 2)).toEqual(['x', 'pillar:solar'])
    expect(tags.filter((t) => t === 'pillar:solar')).toHaveLength(1)
    for (const v of p.variants) expect(tags.filter((t) => t === `sku:${v.sku}`)).toHaveLength(1)
  })
  it('adds final-sale and shipping:ground-only from flags', () => {
    const p = { ...base, optics: { ...base.optics, final_sale: true, battery_capacity_wh: 150 } }
    const tags = deriveProductTags(p)
    expect(tags).toContain('final-sale')
    expect(tags).toContain('shipping:ground-only')
    expect(deriveProductTags({ ...base, optics: { ...base.optics, final_sale: undefined, battery_capacity_wh: undefined } })).not.toContain('final-sale')
  })
})

describe('matchesQuery', () => {
  const p = seedToProduct(base, collections)
  it('matches title, vendor, tag and sku case-insensitively', () => {
    expect(matchesQuery(p, p.title.toUpperCase())).toBe(true)
    expect(matchesQuery(p, p.vendor.toLowerCase())).toBe(true)
    expect(matchesQuery(p, 'PILLAR:SOLAR')).toBe(true)
    expect(matchesQuery(p, base.variants[0].sku.toLowerCase())).toBe(true)
    expect(matchesQuery(p, 'zzz-nomatch')).toBe(false)
  })
})
