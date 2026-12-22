import { deriveProductTags } from '../catalog-tags'
import { loadCatalog, type SeedCollection, type SeedProduct } from '../catalog-schema'
import { deriveCartAttributes, getInventoryStatus, OPTICS_METAFIELDS, serializeOpticsValue } from '../optics'
import { fromCents, multiplyMoney, sumMoney, toCents } from '../money'
import { CommerceError, type CommerceProvider, type StorageLike } from '../provider'
import { matchesQuery } from '../search'
import type {
  Attribute, Cart, CartLine, Collection, Metafield, Money, Product, ProductVariant,
} from '../types'

const STORAGE_KEY = 'maxonoptics.cart.v1'
const GID = 'gid://maxonoptics'
const INVENTORY_KEY = '_inventory_status'

interface StoredLine {
  merchandiseId: string
  quantity: number
  attributes: Attribute[]
}

const money = (amount: string): Money => ({ amount, currencyCode: 'USD' })

function priceRange(prices: Money[]) {
  const cents = prices.map((p) => toCents(p))
  return { minVariantPrice: fromCents(Math.min(...cents)), maxVariantPrice: fromCents(Math.max(...cents)) }
}

export function seedToProduct(p: SeedProduct, c: SeedCollection[]): Product {
  const collection = c.find((x) => x.handle === p.pillar)
  const metafields: Metafield[] = []
  for (const def of OPTICS_METAFIELDS) {
    const val = (p.optics as Record<string, unknown>)[def.key]
    if (val === undefined) continue
    metafields.push({
      namespace: 'optics',
      key: def.key,
      type: def.type,
      value: Array.isArray(val) ? JSON.stringify(val) : serializeOpticsValue(def.key, val),
    })
  }
  const images = p.images.map((i) => ({ url: i.url, altText: i.altText || null }))
  const product: Product = {
    id: `${GID}/Product/${p.handle}`,
    handle: p.handle,
    title: p.title,
    vendor: p.vendor,
    productType: p.productType,
    descriptionHtml: p.descriptionHtml,
    tags: deriveProductTags(p),
    options: p.options ? [{ name: p.options.name, values: p.options.values }] : [{ name: 'Title', values: ['Default Title'] }],
    priceRange: priceRange(p.variants.map((x) => money(x.price))),
    compareAtPriceRange: priceRange(p.variants.map((x) => money(x.compareAtPrice ?? x.price))),
    featuredImage: images[0] ?? null,
    images: { nodes: images },
    variants: { nodes: [] },
    collections: { nodes: collection ? [{ handle: collection.handle, title: collection.title }] : [] },
    metafields,
    optics: p.optics,
  }
  product.variants.nodes = p.variants.map((sv) => {
    const variant: ProductVariant = {
      id: `${GID}/ProductVariant/${sv.sku}`,
      title: sv.title,
      sku: sv.sku,
      barcode: sv.barcode ?? null,
      availableForSale: false,
      currentlyNotInStock: false,
      quantityAvailable: sv.inventoryQuantity,
      weight: sv.weightGrams ?? null,
      weightUnit: 'GRAMS',
      selectedOptions: p.options
        ? [{ name: p.options.name, value: sv.optionValue ?? sv.title }]
        : [{ name: 'Title', value: 'Default Title' }],
      price: money(sv.price),
      compareAtPrice: sv.compareAtPrice ? money(sv.compareAtPrice) : null,
      image: null,
    }
    const purchasable = getInventoryStatus(product, variant).purchasable
    variant.availableForSale = purchasable
    variant.currentlyNotInStock = sv.inventoryQuantity === 0 && purchasable
    return variant
  })
  return product
}

function defaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null // server: never share cart state across requests
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

function isAttribute(a: unknown): a is Attribute {
  return typeof a === 'object' && a !== null && typeof (a as Attribute).key === 'string' && typeof (a as Attribute).value === 'string'
}

function parseStored(raw: string | null): StoredLine[] {
  if (raw === null) return []
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return []
  }
  if (typeof data !== 'object' || data === null || (data as { v?: unknown }).v !== 1) return []
  const lines = (data as { lines?: unknown }).lines
  if (!Array.isArray(lines)) return []
  const out: StoredLine[] = []
  for (const l of lines) {
    if (typeof l !== 'object' || l === null) continue
    const { merchandiseId, quantity, attributes } = l as Record<string, unknown>
    if (typeof merchandiseId !== 'string' || typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1) continue
    out.push({ merchandiseId, quantity, attributes: Array.isArray(attributes) ? attributes.filter(isAttribute) : [] })
  }
  return out
}

export function createLocalProvider(
  opts: { storage?: StorageLike | null; catalog?: ReturnType<typeof loadCatalog> } = {},
): CommerceProvider {
  const storage = opts.storage === undefined ? defaultStorage() : opts.storage
  const { collections: seedCollections, products: seedProducts } = opts.catalog ?? loadCatalog()
  const products = seedProducts.map((p) => seedToProduct(p, seedCollections))
  const collections: Collection[] = seedCollections.map((c) => ({
    id: `${GID}/Collection/${c.handle}`,
    handle: c.handle,
    title: c.title,
    description: c.description,
    image: null,
  }))
  const variants = new Map<string, { product: Product; variant: ProductVariant }>()
  for (const product of products) for (const variant of product.variants.nodes) variants.set(variant.id, { product, variant })

  let memory: StoredLine[] = []
  let storageBroken = storage === null

  function read(): StoredLine[] {
    if (!storageBroken && storage) {
      try {
        memory = parseStored(storage.getItem(STORAGE_KEY))
      } catch {
        storageBroken = true
      }
    }
    return memory
  }

  function write(lines: StoredLine[]): void {
    memory = lines
    if (storageBroken || !storage) return
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, lines }))
    } catch {
      storageBroken = true
    }
  }

  function buildCart(stored: StoredLine[]): Cart {
    const lines: CartLine[] = []
    for (const s of stored) {
      const hit = variants.get(s.merchandiseId)
      if (!hit) continue // SKU no longer in catalog: drop
      const { product, variant } = hit
      lines.push({
        id: `${GID}/CartLine/${variant.sku}`,
        quantity: s.quantity,
        attributes: s.attributes,
        merchandise: {
          ...variant,
          product: { id: product.id, handle: product.handle, title: product.title, vendor: product.vendor, optics: product.optics },
        },
        cost: { totalAmount: multiplyMoney(variant.price, s.quantity) },
      })
    }
    const subtotal = sumMoney(lines.map((l) => l.cost.totalAmount))
    return {
      id: `${GID}/Cart/local`,
      checkoutUrl: '/checkout',
      totalQuantity: lines.reduce((t, l) => t + l.quantity, 0),
      attributes: deriveCartAttributes(lines),
      lines: { nodes: lines },
      cost: { subtotalAmount: subtotal, totalAmount: subtotal },
    }
  }

  function requireStorage(): void {
    if (!storage) throw new CommerceError('Cart is client-only: no browser storage is available here', 'CONFIG')
  }

  const lineSku = (lineId: string) => lineId.slice(`${GID}/CartLine/`.length)
  const stripCatalogMiss = (lines: StoredLine[]) => lines.filter((l) => variants.has(l.merchandiseId))

  return {
    async getCollections() {
      return collections
    },
    async getCollection(handle, o) {
      const c = collections.find((x) => x.handle === handle)
      if (!c) return null
      const list = products.filter((p) => p.collections.nodes.some((n) => n.handle === handle))
      return { ...c, products: { nodes: o?.first !== undefined ? list.slice(0, o.first) : list } }
    },
    async getProducts(o = {}) {
      let list = products
      if (o.collection) list = list.filter((p) => p.collections.nodes.some((n) => n.handle === o.collection))
      if (o.query) {
        const query = o.query
        list = list.filter((p) => matchesQuery(p, query))
      }
      return o.first !== undefined ? list.slice(0, o.first) : list
    },
    async getProduct(handle) {
      return products.find((p) => p.handle === handle) ?? null
    },
    async getProductBySku(sku) {
      return products.find((p) => p.variants.nodes.some((x) => x.sku === sku)) ?? null
    },
    async getCart() {
      if (!storage) return buildCart([])
      return buildCart(read())
    },
    async addToCart(inputs) {
      requireStorage()
      for (const i of inputs) {
        if (!Number.isInteger(i.quantity) || i.quantity < 1) {
          throw new CommerceError(`Invalid quantity: ${i.quantity}`, 'USER_ERROR')
        }
        if (!variants.has(i.merchandiseId)) throw new CommerceError(`Unknown merchandise: ${i.merchandiseId}`, 'NOT_FOUND')
      }
      const lines = stripCatalogMiss(read()).map((l) => ({ ...l }))
      for (const i of inputs) {
        const existing = lines.find((l) => l.merchandiseId === i.merchandiseId)
        if (existing) {
          existing.quantity += i.quantity
          continue
        }
        const { product, variant } = variants.get(i.merchandiseId)!
        const caller = (i.attributes ?? []).filter((a) => a.key !== INVENTORY_KEY)
        lines.push({
          merchandiseId: i.merchandiseId,
          quantity: i.quantity,
          attributes: [...caller, { key: INVENTORY_KEY, value: getInventoryStatus(product, variant).mode }],
        })
      }
      write(lines)
      return buildCart(lines)
    },
    async updateCartLines(updates) {
      requireStorage()
      for (const u of updates) {
        if (!Number.isInteger(u.quantity)) throw new CommerceError(`Invalid quantity: ${u.quantity}`, 'USER_ERROR')
      }
      let lines = stripCatalogMiss(read()).map((l) => ({ ...l }))
      for (const u of updates) {
        const sku = lineSku(u.id)
        const idx = lines.findIndex((l) => variants.get(l.merchandiseId)?.variant.sku === sku)
        if (idx === -1) continue
        if (u.quantity <= 0) lines = lines.filter((_, n) => n !== idx)
        else lines[idx].quantity = u.quantity
      }
      write(lines)
      return buildCart(lines)
    },
    async removeCartLines(ids) {
      requireStorage()
      const skus = new Set(ids.map(lineSku))
      const lines = stripCatalogMiss(read()).filter((l) => !skus.has(variants.get(l.merchandiseId)!.variant.sku ?? ''))
      write(lines)
      return buildCart(lines)
    },
    async getCheckoutUrl() {
      if (!storage) return null
      return buildCart(read()).lines.nodes.length > 0 ? '/checkout' : null
    },
  }
}
