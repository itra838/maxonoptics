import { describe, expect, it, vi } from 'vitest'
import { deriveCartAttributes, parseOpticsMetafields } from '@/lib/commerce/optics'
import { CommerceError, type StorageLike } from '@/lib/commerce/provider'
import { createShopifyProvider, SHOPIFY_API_VERSION } from '@/lib/commerce/providers/shopify'
import { CART_FRAGMENT, PRODUCT_FRAGMENT } from '@/lib/commerce/providers/shopify-queries'
import productFx from './fixtures/shopify/product-askar-91f.json'
import variantFx from './fixtures/shopify/variant-askar-91f.json'
import cartFx from './fixtures/shopify/cart.json'
import cartEmptyFx from './fixtures/shopify/cart-empty.json'

const KEY = 'maxonoptics.shopifyCartId.v1'
const CART_ID = cartFx.id
const CHECKOUT = 'https://test.myshopify.com/cart/c/abc?key=xyz'

interface Recorded {
  url: string
  init: RequestInit
  body: { query: string; variables: { input: { lines: unknown[] }; lines: Record<string, unknown>[] } & Record<string, unknown> }
}

type Reply = { data?: unknown; errors?: unknown } | { status: number } | Error

function fakeFetch(replies: Reply[]) {
  const calls: Recorded[] = []
  const queue = [...replies]
  const fn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init, body: JSON.parse(init.body as string) })
    const r = queue.shift()
    if (!r) throw new Error('unexpected fetch call')
    if (r instanceof Error) throw r
    if ('status' in r) return new Response('nope', { status: r.status })
    return new Response(JSON.stringify(r), { status: 200, headers: { 'content-type': 'application/json' } })
  }) as unknown as typeof fetch
  return { fn, calls, remaining: () => queue.length }
}

function memStorage(initial?: string): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>()
  if (initial !== undefined) data.set(KEY, initial)
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  }
}

function make(replies: Reply[], storage: StorageLike | null = memStorage()) {
  const f = fakeFetch(replies)
  const provider = createShopifyProvider({ domain: 'test.myshopify.com', token: 'tok', fetch: f.fn, storage })
  return { provider, ...f, storage }
}

const op = (call: Recorded) => /(query|mutation)\s+(\w+)/.exec(call.body.query)![2]
const ok = (data: unknown): Reply => ({ data })
const cartResult = (name: string, cart: unknown = cartFx): Reply => ok({ [name]: { cart, userErrors: [] } })
const variantNodes: Reply = ok({ nodes: [{ ...variantFx, product: { id: productFx.id, handle: 'askar-91f', title: productFx.title, vendor: 'Askar', metafields: productFx.metafields } }] })

describe('request plumbing', () => {
  it('posts JSON to the versioned endpoint with the token header', async () => {
    const { provider, calls } = make([ok({ product: productFx })])
    await provider.getProduct('askar-91f')
    expect(calls[0].url).toBe(`https://test.myshopify.com/api/${SHOPIFY_API_VERSION}/graphql.json`)
    expect(SHOPIFY_API_VERSION).toBe('2026-10')
    expect(calls[0].init.method).toBe('POST')
    const h = calls[0].init.headers as Record<string, string>
    expect(h['X-Shopify-Storefront-Access-Token']).toBe('tok')
    expect(h['Content-Type']).toBe('application/json')
    expect(calls[0].body.variables).toEqual({ handle: 'askar-91f' })
  })

  it('normalises a domain given with scheme and trailing slash', async () => {
    const f = fakeFetch([ok({ product: null })])
    const p = createShopifyProvider({ domain: 'https://test.myshopify.com/', token: 'tok', fetch: f.fn, storage: null })
    await p.getProduct('x')
    expect(f.calls[0].url).toBe(`https://test.myshopify.com/api/${SHOPIFY_API_VERSION}/graphql.json`)
  })

  it('throws CONFIG without domain or token', () => {
    expect(() => createShopifyProvider({ domain: '', token: 'tok' })).toThrowError(expect.objectContaining({ code: 'CONFIG' }))
    expect(() => createShopifyProvider({ domain: 'a.myshopify.com', token: '' })).toThrowError(expect.objectContaining({ code: 'CONFIG' }))
  })

  it('rejects malformed domains and admin tokens with CONFIG', () => {
    for (const domain of ['bad domain', 'nodot', 'a.b/path', 'x.myshopify.com:8080', 'evil.com@x.com'])
      expect(() => createShopifyProvider({ domain, token: 'tok' }), domain).toThrowError(expect.objectContaining({ code: 'CONFIG' }))
    for (const token of ['shpat_abc', 'shpss_abc'])
      expect(() => createShopifyProvider({ domain: 'a.myshopify.com', token })).toThrowError(
        expect.objectContaining({ code: 'CONFIG', message: expect.stringContaining('never be used client-side') }),
      )
  })

  it('lowercases the domain', async () => {
    const f = fakeFetch([ok({ product: null })])
    await createShopifyProvider({ domain: 'HTTPS://Test.MyShopify.com/', token: 'tok', fetch: f.fn, storage: null }).getProduct('x')
    expect(f.calls[0].url).toContain('https://test.myshopify.com/api/')
  })

  it('maps top-level errors, non-2xx and fetch rejection to NETWORK', async () => {
    for (const reply of [{ errors: [{ message: 'Throttled' }] }, { status: 500 }, new Error('offline')] as Reply[]) {
      const { provider } = make([reply])
      await expect(provider.getProduct('x')).rejects.toMatchObject({ name: 'CommerceError', code: 'NETWORK' })
    }
  })

  it('PRODUCT_FRAGMENT and CART_FRAGMENT select optics metafields from the registry', () => {
    expect(PRODUCT_FRAGMENT).toContain('{namespace: "optics", key: "battery_capacity_wh"}')
    expect(PRODUCT_FRAGMENT).toContain('{namespace: "optics", key: "aperture_mm"}')
    expect(CART_FRAGMENT).toContain('{namespace: "optics", key: "inventory_status_mode"}')
    expect(CART_FRAGMENT).toContain('checkoutUrl')
  })
})

describe('catalog reads', () => {
  it('maps a product and parses optics metafields (nulls tolerated)', async () => {
    const { provider } = make([ok({ product: productFx })])
    const p = await provider.getProduct('askar-91f')
    expect(p?.handle).toBe('askar-91f')
    expect(p?.optics.aperture_mm).toBe(91)
    expect(p?.optics.thread_interface).toEqual(['M54', 'M48'])
    expect(p?.optics).toEqual(parseOpticsMetafields(productFx.metafields as never))
    expect(p?.variants.nodes[0].sku).toBe('ASK-91F')
  })

  it('returns null for product: null', async () => {
    const { provider } = make([ok({ product: null })])
    expect(await provider.getProduct('nope')).toBeNull()
  })

  it('getProducts picks the query shape: collection, query, neither', async () => {
    const { provider, calls } = make([
      ok({ collection: { products: { nodes: [productFx] } } }),
      ok({ collection: null }),
      ok({ products: { nodes: [productFx] } }),
      ok({ products: { nodes: [] } }),
    ])
    const a = await provider.getProducts({ collection: 'telescopes', first: 10 })
    expect(a).toHaveLength(1)
    expect(calls[0].body.query).toContain('collection(handle:')
    expect(calls[0].body.variables).toEqual({ handle: 'telescopes', first: 10 })
    expect(await provider.getProducts({ collection: 'missing' })).toEqual([])
    const c = await provider.getProducts({ query: 'askar' })
    expect(c[0].optics.aperture_mm).toBe(91)
    expect(calls[2].body.variables).toEqual({ query: 'askar', first: 250 })
    await provider.getProducts()
    expect(calls[3].body.variables).toEqual({ first: 250 })
    expect(calls[3].body.query).not.toContain('$query')
  })

  it('reads the catalogue once per build, for lists and single products, and waits out a busy Shopify', async () => {
    vi.useFakeTimers()
    const f = fakeFetch([{ status: 429 }, ok({ products: { nodes: [productFx] } })])
    const provider = createShopifyProvider({ domain: 'test.myshopify.com', token: 'tok', fetch: f.fn, storage: null, reuse: true })
    const both = Promise.all([provider.getProducts(), provider.getProduct('askar-91f'), provider.getProduct('nope')])
    await vi.runAllTimersAsync()
    const [list, one, none] = await both
    vi.useRealTimers()
    expect(list).toHaveLength(1)
    expect(one?.handle).toBe('askar-91f')
    expect(none).toBeNull()
    expect(f.calls).toHaveLength(2)
  })

  it('getProducts pages past the 250-product limit and stops at the count asked for', async () => {
    const page = (n: number, endCursor: string | null) => ok({ products: { nodes: Array.from({ length: n }, () => productFx), pageInfo: { hasNextPage: endCursor !== null, endCursor } } })
    const { provider, calls } = make([page(250, 'a'), page(50, 'b')])
    expect(await provider.getProducts({ first: 300 })).toHaveLength(300)
    expect(calls.map((c) => c.body.variables)).toEqual([{ first: 250 }, { first: 50, after: 'a' }])
    const short = make([page(250, 'a'), page(10, null)])
    expect(await short.provider.getProducts({ first: 5000 })).toHaveLength(260)
  })

  it('returns every product when no count is given, also from a collection', async () => {
    const nodes = (n: number) => Array.from({ length: n }, () => productFx)
    const all = make([ok({ products: { nodes: nodes(250), pageInfo: { hasNextPage: true, endCursor: 'a' } } }), ok({ products: { nodes: nodes(40), pageInfo: { hasNextPage: false, endCursor: 'b' } } })])
    expect(await all.provider.getProducts()).toHaveLength(290)
    const col = { id: 'gid://shopify/Collection/1', handle: 'mounts', title: 'Mounts', description: 'd', image: null }
    const one = make([ok({ collection: { ...col, products: { nodes: nodes(250), pageInfo: { hasNextPage: true, endCursor: 'c' } } } }), ok({ collection: { ...col, products: { nodes: nodes(5), pageInfo: { hasNextPage: false, endCursor: null } } } })])
    const c = await one.provider.getCollection('mounts')
    expect(c).toMatchObject(col)
    expect(c?.products?.nodes).toHaveLength(255)
    expect(one.calls.map((x) => x.body.variables)).toEqual([{ handle: 'mounts', first: 250 }, { handle: 'mounts', first: 250, after: 'c' }])
  })

  it('getProducts with collection and query filters the collection client-side', async () => {
    const other = { ...productFx, handle: 'other', title: 'Zed Widget', vendor: 'Zed', tags: [], variants: { nodes: [{ ...productFx.variants.nodes[0], sku: 'ZED-1' }] } }
    const { provider } = make([ok({ collection: { products: { nodes: [productFx, other] } } }), ok({ collection: { products: { nodes: [productFx, other] } } }), ok({ collection: { products: { nodes: [productFx, other] } } })])
    expect((await provider.getProducts({ collection: 'telescopes', query: 'ASKAR' })).map((p) => p.handle)).toEqual(['askar-91f'])
    expect((await provider.getProducts({ collection: 'telescopes', query: 'zed-1' })).map((p) => p.handle)).toEqual(['other'])
    expect(await provider.getProducts({ collection: 'telescopes', query: 'nomatch' })).toEqual([])
  })

  it('normalises money amounts to two decimals', async () => {
    const raw = JSON.parse(JSON.stringify(productFx))
    raw.priceRange.minVariantPrice.amount = '1299.0'
    raw.variants.nodes[0].price.amount = '1299.0'
    raw.variants.nodes[0].compareAtPrice.amount = '1399.5'
    const { provider } = make([ok({ product: raw })])
    const p = await provider.getProduct('askar-91f')
    expect(p?.priceRange.minVariantPrice.amount).toBe('1299.00')
    expect(p?.variants.nodes[0].price.amount).toBe('1299.00')
    expect(p?.variants.nodes[0].compareAtPrice?.amount).toBe('1399.50')
  })

  it('normalises cart money amounts', async () => {
    const raw = JSON.parse(JSON.stringify(cartFx))
    raw.cost.totalAmount.amount = '1299.0'
    raw.cost.subtotalAmount.amount = '1299.0'
    raw.lines.nodes[0].cost.totalAmount.amount = '1299.0'
    raw.lines.nodes[0].merchandise.price.amount = '1299.0'
    const { provider } = make([ok({ cart: raw })], memStorage(CART_ID))
    const c = await provider.getCart()
    expect(c?.cost.totalAmount.amount).toBe('1299.00')
    expect(c?.cost.subtotalAmount.amount).toBe('1299.00')
    expect(c?.lines.nodes[0].cost.totalAmount.amount).toBe('1299.00')
    expect(c?.lines.nodes[0].merchandise.price.amount).toBe('1299.00')
  })

  it('getProductBySku requires an exact variant sku match', async () => {
    const { provider, calls } = make([ok({ products: { nodes: [productFx] } }), ok({ products: { nodes: [productFx] } }), ok({ products: { nodes: [] } })])
    expect((await provider.getProductBySku('ASK-91F'))?.handle).toBe('askar-91f')
    expect(calls[0].body.variables).toEqual({ query: 'tag:"sku:ASK-91F"', first: 10 })
    expect(await provider.getProductBySku('ASK-91')).toBeNull()
    expect(await provider.getProductBySku('NOPE')).toBeNull()
  })

  it('getProductBySku skips prefix matches ranked ahead of the exact SKU', async () => {
    const prefix = { ...productFx, id: 'gid://shopify/Product/2', handle: 'askar-91f-pro', variants: { nodes: [{ ...productFx.variants.nodes[0], sku: 'ASK-91F' }] } }
    const exact = { ...productFx, handle: 'ask-91' , variants: { nodes: [{ ...productFx.variants.nodes[0], sku: 'ASK-91' }] } }
    const { provider } = make([ok({ products: { nodes: [prefix, exact] } })])
    expect((await provider.getProductBySku('ASK-91'))?.handle).toBe('ask-91')
  })

  it('maps collections and a collection with products', async () => {
    const col = { id: 'gid://shopify/Collection/1', handle: 'astrophotography', title: 'Astrophotography', description: 'd', image: null }
    const { provider } = make([ok({ collections: { nodes: [col] } }), ok({ collection: { ...col, products: { nodes: [productFx] } } }), ok({ collection: null })])
    expect(await provider.getCollections()).toEqual([col])
    const c = await provider.getCollection('astrophotography')
    expect(c?.products?.nodes[0].optics.aperture_mm).toBe(91)
    expect(await provider.getCollection('x')).toBeNull()
  })
})

describe('cart', () => {
  it('getCart: no id gives null without fetching', async () => {
    const { provider, calls } = make([])
    expect(await provider.getCart()).toBeNull()
    expect(calls).toHaveLength(0)
  })

  it('getCart maps lines and optics; clears an expired id', async () => {
    const s = memStorage(CART_ID)
    const { provider } = make([ok({ cart: cartFx }), ok({ cart: null })], s)
    const cart = await provider.getCart()
    expect(cart?.lines.nodes[0].merchandise.product.optics.aperture_mm).toBe(91)
    expect(cart?.checkoutUrl).toBe(CHECKOUT)
    expect(await provider.getCart()).toBeNull()
    expect(s.data.has(KEY)).toBe(false)
  })

  it('addToCart without stored id: cartCreate, stores id, then cartAttributesUpdate', async () => {
    const s = memStorage()
    const { provider, calls } = make([variantNodes, cartResult('cartCreate'), cartResult('cartAttributesUpdate')], s)
    const cart = await provider.addToCart([{ merchandiseId: variantFx.id, quantity: 1, attributes: [{ key: '_inventory_status', value: 'bogus' }, { key: 'gift', value: 'yes' }] }])
    expect(calls.map(op)).toEqual(['VariantNodes', 'CartCreate', 'CartAttributesUpdate'])
    expect(calls[0].body.variables).toEqual({ ids: [variantFx.id] })
    expect(calls[1].body.variables.input.lines).toEqual([
      { merchandiseId: variantFx.id, quantity: 1, attributes: [{ key: 'gift', value: 'yes' }, { key: '_inventory_status', value: 'in_stock' }] },
    ])
    expect(s.data.get(KEY)).toBe(CART_ID)
    const mapped = (await make([ok({ cart: cartFx })], memStorage(CART_ID)).provider.getCart())!
    expect(calls[2].body.variables).toEqual({ cartId: CART_ID, attributes: deriveCartAttributes(mapped.lines.nodes) })
    expect(cart.checkoutUrl).toBe(CHECKOUT)
  })

  it('starts a US cart, and reaches it through our own address when one is given', async () => {
    const f = fakeFetch([variantNodes, cartResult('cartCreate'), cartResult('cartAttributesUpdate')])
    await createShopifyProvider({ domain: 'test.myshopify.com', token: 'tok', fetch: f.fn, storage: memStorage(), cartOrigin: 'https://site.example' }).addToCart([{ merchandiseId: variantFx.id, quantity: 1 }])
    expect(f.calls[1].body.variables.input).toMatchObject({ buyerIdentity: { countryCode: 'US' } })
    expect(f.calls.map((c) => new URL(c.url).host)).toEqual(['test.myshopify.com', 'site.example', 'site.example'])
  })

  it('says so when Shopify quietly leaves a sold out product out of the cart', async () => {
    const { provider } = make([variantNodes, cartResult('cartCreate', cartEmptyFx), cartResult('cartAttributesUpdate', cartEmptyFx)])
    await expect(provider.addToCart([{ merchandiseId: variantFx.id, quantity: 1 }])).rejects.toMatchObject({ code: 'USER_ERROR', message: 'This has just sold out.' })
  })

  it('addToCart with stored id uses cartLinesAdd', async () => {
    const s = memStorage(CART_ID)
    const { provider, calls } = make([variantNodes, ok({ cart: cartFx }), cartResult('cartLinesAdd'), cartResult('cartAttributesUpdate')], s)
    await provider.addToCart([{ merchandiseId: variantFx.id, quantity: 2 }])
    expect(calls.map(op)).toEqual(['VariantNodes', 'GetCart', 'CartLinesAdd', 'CartAttributesUpdate'])
    expect(calls[2].body.variables.cartId).toBe(CART_ID)
    expect(calls[2].body.variables.lines[0]).toMatchObject({ quantity: 2, attributes: [{ key: '_inventory_status', value: 'in_stock' }] })
  })

  it('recreates an expired cart', async () => {
    const s = memStorage('gid://shopify/Cart/old')
    const { provider, calls } = make([variantNodes, ok({ cart: null }), cartResult('cartCreate'), cartResult('cartAttributesUpdate')], s)
    await provider.addToCart([{ merchandiseId: variantFx.id, quantity: 1 }])
    expect(calls.map(op)).toEqual(['VariantNodes', 'GetCart', 'CartCreate', 'CartAttributesUpdate'])
    expect(s.data.get(KEY)).toBe(CART_ID)
  })

  it('addToCart recreates the cart when cartLinesAdd reports it gone (cart: null)', async () => {
    const s = memStorage('gid://shopify/Cart/old')
    const { provider, calls } = make([variantNodes, ok({ cart: cartFx }), ok({ cartLinesAdd: { cart: null, userErrors: [] } }), cartResult('cartCreate'), cartResult('cartAttributesUpdate')], s)
    await provider.addToCart([{ merchandiseId: variantFx.id, quantity: 1 }])
    expect(calls.map(op)).toEqual(['VariantNodes', 'GetCart', 'CartLinesAdd', 'CartCreate', 'CartAttributesUpdate'])
    expect(calls[3].body.variables.input.lines).toEqual(calls[2].body.variables.lines)
    expect(s.data.get(KEY)).toBe(CART_ID)
  })

  it('addToCart treats a cart-not-found userError as stale and retries once', async () => {
    const s = memStorage(CART_ID)
    const gone: Reply = ok({ cartLinesAdd: { cart: null, userErrors: [{ message: 'The specified cart does not exist.', code: 'INVALID' }] } })
    const { provider, calls } = make([variantNodes, ok({ cart: cartFx }), gone, cartResult('cartCreate'), cartResult('cartAttributesUpdate')], s)
    await provider.addToCart([{ merchandiseId: variantFx.id, quantity: 1 }])
    expect(calls.map(op)).toContain('CartCreate')
  })

  it('updateCartLines / removeCartLines on a stale id throw NOT_FOUND and clear the id', async () => {
    const gone = (name: string): Reply => ok({ [name]: { cart: null, userErrors: [] } })
    const a = memStorage(CART_ID)
    await expect(make([gone('cartLinesUpdate')], a).provider.updateCartLines([{ id: 'l', quantity: 2 }])).rejects.toMatchObject({ code: 'NOT_FOUND' })
    expect(a.data.has(KEY)).toBe(false)
    const b = memStorage(CART_ID)
    await expect(make([gone('cartLinesRemove')], b).provider.removeCartLines(['l'])).rejects.toMatchObject({ code: 'NOT_FOUND' })
    expect(b.data.has(KEY)).toBe(false)
  })

  it('a bad line id (INVALID_MERCHANDISE_LINE) is a USER_ERROR and keeps the cart id', async () => {
    const s = memStorage(CART_ID)
    const bad: Reply = ok({ cartLinesUpdate: { cart: null, userErrors: [{ code: 'INVALID_MERCHANDISE_LINE', message: 'The specified cart line does not exist.' }] } })
    await expect(make([bad], s).provider.updateCartLines([{ id: 'l', quantity: 2 }])).rejects.toMatchObject({ code: 'USER_ERROR' })
    expect(s.data.get(KEY)).toBe(CART_ID)
  })

  it('removeCartLines with a "cart does not exist" userError throws NOT_FOUND and clears the id', async () => {
    const s = memStorage(CART_ID)
    const gone: Reply = ok({ cartLinesRemove: { cart: null, userErrors: [{ code: 'INVALID', message: 'The specified cart does not exist.' }] } })
    await expect(make([gone], s).provider.removeCartLines(['l'])).rejects.toMatchObject({ code: 'NOT_FOUND' })
    expect(s.data.has(KEY)).toBe(false)
  })

  it('validates quantity and unknown merchandise before mutating', async () => {
    const a = make([])
    for (const q of [0, -1, 1.5]) {
      await expect(a.provider.addToCart([{ merchandiseId: 'x', quantity: q }])).rejects.toMatchObject({ code: 'USER_ERROR' })
    }
    expect(a.calls).toHaveLength(0)
    const b = make([ok({ nodes: [null] })])
    await expect(b.provider.addToCart([{ merchandiseId: 'gid://shopify/ProductVariant/0', quantity: 1 }])).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })

  it('userErrors throw USER_ERROR with the first message', async () => {
    const { provider } = make([variantNodes, ok({ cartCreate: { cart: null, userErrors: [{ field: ['lines'], message: 'Invalid merchandise', code: 'INVALID' }, { message: 'second' }] } })])
    const err = await provider.addToCart([{ merchandiseId: variantFx.id, quantity: 1 }]).catch((e) => e)
    expect(err).toBeInstanceOf(CommerceError)
    expect(err.code).toBe('USER_ERROR')
    expect(err.message).toBe('Invalid merchandise')
  })

  it('updateCartLines sends <=0 to remove and the rest to update, then recomputes attributes', async () => {
    const s = memStorage(CART_ID)
    const { provider, calls } = make([cartResult('cartLinesRemove', cartEmptyFx), cartResult('cartLinesUpdate'), cartResult('cartAttributesUpdate')], s)
    await provider.updateCartLines([{ id: 'line-a', quantity: 0 }, { id: 'line-b', quantity: 3 }])
    expect(calls.map(op)).toEqual(['CartLinesRemove', 'CartLinesUpdate', 'CartAttributesUpdate'])
    expect(calls[0].body.variables).toEqual({ cartId: CART_ID, lineIds: ['line-a'] })
    expect(calls[1].body.variables).toEqual({ cartId: CART_ID, lines: [{ id: 'line-b', quantity: 3 }] })
  })

  it('updateCartLines rejects non-integer quantity and a missing cart', async () => {
    await expect(make([], memStorage(CART_ID)).provider.updateCartLines([{ id: 'a', quantity: 1.2 }])).rejects.toMatchObject({ code: 'USER_ERROR' })
    await expect(make([]).provider.updateCartLines([{ id: 'a', quantity: 1 }])).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })

  it('removeCartLines removes then recomputes attributes', async () => {
    const { provider, calls } = make([cartResult('cartLinesRemove'), cartResult('cartAttributesUpdate')], memStorage(CART_ID))
    await provider.removeCartLines(['line-a'])
    expect(calls.map(op)).toEqual(['CartLinesRemove', 'CartAttributesUpdate'])
  })

  it('getCheckoutUrl returns checkoutUrl verbatim, null without cart or lines', async () => {
    expect(await make([ok({ cart: cartFx })], memStorage(CART_ID)).provider.getCheckoutUrl()).toBe(CHECKOUT)
    expect(await make([], memStorage()).provider.getCheckoutUrl()).toBeNull()
    expect(await make([ok({ cart: cartEmptyFx })], memStorage(CART_ID)).provider.getCheckoutUrl()).toBeNull()
  })

  it('null storage: getCart/getCheckoutUrl null without fetching, mutations throw CONFIG', async () => {
    const { provider, calls } = make([], null)
    expect(await provider.getCart()).toBeNull()
    expect(await provider.getCheckoutUrl()).toBeNull()
    for (const call of [
      () => provider.addToCart([{ merchandiseId: variantFx.id, quantity: 1 }]),
      () => provider.updateCartLines([{ id: 'x', quantity: 1 }]),
      () => provider.removeCartLines(['x']),
    ]) {
      await expect(call()).rejects.toMatchObject({ code: 'CONFIG' })
    }
    expect(calls).toHaveLength(0)
  })

  it('SSR default (no window) behaves as null storage', async () => {
    expect(typeof window).toBe('undefined')
    const f = fakeFetch([])
    const provider = createShopifyProvider({ domain: 'test.myshopify.com', token: 'tok', fetch: f.fn })
    expect(await provider.getCart()).toBeNull()
    await expect(provider.addToCart([{ merchandiseId: variantFx.id, quantity: 1 }])).rejects.toMatchObject({ code: 'CONFIG' })
    expect(f.calls).toHaveLength(0)
  })

  it('survives storage that throws', async () => {
    const bad: StorageLike = { getItem: () => { throw new Error('x') }, setItem: () => { throw new Error('x') }, removeItem: () => { throw new Error('x') } }
    const { provider } = make([variantNodes, cartResult('cartCreate'), cartResult('cartAttributesUpdate')], bad)
    expect((await provider.addToCart([{ merchandiseId: variantFx.id, quantity: 1 }])).id).toBe(CART_ID)
  })
})
