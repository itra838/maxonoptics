// Public entry: the ONLY commerce module UI code may import (enforced by ESLint).
//
// Catalog reads (getCollections/getProducts/getProduct/...) work everywhere, server and browser.
// Cart methods are BROWSER-ONLY: the cart lives in localStorage (local) or a stored Shopify cart id.
// On the server there is no storage, so getCart() is empty/null, getCheckoutUrl() is null and cart
// mutations throw CommerceError('Cart is client-only', 'CONFIG'). Call them from client components.
import { CommerceError, type CommerceProvider } from './provider'
import { proxyStorefront } from './shopify-proxy'
import type { Consent, startVisits } from './visits'

export type * from './types'
export type { Consent } from './visits'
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

/**
 * Which products the store lists. The default is the concept store: invented placeholder products only.
 * NEXT_PUBLIC_PLACEHOLDER_PRODUCTS=off brings back the real catalog, and "on" shows both together.
 */
type Listing = 'placeholders' | 'both' | 'real'
function listing(env: Record<string, string | undefined>): Listing {
  const flag = (env.NEXT_PUBLIC_PLACEHOLDER_PRODUCTS ?? '').trim().toLowerCase()
  return flag === 'off' ? 'real' : flag === 'on' ? 'both' : 'placeholders'
}

const kindOf = (env: Record<string, string | undefined>) => (env.NEXT_PUBLIC_COMMERCE_PROVIDER ?? '').trim().toLowerCase() || 'local'

/**
 * True while the store shows invented products, so pages can say it is a concept and stay out of search results.
 * The Shopify test store holds the invented products too, so only NEXT_PUBLIC_PLACEHOLDER_PRODUCTS=off opens the store.
 */
export function isConceptStore(): boolean {
  return listing({ NEXT_PUBLIC_PLACEHOLDER_PRODUCTS: process.env.NEXT_PUBLIC_PLACEHOLDER_PRODUCTS }) !== 'real'
}

/** True when stock levels come from the real store, so pages may tell search engines what is available. */
export const hasLiveStock = () => !isConceptStore() && kindOf({ NEXT_PUBLIC_COMMERCE_PROVIDER: process.env.NEXT_PUBLIC_COMMERCE_PROVIDER }) === 'shopify'

const shopDomain = (v: string | undefined) => (v ?? '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '').toLowerCase()

/** True when prices and stock can change in Shopify after the pages were built. */
export const catalogueCanChange = () => kindOf({ NEXT_PUBLIC_COMMERCE_PROVIDER: process.env.NEXT_PUBLIC_COMMERCE_PROVIDER }) === 'shopify'

/** The shop's number, when visits are counted in its dashboard. Leaving NEXT_PUBLIC_SHOPIFY_SHOP_ID out turns the counting off. */
function visitsShopId(env: Record<string, string | undefined>): string | null {
  const id = (env.NEXT_PUBLIC_SHOPIFY_SHOP_ID ?? '').trim()
  return kindOf(env) === 'shopify' && /^\d+$/.test(id) ? id : null
}

/** True when this store counts visits in Shopify's dashboard. */
export const countsVisits = () => visitsShopId({
  NEXT_PUBLIC_COMMERCE_PROVIDER: process.env.NEXT_PUBLIC_COMMERCE_PROVIDER,
  NEXT_PUBLIC_SHOPIFY_SHOP_ID: process.env.NEXT_PUBLIC_SHOPIFY_SHOP_ID,
}) !== null

/** Loads Shopify's counting scripts. Null when this store does not count visits. */
export async function loadVisits(onConsent: (c: Consent) => void): Promise<ReturnType<typeof startVisits> | null> {
  if (!countsVisits()) return null
  const { startVisits } = await import('./visits')
  return startVisits({ shopId: process.env.NEXT_PUBLIC_SHOPIFY_SHOP_ID!.trim(), domain: shopDomain(process.env.NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN) }, onConsent)
}

/** Server side of the cart and the visit counting: a call to the shop from this site's own address. */
export const storefrontProxy = (request: Request, version: string) => proxyStorefront(request, version, {
  domain: countsVisits() ? shopDomain(process.env.NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN) : '',
  token: (process.env.NEXT_PUBLIC_SHOPIFY_STOREFRONT_TOKEN ?? '').trim(),
})

export function createCommerce(env: Record<string, string | undefined>): CommerceProvider {
  const kind = kindOf(env)
  if (kind === 'local') {
    const show = listing(env)
    if (show === 'real') return lazy(async () => (await import('./providers/local')).createLocalProvider())
    return lazy(async () => {
      const [{ createLocalProvider }, { loadCatalogWithPlaceholders, loadPlaceholderCatalog }] = await Promise.all([
        import('./providers/local'),
        import('./placeholder-catalog'),
      ])
      return createLocalProvider({ catalog: show === 'both' ? loadCatalogWithPlaceholders() : loadPlaceholderCatalog() })
    })
  }
  if (kind === 'shopify') {
    const domain = shopDomain(env.NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN)
    const token = (env.NEXT_PUBLIC_SHOPIFY_STOREFRONT_TOKEN ?? '').trim()
    if (!domain) throw new CommerceError('Missing Shopify store domain', 'CONFIG')
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain)) throw new CommerceError(`Invalid Shopify store domain "${domain}"`, 'CONFIG')
    if (!token) throw new CommerceError('Missing Shopify Storefront access token', 'CONFIG')
    if (/^(shpat_|shpss_)/.test(token)) throw new CommerceError('Admin API token must never be used client-side', 'CONFIG')
    return lazy(async () => (await import('./providers/shopify')).createShopifyProvider({ domain, token, reuse: env.NEXT_PHASE === 'phase-production-build', cartOrigin: typeof window !== 'undefined' && visitsShopId(env) ? window.location.origin : undefined }))
  }
  throw new CommerceError(`Unknown NEXT_PUBLIC_COMMERCE_PROVIDER "${kind}" (expected "local" or "shopify")`, 'CONFIG')
}

let instance: CommerceProvider | undefined

export function getCommerce(): CommerceProvider {
  // Literal reads only: Next inlines process.env.NEXT_PUBLIC_* statically, never dynamic lookups.
  instance ??= createCommerce({
    NEXT_PUBLIC_COMMERCE_PROVIDER: process.env.NEXT_PUBLIC_COMMERCE_PROVIDER,
    NEXT_PUBLIC_PLACEHOLDER_PRODUCTS: process.env.NEXT_PUBLIC_PLACEHOLDER_PRODUCTS,
    NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN: process.env.NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN,
    NEXT_PUBLIC_SHOPIFY_STOREFRONT_TOKEN: process.env.NEXT_PUBLIC_SHOPIFY_STOREFRONT_TOKEN,
    NEXT_PUBLIC_SHOPIFY_SHOP_ID: process.env.NEXT_PUBLIC_SHOPIFY_SHOP_ID,
    NEXT_PHASE: typeof window === 'undefined' ? process.env.NEXT_PHASE : undefined,
  })
  return instance
}

export function getFreeShippingThreshold(): string | undefined {
  return process.env.NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD_USD
}
