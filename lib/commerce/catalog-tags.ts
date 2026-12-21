// Single source of truth for product tags, shared by the local provider and the Shopify CSV export
// so both providers expose identical tags (including the `sku:<SKU>` tags used for SKU lookup).
import type { SeedProduct } from './catalog-schema'
import { getComplianceFlags } from './optics'

/** Seed tags + pillar:<pillar> + shipping/final-sale flags + sku:<SKU> per variant. Deduplicated, order kept. */
export function deriveProductTags(p: SeedProduct): string[] {
  const tags = [...p.tags]
  const flags = getComplianceFlags(p.optics)
  tags.push(`pillar:${p.pillar}`)
  if (flags.hazmatGroundOnly) tags.push('shipping:ground-only')
  if (flags.finalSale) tags.push('final-sale')
  for (const v of p.variants) tags.push(`sku:${v.sku}`)
  return [...new Set(tags)]
}
