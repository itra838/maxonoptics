import { describe, expect, it } from 'vitest'
import { loadCatalog, type SeedProduct } from '../../lib/commerce/catalog-schema'
import { deriveProductTags } from '../../lib/commerce/catalog-tags'
import { OPTICS_METAFIELDS } from '../../lib/commerce/optics'
import {
  buildHeader,
  buildMetafieldDefinitions,
  productToRows,
  toCsv,
  SHOPIFY_BASE_COLUMNS,
} from '../../scripts/lib/shopify-csv'

const { products } = loadCatalog()
const byHandle = (h: string): SeedProduct => {
  const p = products.find((x) => x.handle === h)
  if (!p) throw new Error(`missing ${h}`)
  return p
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQ = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (inQ) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++ } else inQ = false
      } else field += c
    } else if (c === '"') inQ = true
    else if (c === ',') { row.push(field); field = '' }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = '' }
    else field += c
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row) }
  return rows
}

describe('header', () => {
  const h = buildHeader()
  it('starts with base columns and has metafield columns', () => {
    expect(h.slice(0, 4)).toEqual(['Title', 'URL handle', 'Description', 'Vendor'])
    expect(h.slice(0, SHOPIFY_BASE_COLUMNS.length)).toEqual([...SHOPIFY_BASE_COLUMNS])
    for (const f of OPTICS_METAFIELDS) {
      expect(h).toContain(`${f.label} (product.metafields.optics.${f.key})`)
    }
    expect(h).toContain('Aperture (mm) (product.metafields.optics.aperture_mm)')
    expect(h.length).toBe(SHOPIFY_BASE_COLUMNS.length + 50)
    expect(h[h.indexOf('SKU') + 1]).toBe('Variant Barcodes')
  })
  it('has no duplicates', () => {
    expect(new Set(h).size).toBe(h.length)
  })
})

describe('productToRows', () => {
  it('LS60MT: 3 rows, product fields on row 1 only', () => {
    const rows = productToRows(byHandle('lunt-ls60mt'))
    expect(rows).toHaveLength(3)
    const [r1, r2, r3] = rows
    expect(r1['Title']).toBeTruthy()
    expect(r1['Vendor']).toBeTruthy()
    expect(r1['Tags']).toContain('pillar:solar')
    expect(r1['Continue selling when out of stock']).toBe('continue')
    expect(r1['Option1 name']).toBe('Configuration')
    expect(r1['Status']).toBe('active')
    expect(r1['Solar Wavelength (product.metafields.optics.solar_wavelength)']).toBeTruthy()
    for (const r of [r2, r3]) {
      expect(r['URL handle']).toBe('lunt-ls60mt')
      expect(r['SKU']).toBeTruthy()
      expect(r['Option1 value']).toBeTruthy()
      expect(r['Price']).toBeTruthy()
      expect(r['Title'] ?? '').toBe('')
      expect(r['Vendor'] ?? '').toBe('')
      expect(r['Tags'] ?? '').toBe('')
      expect(r['Status'] ?? '').toBe('')
      expect(r['Solar Wavelength (product.metafields.optics.solar_wavelength)'] ?? '').toBe('')
    }
  })
  it('AD8 single variant', () => {
    const p = products.find((x) => x.variants.some((v) => v.sku === 'APT-AD8'))!
    const [r] = productToRows(p)
    expect(r['Option1 name']).toBe('Title')
    expect(r['Option1 value']).toBe('Default Title')
    expect(r['Price']).toBe('649.95')
    expect(r['Compare-at price']).toBe('699.95')
    expect(r['Continue selling when out of stock']).toBe('deny')
    expect(r['Status']).toBe('active')
  })
  it('PowerTank is ground-only', () => {
    const p = products.find((x) => x.variants.some((v) => v.sku === 'PAOA-CE-18768'))!
    const [r] = productToRows(p)
    expect(r['Tags']).toContain('shipping:ground-only')
    expect(r['Battery Capacity (Wh) (product.metafields.optics.battery_capacity_wh)']).toBe('158.74')
  })
  it('pillar tag appears once and final-sale is added', () => {
    const base = byHandle('lunt-ls60mt')
    const p: SeedProduct = {
      ...base,
      tags: ['pillar:solar', 'x'],
      optics: { ...base.optics, final_sale: true },
    }
    const tags = productToRows(p)[0]['Tags'].split(', ')
    expect(tags.filter((t) => t === 'pillar:solar')).toHaveLength(1)
    expect(tags).toContain('final-sale')
  })
  it('Tags match deriveProductTags (sku tags) and barcode column is filled or blank', () => {
    const base = byHandle('lunt-ls60mt')
    const p: SeedProduct = { ...base, variants: [{ ...base.variants[0], barcode: '0123456789012' }, ...base.variants.slice(1)] }
    const rows = productToRows(p)
    expect(rows[0]['Tags']).toBe(deriveProductTags(p).join(', '))
    expect(rows[0]['Tags']).toContain(`sku:${p.variants[0].sku}`)
    expect(rows[0]['Variant Barcodes']).toBe('0123456789012')
    expect(productToRows(base)[0]['Variant Barcodes']).toBe('')
  })
  it('extra images get their own rows', () => {
    const base = byHandle('lunt-ls60mt')
    const p: SeedProduct = {
      ...base,
      images: [
        { url: 'https://x/1.jpg', altText: 'a' },
        { url: 'https://x/2.jpg', altText: 'b' },
      ],
    }
    const rows = productToRows(p)
    expect(rows).toHaveLength(4)
    expect(rows[0]['Product image URL']).toBe('https://x/1.jpg')
    expect(rows[3]['Product image URL']).toBe('https://x/2.jpg')
    expect(rows[3]['Image position']).toBe('2')
    expect(rows[3]['SKU'] ?? '').toBe('')
  })
})

describe('toCsv', () => {
  it('escapes inch marks and commas', () => {
    expect(toCsv([['Optolong L-eXtreme 2" (7nm), dual-band']])).toBe('"Optolong L-eXtreme 2"" (7nm), dual-band"\n')
  })
  it('keeps newlines inside quotes', () => {
    const out = toCsv([['a\nb', 'c']])
    expect(out).toBe('"a\nb",c\n')
    expect(parseCsv(out)).toEqual([['a\nb', 'c']])
  })
})

describe('full export', () => {
  it('29 products, 33 rows, consistent field counts', () => {
    const header = buildHeader()
    const rows = products.flatMap((p) => productToRows(p))
    expect(products).toHaveLength(29)
    expect(rows).toHaveLength(products.reduce((n, p) => n + p.variants.length, 0))
    expect(rows).toHaveLength(33)
    const csv = toCsv([header, ...rows.map((r) => header.map((c) => r[c] ?? ''))])
    const parsed = parseCsv(csv)
    expect(parsed).toHaveLength(34)
    for (const line of parsed) expect(line).toHaveLength(header.length)
  })
})

describe('buildMetafieldDefinitions', () => {
  it('maps registry in order with choices validation on inventory_status_mode', () => {
    const defs = buildMetafieldDefinitions()
    expect(defs.map((d) => d.key)).toEqual(OPTICS_METAFIELDS.map((f) => f.key))
    expect(defs[1]).toEqual({ namespace: 'optics', key: 'aperture_mm', type: 'number_integer', name: 'Aperture (mm)' })
    const inv = defs.find((d) => d.key === 'inventory_status_mode')
    expect(inv?.validations).toEqual([
      { name: 'choices', value: '["in_stock","more_on_way","pre_order","built_to_order"]' },
    ])
    expect(defs.filter((d) => 'validations' in d).map((d) => d.key)).toEqual(['inventory_status_mode', 'dovetail', 'saddle', 'power_source', 'filter_sizes', 'barrel_sizes'])
  })
})
