// Spec filters. Every facet reads a published spec, filters live in the URL, and a value with no products never shows.
import { GOOD_FOR, goodFor } from './browse'
import { BEST_SELLERS } from './featured'
import { DESIGN_LABEL } from './fit'
import { diagonal, isCooled, isMono, n, payload, threads, type StoreItem } from './item'
import { kindPlural } from './sheet'

export interface Facet {
  id: string
  label: string
  /** The values an item has. Empty means "not published", and the item drops out once the facet is used. */
  values: (i: StoreItem) => string[]
  /** Fixed order for bands. Without it, values sort by count. */
  order?: string[]
  /** Folded under "More filters", for shoppers who know the number they need. */
  expert?: boolean
}

type Band = [label: string, max: number]
const band = (v: number | undefined, bands: Band[]) => {
  const hit = v === undefined ? undefined : bands.find(([, max]) => v <= max)
  return hit ? [hit[0]] : []
}
const bands = (id: string, label: string, get: (i: StoreItem) => number | undefined, list: Band[]): Facet => ({
  id, label, values: (i) => band(get(i), list), order: list.map(([l]) => l),
})
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

const only = (kinds: StoreItem['kind'][], get: (i: StoreItem) => number | undefined) => (i: StoreItem) => (kinds.includes(i.kind) ? get(i) : undefined)

const uses: Facet = { id: 'for', label: 'Good for', values: goodFor, order: [...GOOD_FOR] }
const design: Facet = {
  id: 'design', label: 'Type',
  values: (i) => (i.kind === 'smart' ? ['Smart telescope'] : i.kind === 'scope' && i.x.design ? [cap(DESIGN_LABEL[i.x.design])] : []),
}
const category: Facet = { id: 'category', label: 'Type', values: (i) => [kindPlural(i.kind)] }
const aperture = bands('aperture', 'Aperture', only(['scope', 'smart', 'solar-scope'], (i) => i.o.aperture_mm), [['Under 60 mm', 59.9], ['60 to 80 mm', 80], ['81 to 110 mm', 110], ['111 to 160 mm', 160], ['Over 160 mm', Infinity]])
const ratio = bands('ratio', 'Focal ratio', only(['scope', 'smart'], (i) => i.o.focal_ratio), [['f/5 and faster', 5], ['f/5.1 to f/7', 7], ['Slower than f/7', Infinity]])
const weight = bands('weight', 'Tube weight', only(['scope'], (i) => i.o.ota_weight_lbs), [['Up to 5 lb', 5], ['5 to 10 lb', 10], ['10 to 20 lb', 20], ['Over 20 lb', Infinity]])
const carries = bands('carries', 'Carries', only(['mount'], payload), [['Up to 11 lb', 11], ['12 to 22 lb', 22], ['23 to 44 lb', 44], ['Over 44 lb', Infinity]])
const drive: Facet = {
  id: 'drive', label: 'Drive',
  values: (i) => {
    if (i.kind !== 'mount') return []
    const d = i.o.mount_drive ?? ''
    return [i.x.manual ? 'Manual' : /harmonic|strain/i.test(d) ? 'Strain wave' : /tracker/i.test(d) ? 'Star tracker' : /alt.?az/i.test(d) ? 'Alt-az GoTo' : 'Equatorial GoTo']
  },
}
const saddle: Facet = { id: 'saddle', label: 'Saddle takes', values: (i) => i.x.saddle ?? [] }
const balance: Facet = { id: 'balance', label: 'Counterweight', values: (i) => (i.kind === 'mount' && i.o.payload_no_cw_lbs !== undefined ? ['Works without one'] : []) }
const color: Facet = { id: 'color', label: 'Color or mono', values: (i) => (i.kind === 'camera' && i.o.camera_type ? [isMono(i) ? 'Mono' : 'Color'] : []) }
const cooling: Facet = { id: 'cooling', label: 'Cooling', values: (i) => (i.kind === 'camera' ? [isCooled(i) ? 'Cooled' : 'Uncooled'] : []) }
const sensor = bands('sensor', 'Sensor size', only(['camera'], diagonal), [['1/1.8" and smaller', 9.9], ['1/1.2" and 1"', 17], ['Four Thirds', 24], ['APS-C', 30], ['Full frame', 50]])
const pixel = bands('pixel', 'Pixel size', only(['camera'], (i) => i.o.pixel_size_um), [['Under 2.5 µm', 2.49], ['2.5 to 3.5 µm', 3.5], ['Over 3.5 µm', Infinity]])
const thread: Facet = { id: 'thread', label: 'Thread', values: threads }
const filterSize: Facet = { id: 'filter', label: 'Filter size', values: (i) => i.x.filterSizes ?? [], order: ['1.25"', '36 mm', '2"'] }
const bandpass = bands('bandpass', 'Bandpass', only(['filter'], (i) => i.o.bandpass_nm), [['3 nm and under', 3], ['4 to 5 nm', 5], ['6 to 12 nm', 12], ['Wider than 12 nm', Infinity]])
const barrel: Facet = { id: 'barrel', label: 'Barrel', values: (i) => (['eyepiece', 'barlow', 'diagonal'].includes(i.kind) ? (i.x.barrel ?? []) : []) }
const length = bands('length', 'Length', only(['spacer', 'adapter', 'drawer', 'rotator'], (i) => i.o.optical_path_length_mm), [['Up to 5 mm', 5], ['6 to 12 mm', 12], ['13 to 20 mm', 20.9], ['21 mm and over', Infinity]])
const light: Facet = { id: 'light', label: 'Light', values: (i) => (i.o.solar_wavelength ? [i.o.solar_wavelength] : []) }
const safeOn: Facet = { id: 'safe', label: 'Safe on', values: (i) => (i.o.compatible_optics ? [i.o.compatible_optics] : []) }
const price = bands('price', 'Price', (i) => i.price, [['Under $100', 99.99], ['$100 to $299', 299.99], ['$300 to $749', 749.99], ['$750 to $1,499', 1499.99], ['$1,500 to $2,999', 2999.99], ['$3,000 and up', Infinity]])
const brand: Facet = { id: 'brand', label: 'Brand', values: (i) => [i.vendor] }
const stock: Facet = { id: 'stock', label: 'Availability', values: (i) => [i.stock.label], order: ['In stock', 'On its way to us', 'Built to order', 'Pre-order', 'Out of stock'] }

/** A lower price than before, on the version the card shows. */
export const onSale = (i: StoreItem) => i.was !== null && i.was > i.price && i.stock.canBuy
const sale: Facet = { id: 'sale', label: 'Offers', values: (i) => (onSale(i) ? ['Reduced price'] : []) }

const COMMON = [price, sale, brand, stock]
const expert = (...f: Facet[]) => f.map((x) => ({ ...x, expert: true }))
const FACETS: Record<string, Facet[]> = {
  telescopes: [uses, design, ...COMMON, ...expert(aperture, ratio, weight)],
  astrophotography: [category, uses, ...COMMON, ...expert(color, sensor, cooling, pixel, thread, filterSize)],
  mounts: [uses, carries, category, ...COMMON, ...expert(drive, saddle, balance)],
  solar: [category, uses, ...COMMON, ...expert(safeOn, light, aperture)],
  accessories: [category, uses, ...COMMON, ...expert(filterSize, thread, bandpass, length, barrel)],
}
export const facetsFor = (collection: string): Facet[] => FACETS[collection] ?? [uses, category, ...COMMON.filter((f) => collection !== 'sale' || f !== sale)]

export type Selection = Record<string, string[]>

/** A short, readable URL value: "f/5 and faster" becomes "f-5-and-faster". */
export const slug = (v: string) => v.toLowerCase().replace(/"/g, 'in').replace(/[^a-z0-9.]+/g, '-').replace(/^-|-$/g, '')

export function readSelection(facets: Facet[], params: { getAll: (k: string) => string[] }): Selection {
  const out: Selection = {}
  for (const f of facets) {
    const v = params.getAll(f.id).filter(Boolean)
    if (v.length) out[f.id] = v
  }
  return out
}

const matches = (i: StoreItem, f: Facet, picked: string[] | undefined) => !picked?.length || f.values(i).some((v) => picked.includes(slug(v)))

export const applyFacets = (items: StoreItem[], facets: Facet[], sel: Selection) =>
  items.filter((i) => facets.every((f) => matches(i, f, sel[f.id])))

export interface FacetValue { value: string; slug: string; count: number; on: boolean }

/** Counts for each value given every other filter, so a number is always what one more click returns. */
export function facetCounts(items: StoreItem[], facets: Facet[], sel: Selection): { facet: Facet; values: FacetValue[] }[] {
  return facets.flatMap((facet) => {
    const pool = items.filter((i) => facets.every((f) => f === facet || matches(i, f, sel[f.id])))
    const count = (list: StoreItem[]) => {
      const m = new Map<string, number>()
      for (const i of list) for (const v of new Set(facet.values(i))) m.set(v, (m.get(v) ?? 0) + 1)
      return m
    }
    const all = count(items)
    const now = count(pool)
    const names = [...all.keys()].sort((a, b) => (facet.order ? facet.order.indexOf(a) - facet.order.indexOf(b) : all.get(b)! - all.get(a)! || a.localeCompare(b)))
    // One value for every product can't narrow anything.
    if (names.length < 2 && all.get(names[0]) === items.length) return []
    if (!names.length) return []
    return [{ facet, values: names.map((v) => ({ value: v, slug: slug(v), count: now.get(v) ?? 0, on: Boolean(sel[facet.id]?.includes(slug(v))) })) }]
  })
}

export const SORTS = [
  { id: 'featured', label: 'Featured' },
  { id: 'stock', label: 'In stock first' },
  { id: 'saving', label: 'Largest saving' },
  { id: 'price-asc', label: 'Price, low to high' },
  { id: 'price-desc', label: 'Price, high to low' },
  { id: 'spec', label: 'Main spec, high to low' },
  { id: 'name', label: 'Name' },
] as const
export type SortId = (typeof SORTS)[number]['id']

const RANK: Record<StoreItem['stock']['mode'], number> = { in_stock: 0, more_on_way: 1, built_to_order: 2, pre_order: 3, sold_out: 4 }
const main = (i: StoreItem) => payload(i) ?? i.o.aperture_mm ?? diagonal(i) ?? i.o.battery_capacity_wh ?? i.o.optical_path_length_mm ?? 0
/** Categories in the order people build a rig, so the default view isn't a pile of spacers. */
const KIND_FIRST: StoreItem['kind'][] = ['scope', 'smart', 'mount', 'camera', 'solar-scope', 'wedge', 'filter', 'controller', 'corrector', 'eyepiece', 'power', 'drawer', 'wheel', 'guide-camera', 'guide-scope', 'oag']
const kindRank = (i: StoreItem) => { const at = KIND_FIRST.indexOf(i.kind); return at < 0 ? 99 : at }

/** Hand-picked products first: every category's top pick, then every second pick, and so on. */
const PICK = new Map(Object.values(BEST_SELLERS).flatMap((l) => l.map((h, k) => [h, k] as const)))
const pick = (i: StoreItem) => (i.stock.canBuy ? (PICK.get(i.handle) ?? 99) : 100)

const saving = (i: StoreItem) => (onSale(i) ? i.was! - i.price : 0)

export function sortItems(items: StoreItem[], sort: string): StoreItem[] {
  const by: Record<string, (a: StoreItem, b: StoreItem) => number> = {
    saving: (a, b) => saving(b) - saving(a) || a.price - b.price,
    'price-asc': (a, b) => a.price - b.price,
    'price-desc': (a, b) => b.price - a.price,
    spec: (a, b) => kindRank(a) - kindRank(b) || main(b) - main(a),
    name: (a, b) => a.title.localeCompare(b.title, 'en', { numeric: true }),
  }
  const stock = (a: StoreItem, b: StoreItem) => Number(a.stock.mode === 'sold_out') - Number(b.stock.mode === 'sold_out') || kindRank(a) - kindRank(b) || RANK[a.stock.mode] - RANK[b.stock.mode]
  by.featured = (a, b) => pick(a) - pick(b) || stock(a, b)
  return [...items].sort(by[sort] ?? stock)
}

/** Words people type that say nothing about the product. */
const FILLER = new Set(['a', 'an', 'and', 'the', 'for', 'of', 'to', 'with', 'my', 'best', 'good', 'buy'])

/** Ranks by how well the words match. Every word that means something has to appear somewhere. */
export function searchItems(items: StoreItem[], q: string, max = Infinity): StoreItem[] {
  const words = q.toLowerCase().replace(/(\d) ?-?(?:inch(?:es)?\b|in\b|["″])/g, '$1in').split(/[^a-z0-9./]+/).filter((w) => w && !FILLER.has(w))
  if (!words.length) return []
  const scored = items.flatMap((i) => {
    const title = i.title.toLowerCase().replace(/["″]/g, 'in')
    const more = [i.type, goodFor(i).join(' '), kindPlural(i.kind), i.tags.join(' ').replace(/-/g, ' '), i.o.sensor_model, i.o.optical_design, i.o.mount_drive, threads(i).join(' '), i.x.filterSizes?.join(' '), i.variants.map((v) => `${v.sku ?? ''} ${v.title}`).join(' '),
      i.o.focal_ratio && `f/${n(i.o.focal_ratio)}`, i.o.aperture_mm && `${i.o.aperture_mm}mm`].join(' ').toLowerCase()
    let score = 0
    for (const w of words) {
      if (title.split(/[\s-]+/).some((t) => t.startsWith(w))) score += 5
      else if (title.includes(w)) score += 3
      else if (more.includes(w)) score += 1
      else return []
    }
    return [{ i, score: score - Number(i.stock.mode === 'sold_out') - kindRank(i) / 200 }]
  })
  return scored.sort((a, b) => b.score - a.score).slice(0, max).map((s) => s.i)
}
