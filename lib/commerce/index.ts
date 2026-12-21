// Public entry: the ONLY commerce module UI code may import (enforced by ESLint).
import { CommerceError, type CommerceProvider } from './provider'
import { createLocalProvider } from './providers/local'
import { createShopifyProvider } from './providers/shopify'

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

export function createCommerce(env: Record<string, string | undefined>): CommerceProvider {
  const kind = (env.NEXT_PUBLIC_COMMERCE_PROVIDER ?? '').trim().toLowerCase() || 'local'
  if (kind === 'local') return createLocalProvider()
  if (kind === 'shopify') {
    return createShopifyProvider({
      domain: env.NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN ?? '',
      token: env.NEXT_PUBLIC_SHOPIFY_STOREFRONT_TOKEN ?? '',
    })
  }
  throw new CommerceError(`Unknown NEXT_PUBLIC_COMMERCE_PROVIDER "${kind}" (expected "local" or "shopify")`, 'CONFIG')
}

let instance: CommerceProvider | undefined

export function getCommerce(): CommerceProvider {
  // Literal reads only: Next inlines process.env.NEXT_PUBLIC_* statically, never dynamic lookups.
  instance ??= createCommerce({
    NEXT_PUBLIC_COMMERCE_PROVIDER: process.env.NEXT_PUBLIC_COMMERCE_PROVIDER,
    NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN: process.env.NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN,
    NEXT_PUBLIC_SHOPIFY_STOREFRONT_TOKEN: process.env.NEXT_PUBLIC_SHOPIFY_STOREFRONT_TOKEN,
  })
  return instance
}

export function getFreeShippingThreshold(): string | undefined {
  return process.env.NEXT_PUBLIC_FREE_SHIPPING_THRESHOLD_USD
}
