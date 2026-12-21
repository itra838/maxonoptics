import type { Product } from './types'

/** Case-insensitive substring match on title, vendor, tags and variant SKUs. Shared by all providers. */
export function matchesQuery(p: Product, query: string): boolean {
  const q = query.toLowerCase()
  return (
    p.title.toLowerCase().includes(q) ||
    p.vendor.toLowerCase().includes(q) ||
    p.tags.some((t) => t.toLowerCase().includes(q)) ||
    p.variants.nodes.some((x) => (x.sku ?? '').toLowerCase().includes(q))
  )
}
