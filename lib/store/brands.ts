// Brands come from the products themselves: a new vendor in Shopify gets its own page, link and place in the sitemap.
import { slug } from './facets'
import type { StoreItem } from './item'
import { kindPlural } from './sheet'

export interface Brand { slug: string; name: string; tagline: string }

/** The invented brands of the concept store, with a line written for each. Their logos are drawn in components/store/BrandLogo.tsx. */
export const BRANDS = [
  { slug: 'velmora', name: 'Velmora', tagline: 'Refractors, compact telescopes and eyepieces' },
  { slug: 'tarnfield', name: 'Tarnfield', tagline: 'Dobsonians and Newtonians' },
  { slug: 'quorvane', name: 'Quorvane', tagline: 'Astronomy cameras and controllers' },
  { slug: 'drexmoor', name: 'Drexmoor', tagline: 'Mounts, trackers and tripods' },
  { slug: 'osterfell', name: 'Osterfell', tagline: 'Safe solar viewing' },
  { slug: 'lumenwick', name: 'Lumenwick', tagline: 'Filters for city and dark skies' },
  { slug: 'brackwater', name: 'Brackwater', tagline: 'Adapters, power and field gear' },
] as const satisfies readonly Brand[]

/** "Mounts, tripods and filters", from what the brand really sells here, most products first. */
function sells(items: StoreItem[]): string {
  const kinds = [...Map.groupBy(items, (i) => kindPlural(i.kind))].sort((a, b) => b[1].length - a[1].length).slice(0, 3).map(([k]) => k.toLowerCase())
  const text = kinds.length > 1 ? `${kinds.slice(0, -1).join(', ')} and ${kinds.at(-1)}` : kinds[0]
  return text[0].toUpperCase() + text.slice(1)
}

/** Every brand with products on sale: the written ones in their own order, then the rest by name. */
export function brandsOf(all: StoreItem[]): Brand[] {
  const by = Map.groupBy(all.filter((i) => i.vendor), (i) => i.vendor)
  const written: Brand[] = BRANDS.filter((b) => by.has(b.name))
  const rest = [...by].filter(([name]) => !written.some((b) => b.name === name))
    .map(([name, items]) => ({ slug: slug(name), name, tagline: sells(items) })).sort((a, b) => a.name.localeCompare(b.name, 'en'))
  return [...new Map([...written, ...rest].filter((b) => b.slug).map((b) => [b.slug, b])).values()]
}
