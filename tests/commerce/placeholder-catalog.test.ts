import { describe, expect, it } from 'vitest'
import { toStoreSpec } from '@/lib/backfocus/store-specs'
import { createCommerce } from '@/lib/commerce'
import { loadCatalog, PILLAR_HANDLES } from '@/lib/commerce/catalog-schema'
import { loadCatalogWithPlaceholders, loadPlaceholderProducts, PLACEHOLDER_TAG } from '@/lib/commerce/placeholder-catalog'

const placeholders = loadPlaceholderProducts()
const seed = loadCatalog().products
const variants = placeholders.flatMap((p) => p.variants)

describe('placeholder catalog', () => {
  it('fills every category', () => {
    for (const pillar of PILLAR_HANDLES) expect(placeholders.filter((p) => p.pillar === pillar).length).toBeGreaterThanOrEqual(10)
  })

  it('has unique handles, SKUs and barcodes across the whole catalog', () => {
    const all = loadCatalogWithPlaceholders().products
    for (const ids of [all.map((p) => p.handle), all.flatMap((p) => p.variants.map((v) => v.sku)), variants.map((v) => v.barcode)]) {
      expect(new Set(ids).size).toBe(ids.length)
    }
  })

  it('never uses a real vendor, an image or a barcode outside the in-store range', () => {
    const real = new Set(seed.map((p) => p.vendor))
    for (const p of placeholders) {
      expect(real.has(p.vendor), p.handle).toBe(false)
      expect(p.images).toEqual([])
    }
    for (const v of variants) expect(v.barcode).toMatch(/^2\d{11}$/)
  })

  it('has complete listings: description sections, MPN, weight and one variant per option value', () => {
    for (const p of placeholders) {
      expect(p.descriptionHtml, p.handle).toMatch(/Key features.*Specifications.*In the box/)
      expect(p.mpn).toBeDefined()
      expect(p.variants.every((v) => v.weightGrams)).toBe(true)
      if (p.options) expect(p.variants.map((v) => v.optionValue)).toEqual(p.options.values)
      else expect(p.variants).toHaveLength(1)
    }
  })

  it('covers every stock state, including sold out', () => {
    const modes = new Set(placeholders.map((p) => p.optics.inventory_status_mode))
    expect([...modes].sort()).toEqual(['built_to_order', 'in_stock', 'more_on_way', 'pre_order'])
    expect(placeholders.some((p) => p.optics.inventory_status_mode === 'in_stock' && p.variants.every((v) => v.inventoryQuantity === 0))).toBe(true)
  })

  it('keeps focal ratio consistent with aperture and focal length', () => {
    for (const { handle, optics: o } of placeholders) {
      if (o.aperture_mm && o.focal_length_mm) expect(o.focal_ratio, handle).toBeCloseTo(o.focal_length_mm / o.aperture_mm, 1)
    }
  })

  it('stays out of the seed catalog, which is what the Shopify export reads', () => {
    expect(seed.some((p) => p.tags.includes(PLACEHOLDER_TAG))).toBe(false)
  })
})

describe('placeholder visibility', () => {
  const count = async (env: Record<string, string>) =>
    (await createCommerce(env).getProducts()).filter((p) => p.tags.includes(PLACEHOLDER_TAG)).length
  it('shows them in development and hides them in production by default', async () => {
    expect(await count({ NODE_ENV: 'development' })).toBe(placeholders.length)
    expect(await count({ NODE_ENV: 'production' })).toBe(0)
  })
  it('follows the switch in either direction', async () => {
    expect(await count({ NODE_ENV: 'production', NEXT_PUBLIC_PLACEHOLDER_PRODUCTS: 'on' })).toBe(placeholders.length)
    expect(await count({ NODE_ENV: 'development', NEXT_PUBLIC_PLACEHOLDER_PRODUCTS: 'off' })).toBe(0)
  })
})

describe('placeholders in the Backfocus part finder', () => {
  it('gives every train part a length, except sets of several lengths', async () => {
    const specs = (await createCommerce({ NEXT_PUBLIC_PLACEHOLDER_PRODUCTS: 'on' }).getProducts({ query: PLACEHOLDER_TAG }))
      .map(toStoreSpec).filter((s) => s !== null)
    expect(new Set(specs.map((s) => s.kind))).toEqual(
      new Set(['corrector', 'camera', 'filter', 'oag', 'wheel', 'drawer', 'rotator', 'tilt', 'spacer', 'adapter', 'shim']),
    )
    expect(specs.filter((s) => s.lengthMm === null).map((s) => s.handle).sort()).toEqual([
      'brackwater-m48-fine-tuning-shims-set',
      'brackwater-m48-spacer-set',
    ])
  })
})
