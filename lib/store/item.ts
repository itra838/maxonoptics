// One flat, serialisable view of a store product: everything the storefront and the fit engine read.
// Facts come from the optics metafields first, then from the "Specifications" list in the description,
// so the same rules work for the local catalog and for Shopify.
import { photoFor } from './photos'
import { getComplianceFlags, getInventoryStatus, type OpticsSpecs, type Product, type ProductVariant } from '@/lib/commerce'

export type Kind =
  | 'smart' | 'scope' | 'solar-scope' | 'mount' | 'tripod' | 'mount-part'
  | 'camera' | 'guide-camera' | 'guide-scope' | 'controller' | 'focuser'
  | 'corrector' | 'filter' | 'wheel' | 'drawer' | 'spacer' | 'adapter' | 'oag' | 'rotator'
  | 'wedge' | 'front-filter' | 'solar-other'
  | 'eyepiece' | 'barlow' | 'diagonal' | 'finder' | 'power' | 'dew' | 'accessory'

/** How a telescope behaves, which decides what can go on it. */
export type Design = 'refractor' | 'flat-field' | 'newtonian' | 'dobsonian' | 'sct' | 'flat-sct' | 'maksutov' | 'rc'

export type Plate = 'Vixen' | 'Losmandy'
export type FilterSize = '1.25"' | '36 mm' | '2"'

export interface Stock {
  mode: 'in_stock' | 'more_on_way' | 'pre_order' | 'built_to_order' | 'sold_out'
  label: string
  detail: string | null
  canBuy: boolean
}

export interface ItemVariant {
  id: string
  title: string
  sku: string | null
  price: number
  was: number | null
  /** Packed weight */
  grams: number | null
  stock: Stock
}

export interface StoreItem {
  handle: string
  title: string
  vendor: string
  type: string
  kind: Kind
  pillar: string
  tags: string[]
  placeholder: boolean
  /** A photo of the product, or on a placeholder a photo of the same kind of thing (it has `small`). */
  image: { url: string; alt: string; small?: string; width?: number; height?: number; loose?: boolean } | null
  price: number
  priceMax: number
  was: number | null
  optionName: string | null
  variants: ItemVariant[]
  stock: Stock
  o: OpticsSpecs
  x: Extra
  blurb: string
}

/** Facts that have no metafield of their own. Each stays undefined when the listing does not say. */
export interface Extra {
  design?: Design
  imageCircle?: number
  sensor?: [number, number]
  dovetail?: Plate[]
  saddle?: Plate[]
  amps?: number
  volts?: number
  supplyAmps?: number
  filterSizes?: FilterSize[]
  connection?: string
  magnification?: number
  eyepieces?: number[]
  barrel?: ('1.25"' | '2"')[]
  tripodIncluded?: boolean
  manual?: boolean
  /** Both ends of an adapter or spacer, as listed: "M48 female to M42 male" */
  ends?: [ThreadEnd, ThreadEnd]
  /** Every ring in a set, in mm. A size that comes twice is listed twice. */
  lengths?: number[]
  /** Everything the listing says is in the box */
  box?: string[]
  /** What a mount runs on without buying anything: its own battery, AA batteries, or a supply in the box */
  ownPower?: 'battery' | 'aa' | 'supply'
  /** Apparent field of an eyepiece, in degrees. Missing on a zoom, where it varies. */
  apparentField?: number
}
export interface ThreadEnd { thread: string; gender: 'male' | 'female' }

export interface Listing {
  intro: string
  features: string[]
  specs: { label: string; value: string }[]
  box: string[]
  safety: string | null
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' }
export const plain = (html: string) =>
  html.replace(/<[^>]+>/g, ' ').replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, e: string) => ENTITIES[e]).replace(/\s+/g, ' ').trim()

/** Splits a description into the parts the product page lays out. Unknown sections are left in the intro. */
export function readListing(html: string): Listing {
  const [intro, ...rest] = html.split(/<h3[^>]*>/i)
  const out: Listing = { intro: plain(intro), features: [], specs: [], box: [], safety: null }
  for (const part of rest) {
    const [head, body = ''] = part.split(/<\/h3>/i)
    const items = [...body.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)].map((m) => plain(m[1])).filter(Boolean)
    const name = plain(head).toLowerCase()
    if (name.includes('box')) out.box = items
    else if (name.includes('spec')) {
      for (const i of items) {
        const at = i.indexOf(': ')
        const row = at > 0 ? { label: i.slice(0, at), value: i.slice(at + 2) } : { label: '', value: i }
        if (/^safety$/i.test(row.label)) out.safety = row.value
        else out.specs.push(row)
      }
    } else out.features.push(...items)
  }
  return out
}

const TYPE_KIND: [RegExp, Kind][] = [
  [/off.?axis/i, 'oag'], [/filter wheel/i, 'wheel'], [/filter drawer/i, 'drawer'], [/rotator|tilt/i, 'rotator'],
  [/shim|spacer/i, 'spacer'], [/flattener|reducer|coma/i, 'corrector'], [/guide scope/i, 'guide-scope'],
  [/controller/i, 'controller'], [/focuser/i, 'focuser'], [/tripod/i, 'tripod'], [/mount accessory/i, 'mount-part'],
  [/^mount$/i, 'mount'], [/solar telescope/i, 'solar-scope'], [/eyepiece/i, 'eyepiece'], [/barlow/i, 'barlow'],
  [/diagonal/i, 'diagonal'], [/^finder$/i, 'finder'], [/^power$/i, 'power'], [/dew/i, 'dew'], [/^filter$/i, 'filter'],
]

function kindOf(p: Product): Kind {
  const has = (t: string) => p.tags.includes(t)
  if (has('smart-telescope')) return 'smart'
  if (/camera$/i.test(p.productType)) return has('guide-camera') ? 'guide-camera' : 'camera'
  if (has('filter-drawer')) return 'drawer'
  if (/^telescope$/i.test(p.productType)) return 'scope'
  if (/^solar filter$/i.test(p.productType)) return p.optics.max_refractor_aperture_mm !== undefined ? 'wedge' : 'front-filter'
  if (/^adapter$/i.test(p.productType)) return 'adapter'
  const typed = TYPE_KIND.find(([re]) => re.test(p.productType))?.[1]
  return typed ?? (/^solar/i.test(p.productType) ? 'solar-other' : 'accessory')
}

function designOf(p: Product): Design | undefined {
  const d = p.optics.optical_design ?? ''
  if (p.tags.includes('dobsonian')) return 'dobsonian'
  if (/newton/i.test(d)) return 'newtonian'
  if (/maksutov/i.test(d)) return 'maksutov'
  if (/ritchey/i.test(d)) return 'rc'
  if (/sct|schmidt/i.test(d)) return p.tags.includes('flat-field') ? 'flat-sct' : 'sct'
  if (/built.?in/i.test(p.optics.backfocus_required_mm ?? '') || /petzval|flat-field/i.test(d)) return 'flat-field'
  if (/refractor/i.test(d)) return 'refractor'
  return undefined
}

const plates = (s: string | undefined): Plate[] | undefined => {
  const out = (['Vixen', 'Losmandy'] as const).filter((p) => new RegExp(p, 'i').test(s ?? ''))
  return out.length ? out : undefined
}
const num = (s: string | undefined, re: RegExp) => {
  const m = re.exec(s ?? '')
  return m ? Number(m[1]) : undefined
}

function filterSizes(texts: string[]): FilterSize[] | undefined {
  const all = texts.join(' | ')
  const out: FilterSize[] = []
  if (/1\.25"/.test(all)) out.push('1.25"')
  if (/36 mm/.test(all)) out.push('36 mm')
  if (/(^|[^.\d])2"/.test(all)) out.push('2"')
  return out.length ? out : undefined
}

const END = /^(\S+).*?\b(male|female)$/
const end = (s: string | undefined): ThreadEnd | undefined => {
  const m = END.exec(s ?? '')
  return m ? { thread: m[1], gender: m[2] as ThreadEnd['gender'] } : undefined
}
const numbers = (l: string[] | undefined) => {
  const out = l?.map(Number).filter((v) => Number.isFinite(v) && v > 0)
  return out?.length ? out : undefined
}

/** Facts from their own fields. Only filled ones are returned, so an empty field leaves the description's fact in place. */
function fromFields(o: OpticsSpecs, kind: Kind): Extra {
  const ends = [end(o.thread_end_1), end(o.thread_end_2)]
  const barrel = o.barrel_sizes as Extra['barrel']
  const x: Extra = {
    imageCircle: o.image_circle_mm,
    sensor: o.sensor_width_mm && o.sensor_height_mm ? [o.sensor_width_mm, o.sensor_height_mm] : undefined,
    dovetail: o.dovetail as Plate[] | undefined,
    saddle: o.saddle as Plate[] | undefined,
    volts: o.power_volts,
    amps: o.power_amps,
    supplyAmps: o.power_output_amps,
    ownPower: o.power_source as Extra['ownPower'],
    connection: o.telescope_connection,
    magnification: o.magnification,
    filterSizes: o.filter_sizes as FilterSize[] | undefined,
    eyepieces: numbers(o.eyepiece_focal_lengths_mm),
    apparentField: o.apparent_field_deg,
    barrel: barrel?.includes('2"') && kind !== 'eyepiece' ? ['1.25"', '2"'] : barrel,
    ends: ends[0] && ends[1] ? [ends[0], ends[1]] : undefined,
    lengths: numbers(o.ring_lengths_mm),
    tripodIncluded: o.tripod_included,
    box: o.in_the_box?.length ? o.in_the_box : undefined,
  }
  return Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined))
}

/** The other way round: the field values that say what the listing already says. The Shopify export fills the fields with it. */
export function toFields(x: Extra, safety: string | null): OpticsSpecs {
  const o: OpticsSpecs = {
    image_circle_mm: x.imageCircle,
    sensor_width_mm: x.sensor?.[0],
    sensor_height_mm: x.sensor?.[1],
    dovetail: x.dovetail,
    saddle: x.saddle,
    power_volts: x.volts,
    power_amps: x.amps,
    power_output_amps: x.supplyAmps,
    power_source: x.ownPower,
    telescope_connection: x.connection,
    magnification: x.magnification,
    filter_sizes: x.filterSizes,
    eyepiece_focal_lengths_mm: x.eyepieces?.map(String),
    apparent_field_deg: x.apparentField,
    barrel_sizes: x.barrel,
    thread_end_1: x.ends && `${x.ends[0].thread} ${x.ends[0].gender}`,
    thread_end_2: x.ends && `${x.ends[1].thread} ${x.ends[1].gender}`,
    ring_lengths_mm: x.lengths?.map(String),
    tripod_included: x.tripodIncluded,
    in_the_box: x.box,
    safety_note: safety ?? undefined,
  }
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined))
}

const mm = (v?: number) => (v === undefined ? undefined : `${v} mm`)
/** How a field reads in the specification table, and the wording that already covers it there. */
const FIELD_ROWS: [label: string, covered: RegExp, value: (o: OpticsSpecs) => string | undefined][] = [
  ['Image circle', /image circle/i, (o) => mm(o.image_circle_mm)],
  ['Sensor size', /^sensor size/i, (o) => (o.sensor_width_mm && o.sensor_height_mm ? `${o.sensor_width_mm} × ${o.sensor_height_mm} mm` : undefined)],
  ['Dovetail', /dovetail/i, (o) => o.dovetail?.join(' and ')],
  ['Saddle', /saddle/i, (o) => o.saddle?.join(' and ')],
  ['Power', /^power( input)?$/i, (o) => [o.power_volts && `${o.power_volts} V`, o.power_amps && `${o.power_amps} A`].filter(Boolean).join(', ') || undefined],
  ['12 V output', /output/i, (o) => (o.power_output_amps === undefined ? undefined : `${o.power_output_amps} A`)],
  ['Telescope connection', /telescope connection/i, (o) => o.telescope_connection],
  ['Magnification', /^magnification/i, (o) => (o.magnification === undefined ? undefined : `${o.magnification}×`)],
  ['Filter sizes', /filter size|^sizes$/i, (o) => o.filter_sizes?.join(', ')],
  ['Focal lengths', /focal length/i, (o) => (o.eyepiece_focal_lengths_mm?.length ? `${o.eyepiece_focal_lengths_mm.join(', ')} mm` : undefined)],
  ['Apparent field', /^apparent field/i, (o) => (o.apparent_field_deg === undefined ? undefined : `${o.apparent_field_deg}°`)],
  ['Barrel', /^barrel|focuser/i, (o) => o.barrel_sizes?.join(', ')],
  ['Thread', /^thread$/i, (o) => (o.thread_end_1 && o.thread_end_2 ? `${o.thread_end_1} to ${o.thread_end_2}` : undefined)],
  ['Lengths', /^(lengths|thicknesses)$/i, (o) => (o.ring_lengths_mm?.length ? `${o.ring_lengths_mm.join(', ')} mm` : undefined)],
  ['Tripod', /^(tripod|pier)$/i, (o) => (o.tripod_included === undefined ? undefined : o.tripod_included ? 'Included' : 'Sold separately')],
]

/** The description plus the product's own fields. Fields fill what the text leaves out, and win for the box and the safety note. */
export function listingOf(p: Pick<Product, 'descriptionHtml' | 'optics'>): Listing {
  const l = readListing(p.descriptionHtml)
  const extra = FIELD_ROWS.flatMap(([label, covered, value]) => {
    const v = value(p.optics)
    return v && !l.specs.some((s) => covered.test(s.label)) ? [{ label, value: v }] : []
  })
  return { ...l, specs: [...l.specs, ...extra], box: p.optics.in_the_box?.length ? p.optics.in_the_box : l.box, safety: p.optics.safety_note ?? l.safety }
}

function extras(p: Product, kind: Kind, l: Listing): Extra {
  const spec = (re: RegExp) => l.specs.find((r) => re.test(r.label))?.value
  const x: Extra = {}
  if (l.box.length) x.box = l.box
  if (kind === 'scope') x.design = designOf(p)
  x.imageCircle = num(spec(/image circle/i), /([\d.]+)\s*mm/)
  const size = /([\d.]+)\s*[×x]\s*([\d.]+)\s*mm/.exec(spec(/^sensor size/i) ?? '')
  if (size) x.sensor = [Number(size[1]), Number(size[2])]
  x.dovetail = plates(spec(/dovetail/i))
  x.saddle = plates(spec(/saddle/i))
  const power = spec(/^power( input)?$/i)
  if (kind !== 'power') {
    x.volts = num(power, /([\d.]+)\s*V/)
    x.amps = num(power, /([\d.]+)\s*A\b/)
  }
  x.connection = spec(/telescope connection/i)
  x.magnification = num(spec(/^magnification/i), /([\d.]+)/)
  if (kind === 'power') {
    x.volts = 12
    x.supplyAmps = num(spec(/output/i), /([\d.]+)\s*A\b/) ?? (Math.max(0, ...p.variants.nodes.map((v) => num(v.title, /([\d.]+)\s*A\b/) ?? 0)) || undefined)
    if (/hub/i.test(p.title)) x.supplyAmps = undefined
  }
  if (kind === 'filter') x.filterSizes = filterSizes([...(p.optics.thread_interface ?? []), ...p.variants.nodes.map((v) => v.title)])
  if (kind === 'wheel' || kind === 'drawer') x.filterSizes = filterSizes([spec(/filter size/i) ?? ''])
  if (kind === 'eyepiece') {
    const from = p.variants.nodes.map((v) => num(v.title, /([\d.]+)\s*mm/)).filter((n) => n !== undefined)
    const zoom = /(\d+)[–-](\d+)\s*mm/.exec(p.title)
    const single = num(p.title, /([\d.]+)\s*mm/)
    x.eyepieces = from.length ? from : zoom ? [Number(zoom[1]), Number(zoom[2])] : single ? [single] : undefined
  }
  if (kind === 'adapter' || kind === 'spacer') {
    const ends = /^(\S+).*?\b(male|female) to (\S+).*?\b(male|female)$/.exec(spec(/^thread$/i) ?? '')
    if (ends) x.ends = [{ thread: ends[1], gender: ends[2] as ThreadEnd['gender'] }, { thread: ends[3], gender: ends[4] as ThreadEnd['gender'] }]
    const rings = spec(/^(lengths|thicknesses)$/i)
    const sizes = rings?.replace(/mm.*$/, '').match(/\d+(\.\d+)?/g)?.map(Number)
    if (sizes?.length) x.lengths = /two of each/i.test(rings!) ? sizes.flatMap((v) => [v, v]) : sizes
  }
  if (kind === 'eyepiece') x.apparentField = num(spec(/^apparent field/i), /^([\d.]+)°/)
  const barrel = spec(/^barrel/i) ?? (kind === 'scope' || kind === 'solar-scope' ? spec(/focuser/i) : undefined)
  if (barrel) {
    const sizes = [/1\.25"/.test(barrel) && ('1.25"' as const), /(^|[^.\d])[2-4](\.\d)?"/.test(barrel) && ('2"' as const)].filter((v) => v !== false)
    // A 2-inch focuser takes 1.25-inch parts through a reducer; the listing need not say so.
    if (sizes.length) x.barrel = kind !== 'eyepiece' && sizes.includes('2"') ? ['1.25"', '2"'] : sizes
  }
  if (kind === 'mount') {
    x.tripodIncluded = p.tags.includes('tripod-included') || l.box.some((b) => /tripod/i.test(b)) || /tripod/i.test(spec(/^tripod$/i) ?? '') || /steel/i.test(spec(/^tripod$/i) ?? '')
    if (/separately/i.test(spec(/^(tripod|pier)$/i) ?? '')) x.tripodIncluded = false
    x.manual = p.tags.includes('manual')
    const runs = [...l.features, spec(/^power( input)?$/i) ?? ''].join(' ')
    x.ownPower = l.box.some((b) => /power supply|adapter and cable/i.test(b)) ? 'supply' : /\bAA batteries/i.test(runs) ? 'aa' : spec(/^battery$/i) ? 'battery' : undefined
  }
  Object.assign(x, fromFields(p.optics, kind))
  return JSON.parse(JSON.stringify(x)) as Extra // drops undefined, so items stay small and comparable
}

const PILLARS = ['telescopes', 'mounts', 'astrophotography', 'solar', 'accessories']
/** The part of the store a product sits in: its `pillar:` tag, or else the first main collection it is in. A "Sale" collection never counts. */
const pillarOf = (p: Product) =>
  p.tags.map((t) => /^pillar:(.+)$/.exec(t)?.[1]).find((h) => h && PILLARS.includes(h)) ?? p.collections.nodes.find((c) => PILLARS.includes(c.handle))?.handle ?? ''

const isShopify = () => (process.env.NEXT_PUBLIC_COMMERCE_PROVIDER ?? '').trim().toLowerCase() === 'shopify'

/** Stock in plain words. A count appears only when it is a real feed, or on a placeholder product. */
function stockOf(p: Product, v: ProductVariant, placeholder: boolean): Stock {
  const s = getInventoryStatus(p, v)
  const eta = p.optics.inventory_eta ?? null
  const qty = v.quantityAvailable
  switch (s.mode) {
    case 'in_stock': {
      const count = qty !== null && (placeholder || isShopify()) ? (qty <= 3 ? `Only ${qty} left` : `${qty} available`) : null
      return { mode: s.mode, label: 'In stock', detail: count, canBuy: true }
    }
    case 'more_on_way': return { mode: s.mode, label: 'On its way to us', detail: eta && `Expected in ${eta.toLowerCase()}`, canBuy: true }
    case 'pre_order': return { mode: s.mode, label: 'Pre-order', detail: 'Price may change before release', canBuy: true }
    case 'built_to_order': return { mode: s.mode, label: 'Built to order', detail: eta && `About ${eta.toLowerCase()}`, canBuy: true }
    default: return { mode: 'sold_out', label: 'Out of stock', detail: null, canBuy: false }
  }
}

const GRAMS = { GRAMS: 1, KILOGRAMS: 1000, OUNCES: 28.3495, POUNDS: 453.592 }
export const gramsOf = (v: Pick<ProductVariant, 'weight' | 'weightUnit'>) => (v.weight ? v.weight * GRAMS[v.weightUnit] : null)

const STOCK_ORDER: Stock['mode'][] = ['in_stock', 'more_on_way', 'built_to_order', 'pre_order', 'sold_out']

export function toItem(p: Product): StoreItem {
  const listing = readListing(p.descriptionHtml)
  const kind = kindOf(p)
  const placeholder = p.tags.includes('placeholder')
  const variants = p.variants.nodes.map((v): ItemVariant => ({
    id: v.id,
    title: v.title === 'Default Title' ? '' : v.title,
    sku: v.sku,
    price: Number(v.price.amount),
    was: v.compareAtPrice ? Number(v.compareAtPrice.amount) : null,
    grams: gramsOf(v),
    stock: stockOf(p, v, placeholder),
  }))
  const cheapest = variants.reduce((a, b) => (b.price < a.price ? b : a))
  const best = [...variants].sort((a, b) => STOCK_ORDER.indexOf(a.stock.mode) - STOCK_ORDER.indexOf(b.stock.mode))[0]
  const tags = p.tags.filter((t) => !/^(pillar|sku|shipping):|^placeholder$/.test(t))
  return {
    handle: p.handle,
    title: p.title,
    vendor: p.vendor,
    type: p.productType,
    kind,
    pillar: pillarOf(p),
    tags,
    placeholder,
    image: p.featuredImage ? { url: p.featuredImage.url, alt: p.featuredImage.altText ?? p.title } : photoFor({ handle: p.handle, kind, tags, placeholder }),
    price: cheapest.price,
    priceMax: Math.max(...variants.map((v) => v.price)),
    was: cheapest.was,
    optionName: variants.length > 1 ? (p.options[0]?.name ?? 'Version') : null,
    variants,
    stock: best.stock,
    o: p.optics,
    x: extras(p, kind, listing),
    blurb: listing.intro,
  }
}

export const flags = (i: StoreItem) => getComplianceFlags(i.o)

const whole = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const cents = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
export const usd = (n: number) => (Number.isInteger(n) ? whole : cents).format(n)

/** Numbers as people write them: 7.7, 44, 1,200. */
export const n = (v: number, digits = 1) => v.toLocaleString('en-US', { maximumFractionDigits: digits })

export const diagonal = (i: StoreItem) => (i.x.sensor ? Math.hypot(...i.x.sensor) : undefined)
export const isCooled = (i: StoreItem) => /cooled/i.test(i.o.cooling ?? '') && !/uncooled/i.test(i.o.cooling ?? '')
export const isMono = (i: StoreItem) => /mono/i.test(i.o.camera_type ?? '')
/** "M48x0.75" and "M48" are the same thread to a buyer. */
export const threads = (i: StoreItem) => [...new Set((i.o.thread_interface ?? []).map((t) => t.replace(/x[\d.]+$/i, '')))].filter((t) => !/"/.test(t))
export const payload = (i: StoreItem) => i.o.payload_with_cw_lbs ?? i.o.payload_no_cw_lbs

/** The three or four figures a buyer compares first, for cards and tables. */
export function keySpecs(i: StoreItem): [string, string][] {
  const { o, x } = i
  const out: [string, string | undefined][] = []
  const mm = (v?: number) => (v === undefined ? undefined : `${n(v)} mm`)
  const lb = (v?: number) => (v === undefined ? undefined : `${n(v)} lb`)
  switch (i.kind) {
    case 'scope': case 'smart': case 'solar-scope': case 'guide-scope':
      out.push(['Aperture', mm(o.aperture_mm)], ['Focal length', mm(o.focal_length_mm)], ['Ratio', o.focal_ratio === undefined ? undefined : `f/${n(o.focal_ratio)}`], ['Weight', lb(o.ota_weight_lbs)])
      break
    case 'mount':
      out.push(['Carries', lb(payload(i))], ['Without weights', o.payload_no_cw_lbs !== undefined && o.payload_with_cw_lbs !== undefined ? lb(o.payload_no_cw_lbs) : undefined], ['Head', lb(o.head_weight_lbs)], ['Saddle', x.saddle?.join(' + ')])
      break
    case 'camera': case 'guide-camera':
      out.push(['Sensor', o.sensor_model], ['Size', x.sensor ? `${n(x.sensor[0])} × ${n(x.sensor[1])} mm` : undefined], ['Pixels', o.pixel_size_um === undefined ? undefined : `${n(o.pixel_size_um, 2)} µm`], ['Backfocus used', mm(o.flange_distance_mm)])
      break
    case 'filter':
      out.push(['Bandpass', o.bandpass_nm === undefined ? undefined : `${n(o.bandpass_nm)} nm`], ['Sizes', x.filterSizes?.join(', ')], ['Glass', o.filter_thickness_mm === undefined ? undefined : `${n(o.filter_thickness_mm, 2)} mm`])
      break
    case 'corrector':
      out.push(['Power', x.magnification === undefined ? undefined : `${x.magnification}×`], ['Backfocus', o.backfocus_required_mm && `${o.backfocus_required_mm} mm`], ['Image circle', mm(x.imageCircle)], ['Threads', threads(i).join(', ') || undefined])
      break
    case 'wheel': case 'drawer': case 'oag': case 'rotator': case 'spacer': case 'adapter':
      out.push(['Length', mm(o.optical_path_length_mm)], ['Threads', threads(i).join(', ') || undefined], ['Filters', x.filterSizes?.join(', ')])
      break
    case 'wedge': case 'front-filter':
      out.push(['Light', o.solar_wavelength], ['Fits', o.compatible_optics], ['Largest scope', mm(o.max_refractor_aperture_mm)])
      break
    case 'power':
      out.push(['Capacity', o.battery_capacity_wh === undefined ? undefined : `${n(o.battery_capacity_wh)} Wh`], ['12 V output', x.supplyAmps === undefined ? undefined : `${n(x.supplyAmps)} A`])
      break
    case 'eyepiece':
      out.push(['Focal lengths', x.eyepieces?.map((e) => n(e)).join(', ').concat(' mm')], ['Barrel', x.barrel?.join(', ')])
      break
  }
  return out.filter((r): r is [string, string] => Boolean(r[1])).slice(0, 4)
}
