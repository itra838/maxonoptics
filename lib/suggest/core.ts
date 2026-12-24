// Product suggestions inside the free tools. The rules live here so every tool keeps the same promises:
//  1. Silence when the tool finds nothing wrong. A suggestion answers a gap the tool has just measured.
//  2. The free fix comes first. Where one solves the problem, no product is shown.
//  3. The reason carries the reader's own numbers: what they have now and what they would have then.
//  4. Only a product whose published specs settle the matter. No match means no product, never a near miss.
//  5. In stock first, then the cheapest that does the job.
import { usd, type ItemVariant, type StoreItem } from '@/lib/store/item'

export interface ProductPick {
  handle: string
  title: string
  /** Which version to choose, such as the filter size. Empty when there is only one. */
  version: string
  price: string
  stock: string
  href: string
}

export interface Suggestion {
  /** The rule that made it. Hiding a suggestion hides this rule. */
  id: string
  /** add: improves what is there. swap: suits the job better. tip: costs nothing. */
  kind: 'add' | 'swap' | 'tip'
  title: string
  why: string
  /** What to try before buying */
  free?: string
  picks: ProductPick[]
}

export const VERSION_PARAM = 'v'

export function toPick(item: StoreItem, variant: ItemVariant = bestVariant(item)): ProductPick {
  const version = item.variants.length > 1 ? variant.title : ''
  return {
    handle: item.handle,
    title: item.title,
    version,
    price: usd(variant.price),
    stock: variant.stock.detail && variant.stock.mode !== 'in_stock' ? `${variant.stock.label}, ${variant.stock.detail.toLowerCase()}` : variant.stock.label,
    href: `/products/${item.handle}${version && variant.sku ? `?${VERSION_PARAM}=${encodeURIComponent(variant.sku)}` : ''}`,
  }
}

const wait = (v: ItemVariant) => (v.stock.mode === 'in_stock' ? 0 : 1)

/** Cheapest version, those in stock first. */
export const bestVariant = (item: StoreItem): ItemVariant => [...item.variants].sort((a, b) => wait(a) - wait(b) || a.price - b.price)[0]

export interface Offer { item: StoreItem; variant: ItemVariant }

/** Every version on sale that passes the test, best first: in stock, then the lowest price. */
export function offers(items: StoreItem[], suits: (item: StoreItem, variant: ItemVariant) => boolean): Offer[] {
  return items
    .flatMap((item) => item.variants.map((variant) => ({ item, variant })))
    .filter(({ item, variant }) => variant.stock.canBuy && suits(item, variant))
    .sort((a, b) => wait(a.variant) - wait(b.variant) || a.variant.price - b.variant.price)
}
export const pickOf = (o: Offer) => toPick(o.item, o.variant)
