import { describe, expect, it } from 'vitest'
import {
  FINAL_SALE_LABEL,
  OPTICS_METAFIELDS,
  deriveCartAttributes,
  getComplianceFlags,
  getInventoryStatus,
  getShippingSummary,
  parseOpticsMetafields,
  refractorsOnlyBanner,
  serializeOpticsValue,
} from '@/lib/commerce/optics'
import type { Cart, CartLine, Metafield, OpticsSpecs, Product, ProductVariant } from '@/lib/commerce/types'

const m = (amount: string) => ({ amount, currencyCode: 'USD' as const })

function variant(sku: string, qty: number | null = 5): ProductVariant {
  return {
    id: `gid://maxonoptics/ProductVariant/${sku}`, title: 'Default', sku, barcode: null,
    availableForSale: true, currentlyNotInStock: false, quantityAvailable: qty, weight: null, weightUnit: 'GRAMS',
    selectedOptions: [], price: m('10.00'), compareAtPrice: null, image: null,
  }
}
function product(optics: OpticsSpecs, handle = 'p'): Product {
  return {
    id: `gid://maxonoptics/Product/${handle}`, handle, title: handle, vendor: 'V', productType: 'T',
    descriptionHtml: '', tags: [], options: [], priceRange: { minVariantPrice: m('10.00'), maxVariantPrice: m('10.00') },
    compareAtPriceRange: { minVariantPrice: m('0.00'), maxVariantPrice: m('0.00') },
    featuredImage: null, images: { nodes: [] }, variants: { nodes: [] }, collections: { nodes: [] },
    metafields: [], optics,
  }
}
function line(sku: string, optics: OpticsSpecs, qty = 1, price = '10.00'): CartLine {
  return {
    id: `line-${sku}`, quantity: qty, attributes: [],
    merchandise: { ...variant(sku), product: { id: 'x', handle: sku, title: sku, vendor: 'V', optics } },
    cost: { totalAmount: m(price) },
  }
}
function cart(lines: CartLine[], subtotal: string): Cart {
  return {
    id: 'c', checkoutUrl: 'https://x', totalQuantity: lines.length, attributes: [],
    lines: { nodes: lines }, cost: { subtotalAmount: m(subtotal), totalAmount: m(subtotal) },
  }
}

describe('registry', () => {
  it('matches OpticsSpecs', () => {
    expect(OPTICS_METAFIELDS.length).toBe(27)
    const keys = OPTICS_METAFIELDS.map((f) => f.key)
    expect(new Set(keys).size).toBe(27)
    expect(keys).toContain('inventory_status_mode')
    expect(keys).toContain('battery_capacity_wh')
    expect(keys[0]).toBe('optical_design')
    expect(keys[26]).toBe('inventory_eta')
  })
  it('has CSV-safe labels', () => {
    for (const f of OPTICS_METAFIELDS) {
      expect(f.label).not.toContain(',')
      expect(f.label.replace(/\s\([^()]*\)$/, '')).not.toMatch(/[()]/)
    }
  })
})

describe('parseOpticsMetafields', () => {
  it('parses typed values', () => {
    const mfs = [
      { namespace: 'optics', key: 'aperture_mm', type: 'number_integer', value: '91' },
      { namespace: 'optics', key: 'thread_interface', type: 'list.single_line_text_field', value: '["M48","M54"]' },
      { namespace: 'optics', key: 'final_sale', type: 'boolean', value: 'true' },
      null,
    ] as (Metafield | null)[]
    expect(parseOpticsMetafields(mfs)).toEqual({ aperture_mm: 91, thread_interface: ['M48', 'M54'], final_sale: true })
  })
  it('ignores unknown keys and omits malformed numbers', () => {
    const mfs = [
      { namespace: 'optics', key: 'bogus', type: 'number_integer', value: '1' },
      { namespace: 'optics', key: 'aperture_mm', type: 'number_integer', value: 'abc' },
      { namespace: 'optics', key: 'thread_interface', type: 'list.single_line_text_field', value: 'not json' },
    ] as unknown as (Metafield | null)[]
    expect(parseOpticsMetafields(mfs)).toEqual({})
  })
})

describe('serializeOpticsValue', () => {
  it('serializes for CSV', () => {
    expect(serializeOpticsValue('thread_interface', ['M48', 'M54'])).toBe('M48; M54')
    expect(serializeOpticsValue('final_sale', true)).toBe('true')
    expect(serializeOpticsValue('battery_capacity_wh', 158.74)).toBe('158.74')
    expect(serializeOpticsValue('aperture_mm', undefined)).toBe('')
  })
})

describe('getInventoryStatus', () => {
  it('in stock with qty', () => {
    const s = getInventoryStatus(product({}), variant('A', 12))
    expect(s).toEqual({ mode: 'in_stock', label: 'In Stock (12 Available) — Ships Same/Next Business Day', purchasable: true, requiresDelayConsent: false })
  })
  it('in stock unknown qty', () => {
    expect(getInventoryStatus(product({ inventory_status_mode: 'in_stock' }), variant('A', null)).label)
      .toBe('In Stock — Ships Same/Next Business Day')
  })
  it('sold out', () => {
    const s = getInventoryStatus(product({}), variant('A', 0))
    expect(s.mode).toBe('sold_out')
    expect(s.label).toBe('Out of Stock')
    expect(s.purchasable).toBe(false)
  })
  it('more on the way', () => {
    const p = product({ inventory_status_mode: 'more_on_way', inventory_eta: 'Feb 2027' })
    const s = getInventoryStatus(p, variant('A', 0))
    expect(s.label).toBe('More On The Way (Est. Feb 2027)')
    expect(s.requiresDelayConsent).toBe(true)
    expect(s.purchasable).toBe(true)
    expect(getInventoryStatus(product({ inventory_status_mode: 'more_on_way' }), variant('A', 0)).label).toBe('More On The Way')
  })
  it('pre-order and built to order', () => {
    expect(getInventoryStatus(product({ inventory_status_mode: 'pre_order' }), variant('A', null)).label)
      .toBe('Pre-Order — Subject to Tariff & Manufacturer Price Confirmation')
    const b = getInventoryStatus(product({ inventory_status_mode: 'built_to_order' }), variant('A', null))
    expect(b.label).toBe('Built to Order (Est. 4–8 Weeks)')
    expect(b.requiresDelayConsent).toBe(true)
  })
})

describe('compliance', () => {
  it('hazmat is strictly greater than 100 Wh', () => {
    expect(getComplianceFlags({ battery_capacity_wh: 158.74, battery_un_number: 'UN3480' })).toMatchObject({ hazmatGroundOnly: true, unNumber: 'UN3480' })
    expect(getComplianceFlags({ battery_capacity_wh: 100 }).hazmatGroundOnly).toBe(false)
    expect(getComplianceFlags({}).unNumber).toBeNull()
  })
  it('refractors only banner and final sale', () => {
    expect(getComplianceFlags({ max_refractor_aperture_mm: 150 }).refractorsOnly).toEqual({ maxApertureMm: 150 })
    expect(getComplianceFlags({}).refractorsOnly).toBeNull()
    expect(refractorsOnlyBanner(150)).toBe('REFRACTORS ONLY (≤150mm) — NEVER USE ON REFLECTORS OR SCTs')
    expect(getComplianceFlags({ final_sale: true }).finalSale).toBe(true)
    expect(FINAL_SALE_LABEL).toBe('Final Sale / Non-Returnable')
  })
})

describe('deriveCartAttributes', () => {
  it('flags hazmat and final sale', () => {
    const lines = [line('BATT', { battery_capacity_wh: 158.74 }), line('TEST-FILM', { final_sale: true })]
    expect(deriveCartAttributes(lines)).toEqual([
      { key: '_ship_country', value: 'US' },
      { key: '_ground_only', value: 'true' },
      { key: '_final_sale_skus', value: 'TEST-FILM' },
      { key: '_requires_delay_consent', value: 'false' },
    ])
  })
  it('dedupes, orders, and handles empty/consent', () => {
    const lines = [line('B', { final_sale: true }), line('A', { final_sale: true }), line('B', { final_sale: true }),
      line('C', { inventory_status_mode: 'pre_order' })]
    const a = Object.fromEntries(deriveCartAttributes(lines).map((x) => [x.key, x.value]))
    expect(a._final_sale_skus).toBe('B,A')
    expect(a._requires_delay_consent).toBe('true')
    expect(a._ground_only).toBe('false')
    expect(deriveCartAttributes([]).find((x) => x.key === '_final_sale_skus')?.value).toBe('')
  })
})

describe('getShippingSummary', () => {
  it('computes amount to free shipping', () => {
    const s = getShippingSummary(cart([], '149.95'), '199')
    expect(s.amountToFreeShipping?.amount).toBe('49.05')
    expect(s.freeShippingThreshold?.amount).toBe('199.00')
    expect(s.usOnly).toBe(true)
  })
  it('clamps at zero', () => {
    expect(getShippingSummary(cart([], '250.00'), '199').amountToFreeShipping?.amount).toBe('0.00')
  })
  it('undefined/invalid threshold is null', () => {
    for (const t of [undefined, '', 'abc']) {
      const s = getShippingSummary(cart([], '10'), t)
      expect(s.freeShippingThreshold).toBeNull()
      expect(s.amountToFreeShipping).toBeNull()
    }
  })
  it('reports groundOnly from lines', () => {
    expect(getShippingSummary(cart([line('B', { battery_capacity_wh: 200 })], '10'), undefined).groundOnly).toBe(true)
  })
})
