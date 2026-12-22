import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import * as commerce from '@/lib/commerce'
import { CommerceError, createCommerce } from '@/lib/commerce'

describe('createCommerce', () => {
  it('uses the local provider by default', async () => {
    expect((await createCommerce({ NEXT_PUBLIC_PLACEHOLDER_PRODUCTS: 'off' }).getProducts()).length).toBe(29)
  })
  it('treats an empty provider value as local', async () => {
    expect((await createCommerce({ NEXT_PUBLIC_COMMERCE_PROVIDER: '', NEXT_PUBLIC_PLACEHOLDER_PRODUCTS: 'off' }).getProducts()).length).toBe(29)
  })
  it('throws CONFIG for shopify without domain/token', () => {
    try {
      createCommerce({ NEXT_PUBLIC_COMMERCE_PROVIDER: 'shopify' })
      expect.unreachable()
    } catch (e) {
      expect(e).toBeInstanceOf(CommerceError)
      expect((e as CommerceError).code).toBe('CONFIG')
    }
  })
  it('creates shopify provider when configured', () => {
    expect(
      createCommerce({
        NEXT_PUBLIC_COMMERCE_PROVIDER: 'shopify',
        NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN: 'x.myshopify.com',
        NEXT_PUBLIC_SHOPIFY_STOREFRONT_TOKEN: 't',
      }),
    ).toBeTruthy()
  })
  it('rejects bad domain and admin tokens', () => {
    const base = { NEXT_PUBLIC_COMMERCE_PROVIDER: 'shopify' }
    expect(() => createCommerce({ ...base, NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN: 'nodot', NEXT_PUBLIC_SHOPIFY_STOREFRONT_TOKEN: 't' })).toThrowError(expect.objectContaining({ code: 'CONFIG' }))
    expect(() => createCommerce({ ...base, NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN: 'x.myshopify.com', NEXT_PUBLIC_SHOPIFY_STOREFRONT_TOKEN: 'shpat_x' })).toThrowError(expect.objectContaining({ code: 'CONFIG' }))
  })
  it('throws CONFIG for unknown provider', () => {
    expect(() => createCommerce({ NEXT_PUBLIC_COMMERCE_PROVIDER: 'bogus' })).toThrowError(
      expect.objectContaining({ code: 'CONFIG' }),
    )
  })
})

describe('public surface', () => {
  it('memoizes getCommerce', () => {
    expect(commerce.getCommerce()).toBe(commerce.getCommerce())
  })
  it('exports helpers but not providers', () => {
    for (const k of ['getInventoryStatus', 'getComplianceFlags', 'refractorsOnlyBanner', 'FINAL_SALE_LABEL', 'getShippingSummary', 'formatMoney', 'getFreeShippingThreshold'])
      expect(k in commerce).toBe(true)
    for (const k of ['createLocalProvider', 'createShopifyProvider', 'seedToProduct', 'loadCatalog'])
      expect(k in commerce).toBe(false)
  })
  it('getFreeShippingThreshold reads env literally', () => {
    const prev = process.env.NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD_USD
    process.env.NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD_USD = '99'
    expect(commerce.getFreeShippingThreshold()).toBe('99')
    if (prev === undefined) delete process.env.NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD_USD
    else process.env.NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD_USD = prev
  })
})

describe('lazy loading', () => {
  it('retries after a failed provider load', async () => {
    let n = 0
    vi.resetModules()
    vi.doMock('@/lib/commerce/providers/local', () => ({
      createLocalProvider: () => {
        n++
        if (n === 1) throw new Error('chunk failed')
        return { getProducts: async () => ['ok'] }
      },
    }))
    const { createCommerce: fresh } = await import('@/lib/commerce')
    const c = fresh({})
    await expect(c.getProducts()).rejects.toThrow('chunk failed')
    await expect(c.getProducts()).resolves.toEqual(['ok'])
    vi.doUnmock('@/lib/commerce/providers/local')
  })
  it('index.ts has no static value import of ./providers/', () => {
    const src = readFileSync(new URL('../../lib/commerce/index.ts', import.meta.url), 'utf8')
    expect(src).not.toMatch(/^import (?!type).*providers\//m)
    expect(src).not.toMatch(/^export .* from '\.\/providers\//m)
  })
})
