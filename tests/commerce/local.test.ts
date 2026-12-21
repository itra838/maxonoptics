import { describe, expect, it } from 'vitest'
import { loadCatalog } from '@/lib/commerce/catalog-schema'
import { deriveCartAttributes, parseOpticsMetafields } from '@/lib/commerce/optics'
import { CommerceError, type StorageLike } from '@/lib/commerce/provider'
import { createLocalProvider, seedToProduct } from '@/lib/commerce/providers/local'

const KEY = 'maxonoptics.cart.v1'
const v = (sku: string) => `gid://maxonoptics/ProductVariant/${sku}`

function memStorage(initial?: string): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>()
  if (initial !== undefined) data.set(KEY, initial)
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, val) => void data.set(k, val),
    removeItem: (k) => void data.delete(k),
  }
}
const throwing: StorageLike = {
  getItem: () => { throw new Error('denied') },
  setItem: () => { throw new Error('denied') },
  removeItem: () => { throw new Error('denied') },
}

describe('catalog queries', () => {
  const p = createLocalProvider({ storage: memStorage() })
  it('lists solar products', async () => {
    expect(await p.getProducts({ collection: 'solar' })).toHaveLength(3)
  })
  it('getProduct unknown is null; sku lookup works', async () => {
    expect(await p.getProduct('nope')).toBeNull()
    expect((await p.getProductBySku('OTL-LXT-200'))?.handle).toBeDefined()
    expect(await p.getProductBySku('NOPE')).toBeNull()
  })
  it('query matches title/vendor/tags/sku case-insensitively; first limits', async () => {
    const hits = await p.getProducts({ query: 'lunt' })
    expect(hits.length).toBeGreaterThan(0)
    expect((await p.getProducts({ query: 'otl-lxt' })).length).toBeGreaterThan(0)
    expect(await p.getProducts({ first: 2 })).toHaveLength(2)
  })
  it('collections', async () => {
    expect((await p.getCollections()).map((c) => c.handle)).toEqual(
      ['telescopes', 'astrophotography', 'mounts', 'solar', 'accessories'],
    )
    const c = await p.getCollection('solar', { first: 1 })
    expect(c?.products?.nodes).toHaveLength(1)
    expect(await p.getCollection('nope')).toBeNull()
  })
})

describe('seedToProduct', () => {
  const { products, collections } = loadCatalog()
  const mapped = products.map((s) => seedToProduct(s, collections))
  it('uses gids, round-trips optics, sale compareAt', () => {
    for (const p of mapped) {
      expect(p.id).toMatch(/^gid:\/\/maxonoptics\/Product\//)
      expect(p.variants.nodes[0].id).toMatch(/^gid:\/\/maxonoptics\/ProductVariant\//)
      expect(parseOpticsMetafields(p.metafields)).toEqual(p.optics)
    }
    const s30 = mapped.find((p) => p.handle === 'zwo-seestar-s30-pro')!
    expect(s30.variants.nodes[0].compareAtPrice).toEqual({ amount: '699.00', currencyCode: 'USD' })
    expect(s30.options).toEqual([{ name: 'Title', values: ['Default Title'] }])
    expect(s30.variants.nodes[0].selectedOptions).toEqual([{ name: 'Title', value: 'Default Title' }])
  })
  it('tags include pillar and sku tags (shared with the CSV export)', () => {
    const { collections, products } = loadCatalog()
    const p = seedToProduct(products.find((x) => x.handle === 'lunt-ls60mt')!, collections)
    expect(p.tags).toContain('pillar:solar')
    for (const x of p.variants.nodes) expect(p.tags).toContain(`sku:${x.sku}`)
  })
  it('LS60MT price range and variants', () => {
    const ls = mapped.find((p) => p.handle === 'lunt-ls60mt')!
    expect(ls.priceRange.minVariantPrice.amount).toBe('1795.00')
    expect(ls.priceRange.maxVariantPrice.amount).toBe('2995.00')
    expect(ls.variants.nodes).toHaveLength(3)
    expect(ls.variants.nodes[0].selectedOptions[0].name).not.toBe('Title')
  })
  it('stock flags', () => {
    const ls = mapped.find((p) => p.handle === 'lunt-ls60mt')!
    const var0 = ls.variants.nodes[0]
    expect(var0.availableForSale).toBe(true)
    expect(var0.quantityAvailable).toBe(products.find((p) => p.handle === 'lunt-ls60mt')!.variants[0].inventoryQuantity)
    expect(ls.collections.nodes[0].handle).toBe('solar')
  })
})

describe('cart', () => {
  it('merges same variant, sets _inventory_status, derives attributes', async () => {
    const p = createLocalProvider({ storage: memStorage() })
    await p.addToCart([{ merchandiseId: v('APT-AD8'), quantity: 1, attributes: [{ key: 'gift', value: 'y' }] }])
    const cart = await p.addToCart([{ merchandiseId: v('APT-AD8'), quantity: 1 }])
    expect(cart.lines.nodes).toHaveLength(1)
    const line = cart.lines.nodes[0]
    expect(line.quantity).toBe(2)
    expect(line.id).toBe('gid://maxonoptics/CartLine/APT-AD8')
    expect(line.attributes).toEqual([{ key: 'gift', value: 'y' }, { key: '_inventory_status', value: 'in_stock' }])
    expect(cart.attributes).toEqual(deriveCartAttributes(cart.lines.nodes))
    expect(cart.totalQuantity).toBe(2)
    expect(cart.cost.totalAmount.amount).toBe('1299.90')
    expect(cart.id).toBe('gid://maxonoptics/Cart/local')
    expect(cart.checkoutUrl).toBe('/checkout')
  })
  it('PowerTank is ground only', async () => {
    const p = createLocalProvider({ storage: memStorage() })
    const cart = await p.addToCart([{ merchandiseId: v('PAOA-CE-18768'), quantity: 1 }])
    expect(cart.attributes).toContainEqual({ key: '_ground_only', value: 'true' })
  })
  it('update/remove', async () => {
    const p = createLocalProvider({ storage: memStorage() })
    await p.addToCart([{ merchandiseId: v('APT-AD8'), quantity: 1 }, { merchandiseId: v('OTL-LXT-200'), quantity: 1 }])
    const id = 'gid://maxonoptics/CartLine/APT-AD8'
    let cart = await p.updateCartLines([{ id, quantity: 3 }])
    expect(cart.lines.nodes.find((l) => l.id === id)?.quantity).toBe(3)
    cart = await p.updateCartLines([{ id, quantity: 0 }])
    expect(cart.lines.nodes).toHaveLength(1)
    cart = await p.removeCartLines(['gid://maxonoptics/CartLine/OTL-LXT-200'])
    expect(cart.lines.nodes).toHaveLength(0)
    expect((await p.getCart())?.totalQuantity).toBe(0)
  })
  it('errors', async () => {
    const p = createLocalProvider({ storage: memStorage() })
    await expect(p.addToCart([{ merchandiseId: 'gid://x', quantity: 1 }])).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await expect(p.addToCart([{ merchandiseId: v('APT-AD8'), quantity: 0 }])).rejects.toMatchObject({ code: 'USER_ERROR' })
    await expect(p.addToCart([{ merchandiseId: v('APT-AD8'), quantity: 1.5 }])).rejects.toBeInstanceOf(CommerceError)
  })
  it('persists v1 shape', async () => {
    const s = memStorage()
    await createLocalProvider({ storage: s }).addToCart([{ merchandiseId: v('APT-AD8'), quantity: 2 }])
    const raw = JSON.parse(s.data.get(KEY)!)
    expect(raw.v).toBe(1)
    expect(raw.lines[0]).toMatchObject({ merchandiseId: v('APT-AD8'), quantity: 2 })
    expect(raw.lines[0].price).toBeUndefined()
    const again = await createLocalProvider({ storage: s }).getCart()
    expect(again?.totalQuantity).toBe(2)
  })
  it.each(['{not json', '[]', '"x"', 'null', JSON.stringify({ v: 2, lines: [] }), JSON.stringify({ v: 1, lines: 'x' })])(
    'recovers from corrupt storage %s',
    async (raw) => {
      const cart = await createLocalProvider({ storage: memStorage(raw) }).getCart()
      expect(cart?.lines.nodes).toEqual([])
    },
  )
  it('drops lines for SKUs no longer in catalog', async () => {
    const raw = JSON.stringify({ v: 1, lines: [
      { merchandiseId: v('GONE'), quantity: 1, attributes: [] },
      { merchandiseId: v('APT-AD8'), quantity: 1, attributes: [] },
    ] })
    const cart = await createLocalProvider({ storage: memStorage(raw) }).getCart()
    expect(cart?.lines.nodes.map((l) => l.merchandise.sku)).toEqual(['APT-AD8'])
  })
  it('keeps an in-memory cart within the instance when storage throws', async () => {
    const p = createLocalProvider({ storage: throwing })
    expect((await p.getCart())?.lines.nodes).toEqual([])
    const cart = await p.addToCart([{ merchandiseId: v('APT-AD8'), quantity: 1 }])
    expect(cart.totalQuantity).toBe(1)
    expect((await p.getCart())?.totalQuantity).toBe(1)
  })
  it('null storage: empty cart, no checkout url, mutations throw CONFIG', async () => {
    const p = createLocalProvider({ storage: null })
    expect((await p.getCart())?.lines.nodes).toEqual([])
    expect(await p.getCheckoutUrl()).toBeNull()
    for (const call of [
      () => p.addToCart([{ merchandiseId: v('APT-AD8'), quantity: 1 }]),
      () => p.updateCartLines([{ id: 'x', quantity: 1 }]),
      () => p.removeCartLines(['x']),
    ]) {
      await expect(call()).rejects.toMatchObject({ code: 'CONFIG', message: expect.stringContaining('Cart is client-only') })
    }
  })
  it('SSR default (no window) behaves as null storage and shares nothing', async () => {
    expect(typeof window).toBe('undefined')
    const a = createLocalProvider()
    await expect(a.addToCart([{ merchandiseId: v('APT-AD8'), quantity: 1 }])).rejects.toMatchObject({ code: 'CONFIG' })
    expect((await createLocalProvider().getCart())?.totalQuantity).toBe(0)
  })
  it('checkout url', async () => {
    const p = createLocalProvider({ storage: memStorage() })
    expect(await p.getCheckoutUrl()).toBeNull()
    await p.addToCart([{ merchandiseId: v('APT-AD8'), quantity: 1 }])
    expect(await p.getCheckoutUrl()).toBe('/checkout')
  })
})
