import {
  CART_ATTRIBUTES_UPDATE_MUTATION, CART_CREATE_MUTATION, CART_LINES_ADD_MUTATION, CART_LINES_REMOVE_MUTATION,
  CART_LINES_UPDATE_MUTATION, COLLECTION_QUERY, COLLECTIONS_QUERY, GET_CART_QUERY, PRODUCT_QUERY, PRODUCTS_QUERY,
  PRODUCTS_SEARCH_QUERY, VARIANT_NODES_QUERY,
} from './shopify-queries'
import { deriveCartAttributes, getInventoryStatus, parseOpticsMetafields } from '../optics'
import { fromCents, toCents } from '../money'
import { CommerceError, type CommerceProvider, type StorageLike } from '../provider'
import { matchesQuery } from '../search'
import type {
  Attribute, Cart, CartLine, CartLineInput, Collection, Metafield, Money, Product, ProductVariant,
} from '../types'

/** Latest stable Storefront API version at implementation time (2027-01 is still a release candidate). */
export const SHOPIFY_API_VERSION = '2026-10'

const STORAGE_KEY = 'maxonoptics.shopifyCartId.v1'
const INVENTORY_KEY = '_inventory_status'
/** The most Shopify returns for one request */
const MAX_PAGE = 250

interface ProductPage {
  nodes: RawProduct[]
  pageInfo?: { hasNextPage: boolean; endCursor: string | null }
}
const DOMAIN_RE = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/

export interface ShopifyConfig {
  domain: string
  token: string
  apiVersion?: string
  fetch?: typeof fetch
  storage?: StorageLike | null
  /** While the site is being built: read the catalogue once and reuse it for every page, and wait out a busy Shopify. */
  reuse?: boolean
  /** Send cart calls to this address, which passes them on to the shop, so Shopify can tie a cart to a visit. */
  cartOrigin?: string
}

type RawProduct = Omit<Product, 'optics'>
type RawLine = Omit<CartLine, 'merchandise'> & {
  merchandise: ProductVariant & {
    product: { id: string; handle: string; title: string; vendor: string; metafields?: (Metafield | null)[] }
  }
}
type RawCart = Omit<Cart, 'lines'> & { lines: { nodes: RawLine[] } }
interface UserError {
  field?: string[] | null
  message: string
  code?: string
}

/** Normalise to the same two-decimal format the local provider emits ("1299.0" -> "1299.00"). */
const norm = (m: Money): Money => ({ ...m, amount: fromCents(toCents(m)).amount })
const normOrNull = (m: Money | null | undefined): Money | null => (m ? norm(m) : null)

function mapVariant<V extends { price: Money; compareAtPrice: Money | null }>(v: V): V {
  return { ...v, price: norm(v.price), compareAtPrice: normOrNull(v.compareAtPrice) }
}

function mapProduct(raw: RawProduct): Product {
  const metafields = raw.metafields ?? []
  return {
    ...raw,
    priceRange: { minVariantPrice: norm(raw.priceRange.minVariantPrice), maxVariantPrice: norm(raw.priceRange.maxVariantPrice) },
    compareAtPriceRange: {
      minVariantPrice: norm(raw.compareAtPriceRange.minVariantPrice),
      maxVariantPrice: norm(raw.compareAtPriceRange.maxVariantPrice),
    },
    variants: { nodes: raw.variants.nodes.map(mapVariant) },
    metafields,
    optics: parseOpticsMetafields(metafields),
  }
}

function mapVariantWithProduct(raw: RawLine['merchandise']): Cart['lines']['nodes'][number]['merchandise'] {
  const { metafields, ...product } = raw.product
  return { ...mapVariant(raw), product: { ...product, optics: parseOpticsMetafields(metafields ?? []) } }
}

function mapCart(raw: RawCart): Cart {
  return {
    ...raw,
    lines: {
      nodes: raw.lines.nodes.map((l) => ({
        ...l,
        cost: { totalAmount: norm(l.cost.totalAmount) },
        merchandise: mapVariantWithProduct(l.merchandise),
      })),
    },
    cost: { subtotalAmount: norm(raw.cost.subtotalAmount), totalAmount: norm(raw.cost.totalAmount) },
  }
}

function defaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null // server: never share cart state across requests
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

class StaleCartError extends CommerceError {
  constructor() {
    super('Cart no longer exists', 'NOT_FOUND')
  }
}

export function createShopifyProvider(cfg: ShopifyConfig): CommerceProvider {
  const domain = (cfg.domain ?? '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '')
  const token = (cfg.token ?? '').trim()
  if (!domain) throw new CommerceError('Missing Shopify store domain', 'CONFIG')
  if (!token) throw new CommerceError('Missing Shopify Storefront access token', 'CONFIG')
  if (!DOMAIN_RE.test(domain.toLowerCase())) throw new CommerceError(`Invalid Shopify store domain "${domain}"`, 'CONFIG')
  if (/^(shpat_|shpss_)/.test(token)) {
    throw new CommerceError('Admin API token must never be used client-side', 'CONFIG')
  }

  const path = `/api/${cfg.apiVersion ?? SHOPIFY_API_VERSION}/graphql.json`
  const endpoint = `https://${domain.toLowerCase()}${path}`
  const cartEndpoint = cfg.cartOrigin ? cfg.cartOrigin + path : endpoint
  const doFetch = cfg.fetch ?? ((...a: Parameters<typeof fetch>) => globalThis.fetch(...a))
  const storage = cfg.storage === undefined ? defaultStorage() : cfg.storage

  let memoryId: string | null = null
  let storageBroken = storage === null

  function readCartId(): string | null {
    if (!storageBroken && storage) {
      try {
        memoryId = storage.getItem(STORAGE_KEY)
      } catch {
        storageBroken = true
      }
    }
    return memoryId
  }

  function writeCartId(id: string | null): void {
    memoryId = id
    if (storageBroken || !storage) return
    try {
      if (id === null) storage.removeItem(STORAGE_KEY)
      else storage.setItem(STORAGE_KEY, id)
    } catch {
      storageBroken = true
    }
  }

  async function request<T>(query: string, variables: Record<string, unknown> = {}, to = endpoint): Promise<T> {
    for (let wait = 1000; ; wait *= 2) {
      try {
        return await send<T>(query, variables, to)
      } catch (e) {
        if (!cfg.reuse || wait > 16_000 || !(e instanceof CommerceError) || !/HTTP (429|430|5\d\d)|throttled|request failed: /i.test(e.message)) throw e
        await new Promise((r) => setTimeout(r, wait))
      }
    }
  }

  async function send<T>(query: string, variables: Record<string, unknown>, to: string): Promise<T> {
    let res: Response
    try {
      res = await doFetch(to, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Shopify-Storefront-Access-Token': token },
        body: JSON.stringify({ query, variables }),
      })
    } catch (e) {
      throw new CommerceError(`Shopify request failed: ${e instanceof Error ? e.message : String(e)}`, 'NETWORK')
    }
    if (!res.ok) throw new CommerceError(`Shopify request failed with HTTP ${res.status}`, 'NETWORK')
    let body: { data?: T; errors?: { message?: string }[] | string }
    try {
      body = await res.json()
    } catch {
      throw new CommerceError('Shopify returned an unreadable response', 'NETWORK')
    }
    if (body.errors && (!Array.isArray(body.errors) || body.errors.length > 0)) {
      const first = Array.isArray(body.errors) ? body.errors[0]?.message : body.errors
      throw new CommerceError(`Shopify GraphQL error: ${first ?? 'unknown'}`, 'NETWORK')
    }
    if (!body.data) throw new CommerceError('Shopify returned no data', 'NETWORK')
    return body.data
  }

  async function mutateCart(query: string, key: string, variables: Record<string, unknown>): Promise<Cart> {
    const data = await request<Record<string, { cart: RawCart | null; userErrors?: UserError[] } | null>>(query, variables, cartEndpoint)
    const payload = data[key]
    const scoped = key !== 'cartCreate'
    if (payload?.userErrors && payload.userErrors.length > 0) {
      const e = payload.userErrors[0]
      if (scoped && e.code !== 'INVALID_MERCHANDISE_LINE' && !/cart line/i.test(e.message) && (e.code === 'CART_NOT_FOUND' || /\bcart does not exist\b/i.test(e.message))) {
        throw new StaleCartError()
      }
      throw new CommerceError(e.message, 'USER_ERROR')
    }
    if (!payload?.cart) {
      if (scoped) throw new StaleCartError()
      throw new CommerceError(`Shopify ${key} returned no cart`, 'NETWORK')
    }
    return mapCart(payload.cart)
  }

  async function fetchCart(id: string): Promise<Cart | null> {
    const data = await request<{ cart: RawCart | null }>(GET_CART_QUERY, { id }, cartEndpoint)
    return data.cart ? mapCart(data.cart) : null
  }

  async function currentCart(): Promise<Cart | null> {
    const id = readCartId()
    if (!id) return null
    const cart = await fetchCart(id)
    if (!cart) writeCartId(null)
    return cart
  }

  const syncAttributes = (cart: Cart) =>
    mutateCart(CART_ATTRIBUTES_UPDATE_MUTATION, 'cartAttributesUpdate', {
      cartId: cart.id,
      attributes: deriveCartAttributes(cart.lines.nodes),
    })

  async function orClearStale<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn()
    } catch (e) {
      if (e instanceof StaleCartError) writeCartId(null)
      throw e
    }
  }

  function requireStorage(): void {
    if (!storage) throw new CommerceError('Cart is client-only: no browser storage is available here', 'CONFIG')
  }

  function requireCartId(): string {
    const id = readCartId()
    if (!id) throw new CommerceError('No active cart', 'NOT_FOUND')
    return id
  }

  async function withInventoryAttributes(inputs: CartLineInput[]) {
    const ids = [...new Set(inputs.map((i) => i.merchandiseId))]
    const data = await request<{ nodes: (RawLine['merchandise'] | null)[] }>(VARIANT_NODES_QUERY, { ids })
    const byId = new Map<string, RawLine['merchandise']>()
    for (const n of data.nodes) if (n) byId.set(n.id, n)
    return inputs.map((i) => {
      const node = byId.get(i.merchandiseId)
      if (!node) throw new CommerceError(`Unknown merchandise: ${i.merchandiseId}`, 'NOT_FOUND')
      const product = mapVariantWithProduct(node).product
      const status = getInventoryStatus(product, node)
      const caller: Attribute[] = (i.attributes ?? []).filter((a) => a.key !== INVENTORY_KEY)
      return {
        merchandiseId: i.merchandiseId,
        quantity: i.quantity,
        attributes: [...caller, { key: INVENTORY_KEY, value: status.mode }],
      }
    })
  }

  /** Reads page after page until `first` products, or all of them when no limit is given, like the local provider. */
  async function readPages(load: (page: { first: number; after?: string }) => Promise<ProductPage | null>, first = Infinity): Promise<Product[]> {
    const nodes: RawProduct[] = []
    let after: string | null | undefined
    do {
      const page = await load({ first: Math.min(MAX_PAGE, first - nodes.length), ...(after ? { after } : {}) })
      if (!page) break
      nodes.push(...page.nodes)
      after = page.nodes.length > 0 && page.pageInfo?.hasNextPage ? page.pageInfo.endCursor : null
    } while (after && nodes.length < first)
    return nodes.map(mapProduct)
  }

  async function getCollection(handle: string, first?: number): Promise<Collection | null> {
    let head: Omit<Collection, 'products'> | null = null
    const nodes = await readPages(async (page) => {
      const { collection } = await request<{ collection: (Omit<Collection, 'products'> & { products: ProductPage }) | null }>(COLLECTION_QUERY, { handle, ...page })
      if (!collection) return null
      const { products, ...rest } = collection
      head ??= rest
      return products
    }, first)
    return head && { ...(head as Omit<Collection, 'products'>), products: { nodes } }
  }

  const allProducts = () =>
    readPages(async (page) => (await request<{ products: ProductPage }>(PRODUCTS_QUERY, page)).products)
  let kept: Promise<Product[]> | undefined
  /** The whole catalogue, read once per build. A failed read is not kept. */
  const keptProducts = () => (kept ??= allProducts().catch((e) => { kept = undefined; throw e }))

  return {
    async getCollections() {
      const data = await request<{ collections: { nodes: Collection[] } }>(COLLECTIONS_QUERY)
      return data.collections.nodes
    },
    getCollection: (handle, o) => getCollection(handle, o?.first),
    async getProducts(o = {}) {
      if (o.collection) {
        const c = await getCollection(o.collection, o.first)
        const nodes = c?.products?.nodes ?? []
        const query = o.query
        return query ? nodes.filter((p) => matchesQuery(p, query)) : nodes
      }
      if (cfg.reuse && !o.query) return (await keptProducts()).slice(0, o.first)
      return readPages(async (page) => {
        const variables = { ...(o.query ? { query: o.query } : {}), ...page }
        return (await request<{ products: ProductPage }>(o.query ? PRODUCTS_SEARCH_QUERY : PRODUCTS_QUERY, variables)).products
      }, o.first)
    },
    async getProduct(handle) {
      if (cfg.reuse) return (await keptProducts()).find((p) => p.handle === handle) ?? null
      const data = await request<{ product: RawProduct | null }>(PRODUCT_QUERY, { handle })
      return data.product ? mapProduct(data.product) : null
    },
    async getProductBySku(sku) {
      // Storefront has no sku: filter; seed/CSV tags carry sku:<SKU> (see catalog-tags.ts).
      const term = `sku:${sku}`.replace(/(["\\])/g, '\\$1')
      const data = await request<{ products: { nodes: RawProduct[] } }>(PRODUCTS_SEARCH_QUERY, { query: `tag:"${term}"`, first: 10 })
      const hit = data.products.nodes.find((p) => p.variants.nodes.some((v) => v.sku === sku))
      return hit ? mapProduct(hit) : null
    },
    async getCart() {
      if (!storage) return null
      return currentCart()
    },
    async addToCart(inputs) {
      requireStorage()
      for (const i of inputs) {
        if (!Number.isInteger(i.quantity) || i.quantity < 1) {
          throw new CommerceError(`Invalid quantity: ${i.quantity}`, 'USER_ERROR')
        }
      }
      const lines = await withInventoryAttributes(inputs)
      // Shopify leaves a sold out product out of the cart without calling it an error.
      const checked = (cart: Cart) => {
        const held = new Set(cart.lines.nodes.filter((l) => l.quantity > 0).map((l) => l.merchandise.id))
        if (lines.some((l) => !held.has(l.merchandiseId))) throw new CommerceError(lines.length > 1 ? 'Something you added has just sold out. The rest is in your cart.' : 'This has just sold out.', 'USER_ERROR')
        return cart
      }
      const existing = await currentCart()
      const create = () =>
        orClearStale(async () => {
          const cart = await mutateCart(CART_CREATE_MUTATION, 'cartCreate', { input: { lines, buyerIdentity: { countryCode: 'US' } } })
          writeCartId(cart.id)
          return syncAttributes(cart)
        })
      if (!existing) return checked(await create())
      try {
        return checked(await syncAttributes(await mutateCart(CART_LINES_ADD_MUTATION, 'cartLinesAdd', { cartId: existing.id, lines })))
      } catch (e) {
        if (!(e instanceof StaleCartError)) throw e
        writeCartId(null)
        return checked(await create())
      }
    },
    async updateCartLines(updates) {
      requireStorage()
      for (const u of updates) {
        if (!Number.isInteger(u.quantity)) throw new CommerceError(`Invalid quantity: ${u.quantity}`, 'USER_ERROR')
      }
      const cartId = requireCartId()
      const removes = updates.filter((u) => u.quantity <= 0).map((u) => u.id)
      const changes = updates.filter((u) => u.quantity > 0).map((u) => ({ id: u.id, quantity: u.quantity }))
      return orClearStale(async () => {
        let cart: Cart | null = null
        if (removes.length > 0) cart = await mutateCart(CART_LINES_REMOVE_MUTATION, 'cartLinesRemove', { cartId, lineIds: removes })
        if (changes.length > 0) cart = await mutateCart(CART_LINES_UPDATE_MUTATION, 'cartLinesUpdate', { cartId, lines: changes })
        if (!cart) cart = await currentCart()
        if (!cart) throw new CommerceError('No active cart', 'NOT_FOUND')
        return syncAttributes(cart)
      })
    },
    async removeCartLines(lineIds) {
      requireStorage()
      const cartId = requireCartId()
      return orClearStale(async () =>
        syncAttributes(await mutateCart(CART_LINES_REMOVE_MUTATION, 'cartLinesRemove', { cartId, lineIds })),
      )
    },
    async getCheckoutUrl() {
      if (!storage) return null
      const cart = await currentCart()
      return cart && cart.lines.nodes.length > 0 ? cart.checkoutUrl : null
    },
  }
}
