import { describe, expect, it } from 'vitest'
import { loadCatalog, productSchema } from '@/lib/commerce/catalog-schema'

const PILLARS = ['telescopes', 'astrophotography', 'mounts', 'solar', 'accessories']
const { collections, products } = loadCatalog()
const allVariants = products.flatMap((p) => p.variants.map((v) => ({ p, v })))

// [handle, sku(s), price, compareAtPrice?] — spec §9 table (price = sale, compareAt = regular).
type Row = [string, Record<string, [string, string?]>]
const PINS: Row[] = [
  ['zwo-seestar-s30-pro', { 'ZWO-SEESTAR-S30-PRO': ['664.00', '699.00'] }],
  ['zwo-seestar-s50-pro', { 'MXO-ZWO-SEESTAR-S50-PRO': ['999.00'] }],
  ['apertura-ad8-dobsonian', { 'APT-AD8': ['649.95', '699.95'] }],
  ['sky-watcher-heritage-150-f5', { 'MXO-SKW-HERITAGE-150': ['309.00', '355.00'] }],
  ['askar-71f-quadruplet', { 'MXO-ASK-71F': ['569.05', '599.00'] }],
  ['askar-91f', { 'MXO-ASK-91F': ['949.05', '999.00'] }],
  ['william-optics-cat-a-51-wifd', { 'MXO-WO-CAT51-WIFD': ['720.10', '758.00'] }],
  ['askar-sqa70', { 'MXO-ASK-SQA70': ['1515.25', '1595.00'] }],
  ['zwo-asi678mc', { 'MXO-ZWO-ASI678MC': ['299.00', '349.00'] }],
  ['zwo-asiair-plus-256gb', { 'MXO-ZWO-ASIAIR-PLUS-256': ['319.00', '399.00'] }],
  ['zwo-asi585mc-pro', { 'MXO-ZWO-ASI585MC-PRO': ['479.00', '599.00'] }],
  ['zwo-asi533mc-pro', { 'MXO-ZWO-ASI533MC-PRO': ['719.00', '799.00'] }],
  ['zwo-asi2600mc-pro', { 'MXO-ZWO-ASI2600MC-PRO': ['1349.00', '1499.00'] }],
  ['zwo-asi2600mm-pro-v2', { 'MXO-ZWO-ASI2600MM-PRO-V2': ['1799.00', '1999.00'] }],
  ['sky-watcher-az-gti', { 'MXO-SKW-AZGTI': ['439.00', '525.00'] }],
  ['sky-watcher-star-adventurer-gti-kit', { 'MXO-SKW-SA-GTI-KIT': ['679.00', '830.00'] }],
  ['sky-watcher-eq6-r-pro', { 'MXO-SKW-EQ6R-PRO': ['1899.00', '2250.00'] }],
  ['sky-watcher-wave-150i-pro-head', { 'MXO-SKW-WAVE-150I': ['2299.00', '2495.00'] }],
  ['zwo-am5n-tc40-tripod', { 'MXO-ZWO-AM5N-TC40': ['1999.00', '2299.00'] }],
  ['touptek-atlas-sh20', { 'MXO-TTK-ATLAS-SH20': ['2299.00', '2499.00'] }],
  ['baader-mark-ii-2in-cool-ceramic-herschel-photo', { 'MXO-BAA-HERSCHEL-2-PHOTO': ['750.00'] }],
  [
    'lunt-ls60mt',
    {
      'MXO-LUN-LS60MT-STD': ['1795.00'],
      'MXO-LUN-LS60MT-ENH': ['1995.00'],
      'MXO-LUN-LS60MT-PDS': ['2995.00'],
    },
  ],
  [
    'sky-watcher-heliostar-76ha',
    { 'SKW-S11315': ['3395.00'], 'MXO-SKW-HELIOSTAR76-SQ': ['3895.00'] },
  ],
  ['optolong-l-extreme-2in-7nm', { 'OTL-LXT-200': ['296.00', '329.00'] }],
  ['antlia-alp-t-2in-5nm', { 'MXO-ANT-ALPT-2': ['380.00'] }],
  ['optolong-l-ultimate-2in-3nm', { 'MXO-OTL-LULT-2': ['377.00', '419.00'] }],
  [
    'zwo-gen2-magnetic-filter-drawer',
    { 'MXO-ZWO-FD2-M42': ['71.00', '79.00'], 'MXO-ZWO-FD2-M54': ['71.00', '79.00'] },
  ],
  ['apertura-5a-ac-adapter-12v', { 'MXO-APT-5A-AC': ['49.95'] }],
  ['celestron-powertank-lithium-pro', { 'PAOA-CE-18768': ['219.95'] }],
]

const bySlug = (h: string) => products.find((p) => p.handle === h)!

describe('catalog seed', () => {
  it('has exactly 5 collections in spec order', () => {
    expect(collections.map((c) => c.handle)).toEqual(PILLARS)
  })

  it('has 25–30 products (29) and ≥3 per pillar', () => {
    expect(products.length).toBeGreaterThanOrEqual(25)
    expect(products.length).toBeLessThanOrEqual(30)
    expect(products.length).toBe(29)
    for (const pillar of PILLARS) {
      expect(products.filter((p) => p.pillar === pillar).length).toBeGreaterThanOrEqual(3)
    }
  })

  it('has unique handles and unique, well-formed SKUs', () => {
    const handles = products.map((p) => p.handle)
    expect(new Set(handles).size).toBe(handles.length)
    const skus = allVariants.map(({ v }) => v.sku)
    expect(new Set(skus).size).toBe(skus.length)
    for (const sku of skus) expect(sku).toMatch(/^[A-Z0-9]+(-[A-Z0-9]+)*$/)
  })

  it('has two-decimal prices and compareAtPrice > price', () => {
    for (const { v } of allVariants) {
      expect(v.price).toMatch(/^\d+\.\d{2}$/)
      if (v.compareAtPrice !== undefined) {
        expect(v.compareAtPrice).toMatch(/^\d+\.\d{2}$/)
        expect(Number(v.compareAtPrice)).toBeGreaterThan(Number(v.price))
      }
    }
  })

  describe('pins report prices', () => {
    it('covers all 29 products', () => {
      expect(PINS.length).toBe(29)
      expect(PINS.map((r) => r[0]).sort()).toEqual(products.map((p) => p.handle).sort())
    })
    it.each(PINS)('%s', (handle, skus) => {
      const p = bySlug(handle)
      expect(p, handle).toBeDefined()
      expect(p.variants.map((v) => v.sku).sort()).toEqual(Object.keys(skus).sort())
      for (const [sku, [price, compareAt]] of Object.entries(skus)) {
        const v = p.variants.find((x) => x.sku === sku)!
        expect(v.price).toBe(price)
        expect(v.compareAtPrice).toBe(compareAt)
      }
    })
  })

  it('rejects reviews/rating keys', () => {
    const valid = products[0]
    expect(productSchema.safeParse(valid).success).toBe(true)
    expect(productSchema.safeParse({ ...valid, reviews: [] }).success).toBe(false)
    expect(productSchema.safeParse({ ...valid, rating: 5 }).success).toBe(false)
    expect(productSchema.safeParse({ ...valid, optics: { ...valid.optics, rating: 5 } }).success).toBe(false)
  })

  it('carries compliance and status metafields', () => {
    const pt = bySlug('celestron-powertank-lithium-pro')
    expect(pt.optics.battery_capacity_wh).toBe(158.74)
    expect(pt.optics.battery_un_number).toBe('UN3480')
    expect(pt.mpn).toBe('18768')
    expect(bySlug('baader-mark-ii-2in-cool-ceramic-herschel-photo').optics.max_refractor_aperture_mm).toBe(150)
    const lunt = bySlug('lunt-ls60mt')
    expect(lunt.optics.inventory_status_mode).toBe('built_to_order')
    expect(lunt.optics.inventory_eta).toBe('4–8 Weeks')
    expect(bySlug('touptek-atlas-sh20').optics.inventory_status_mode).toBe('pre_order')
    expect(bySlug('sky-watcher-heliostar-76ha').mpn).toBe('S11315')
  })

  it('sets inventory_eta only for built_to_order and mpn only where verified', () => {
    for (const p of products) {
      expect(p.optics.inventory_status_mode).toBeDefined()
      if (p.optics.inventory_status_mode !== 'built_to_order') expect(p.optics.inventory_eta).toBeUndefined()
    }
    expect(products.filter((p) => p.mpn).map((p) => p.handle).sort()).toEqual([
      'celestron-powertank-lithium-pro',
      'sky-watcher-heliostar-76ha',
    ])
  })

  it('has sources on every product and no final_sale seed', () => {
    for (const p of products) {
      expect(p.sources.length).toBeGreaterThanOrEqual(1)
      expect(p.sources).toContain('docs/research/market-research.md#3')
      expect(p.optics.final_sale).toBeUndefined()
    }
  })
  it('takes optics that the research report lacks from a recorded web source, never from the name', () => {
    for (const h of ['askar-71f-quadruplet', 'askar-91f', 'william-optics-cat-a-51-wifd', 'askar-sqa70']) {
      expect(bySlug(h).optics.focal_length_mm).toBeDefined()
      expect(bySlug(h).optics.optical_design).toBe('Flat-Field Refractor')
    }
    for (const p of products) if (p.optics.aperture_mm !== undefined) expect(p.sources.some((x) => x.startsWith('https://')), p.handle).toBe(true)
    expect(bySlug('sky-watcher-heritage-150-f5').optics.focal_ratio).toBe(5)
  })
})
