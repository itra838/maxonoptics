// Thin typed bridge from the planner's gear rules to the store. The ONLY commerce import in the
// planner is '@/lib/commerce' (ESLint enforces it); swapping local ↔ Shopify needs no UI change.
import { formatMoney, getCommerce, getInventoryStatus, type Product } from '@/lib/commerce'
import type { GearRuleHit } from '@/lib/astronomy/gear-rules'

export interface GearProduct {
  handle: string
  title: string
  vendor: string
  price: string
  compareAt: string | null
  /** Variant id for addToCart, null when not purchasable */
  merchandiseId: string | null
  availability: string
  imageUrl: string | null
  imageAlt: string
}

export interface GearRecommendation extends GearRuleHit {
  products: GearProduct[]
}

function toGearProduct(p: Product): GearProduct {
  const v = p.variants.nodes.find((x) => x.availableForSale) ?? p.variants.nodes[0]
  const status = v ? getInventoryStatus(p, v) : null
  const compare = v?.compareAtPrice && Number(v.compareAtPrice.amount) > Number(v.price.amount) ? formatMoney(v.compareAtPrice) : null
  // Pre-order / built-to-order lines need explicit delay consent on the PDP, so no one-click add here.
  const quickAdd = !!(v && status?.purchasable && !status.requiresDelayConsent)
  return {
    handle: p.handle,
    title: p.title,
    vendor: p.vendor,
    price: v ? formatMoney(v.price) : formatMoney(p.priceRange.minVariantPrice),
    compareAt: compare,
    merchandiseId: quickAdd && v ? v.id : null,
    availability: status ? status.label.split(' — ')[0] : 'Unavailable',
    imageUrl: p.featuredImage?.url ?? null,
    imageAlt: p.featuredImage?.altText ?? p.title,
  }
}

const tagCache = new Map<string, Promise<Product[]>>()

function productsByTag(tag: string): Promise<Product[]> {
  let p = tagCache.get(tag)
  if (!p) {
    p = getCommerce()
      .getProducts({ query: tag, first: 12 })
      .then((list) => list.filter((x) => x.tags.includes(tag)))
      .catch((e) => {
        tagCache.delete(tag)
        throw e
      })
    tagCache.set(tag, p)
  }
  return p
}

/** Resolve each rule's tags into at most `perRule` distinct products (rules keep their order). */
export async function resolveRecommendations(hits: GearRuleHit[], perRule = 2): Promise<GearRecommendation[]> {
  const tags = [...new Set(hits.flatMap((h) => h.tags))]
  const byTag = new Map(
    await Promise.all(tags.map(async (t) => [t, await productsByTag(t).catch(() => [] as Product[])] as const)),
  )
  // Rules keep their priority order; a product shown under an earlier rule is not repeated later.
  const shown = new Set<string>()
  return hits.map((hit) => {
    const products: GearProduct[] = []
    // One product per tag first, so "filter + drawer" shows both kinds.
    for (const tag of hit.tags) {
      const pick = (byTag.get(tag) ?? []).find((p) => !shown.has(p.handle))
      if (pick && products.length < perRule) {
        shown.add(pick.handle)
        products.push(toGearProduct(pick))
      }
    }
    return { ...hit, products }
  })
}

export async function addGearToCart(merchandiseId: string, ruleId: string): Promise<void> {
  await getCommerce().addToCart([
    { merchandiseId, quantity: 1, attributes: [{ key: '_source', value: `sky-planner:${ruleId}` }] },
  ])
}
