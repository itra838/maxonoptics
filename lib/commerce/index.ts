// Public entry: the ONLY commerce module UI code may import (enforced by ESLint).
//
// Catalog reads (getCollections/getProducts/getProduct/...) work everywhere, server and browser.
// Cart methods are BROWSER-ONLY: the cart lives in localStorage (local) or a stored Shopify cart id.
// On the server there is no storage, so getCart() is empty/null, getCheckoutUrl() is null and cart
// mutations throw CommerceError('Cart is client-only', 'CONFIG'). Call them from client components.
import { CommerceError, type CommerceProvider } from './provider'

export type * from './types'
export type { CommerceProvider, StorageLike, CommerceErrorCode } from './provider'
export { CommerceError } from './provider'
export type { InventoryStatus, ComplianceFlags, ShippingSummary } from './optics'
export {
  getInventoryStatus,
  getComplianceFlags,
  refractorsOnlyBanner,
  FINAL_SALE_LABEL,
  getShippingSummary,
} from './optics'
export { formatMoney } from './money'

// Providers are loaded lazily so a Shopify build never bundles the seed catalog or zod,
// and a local build never bundles the Shopify client. No static value import of ./providers/* here.
function lazy(load: () => Promise<CommerceProvider>): CommerceProvider {
  let p: Promise<CommerceProvider> | undefined
  const get = () => {
    // A failed load (e.g. a transient chunk error) must not poison the cache: reset so the next call retries.
    p ??= load().catch((e) => {
      p = undefined
      throw e
    })
    return p
  }
  return {
    getCollections: async () => (await get()).getCollections(),
    getCollection: async (h, o) => (await get()).getCollection(h, o),
    getProducts: async (o) => (await get()).getProducts(o),
    getProduct: async (h) => (await get()).getProduct(h),
    getProductBySku: async (s) => (await get()).getProductBySku(s),
    getCart: async () => (await get()).getCart(),
    addToCart: async (l) => (await get()).addToCart(l),
    updateCartLines: async (l) => (await get()).updateCartLines(l),
    removeCartLines: async (l) => (await get()).removeCartLines(l),
    getCheckoutUrl: async () => (await get()).getCheckoutUrl(),
  }
}

/** Placeholder products show under `next dev` only, unless NEXT_PUBLIC_PLACEHOLDER_PRODUCTS says "on" or "off". */
function showPlaceholders(env: Record<string, string | undefined>): boolean {
  const flag = (env.NEXT_PUBLIC_PLACEHOLDER_PRODUCTS ?? '').trim().toLowerCase()
  return flag ? flag === 'on' : env.NODE_ENV === 'development'
}

export function createCommerce(env: Record<string, string | undefined>): CommerceProvider {
  const kind = (env.NEXT_PUBLIC_COMMERCE_PROVIDER ?? '').trim().toLowerCase() || 'local'
  if (kind === 'local') {
    if (!showPlaceholders(env)) return lazy(async () => (await import('./providers/local')).createLocalProvider())
    return lazy(async () => {
      const [{ createLocalProvider }, { loadCatalogWithPlaceholders }] = await Promise.all([
        import('./providers/local'),
        import('./placeholder-catalog'),
      ])
      return createLocalProvider({ catalog: loadCatalogWithPlaceholders() })
    })
  }
  if (kind === 'shopify') {
    const domain = (env.NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN ?? '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '').toLowerCase()
    const token = (env.NEXT_PUBLIC_SHOPIFY_STOREFRONT_TOKEN ?? '').trim()
    if (!domain) throw new CommerceError('Missing Shopify store domain', 'CONFIG')
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain)) throw new CommerceError(`Invalid Shopify store domain "${domain}"`, 'CONFIG')
    if (!token) throw new CommerceError('Missing Shopify Storefront access token', 'CONFIG')
    if (/^(shpat_|shpss_)/.test(token)) throw new CommerceError('Admin API token must never be used client-side', 'CONFIG')
    return lazy(async () => (await import('./providers/shopify')).createShopifyProvider({ domain, token }))
  }
  throw new CommerceError(`Unknown NEXT_PUBLIC_COMMERCE_PROVIDER "${kind}" (expected "local" or "shopify")`, 'CONFIG')
}

let instance: CommerceProvider | undefined

export function getCommerce(): CommerceProvider {
  // Literal reads only: Next inlines process.env.NEXT_PUBLIC_* statically, never dynamic lookups.
  instance ??= createCommerce({
    NODE_ENV: process.env.NODE_ENV,
    NEXT_PUBLIC_COMMERCE_PROVIDER: process.env.NEXT_PUBLIC_COMMERCE_PROVIDER,
    NEXT_PUBLIC_PLACEHOLDER_PRODUCTS: process.env.NEXT_PUBLIC_PLACEHOLDER_PRODUCTS,
    NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN: process.env.NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN,
    NEXT_PUBLIC_SHOPIFY_STOREFRONT_TOKEN: process.env.NEXT_PUBLIC_SHOPIFY_STOREFRONT_TOKEN,
  })
  return instance
}

export function getFreeShippingThreshold(): string | undefined {
  return process.env.NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD_USD
}
