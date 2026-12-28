// Finds products whose specs are missing, odd or contradictory, and says what each gap switches off in the store.
// It reads the same facts as the fit checks, so "missing" here means the fit check really has nothing to read.
import type { OpticsKey, OpticsSpecs, Product } from '@/lib/commerce'
import { isCooled, listingOf, payload, threads, toFields, toItem, type Kind, type StoreItem } from './item'

export type Level = 'fix first' | 'missing spec' | 'check' | 'wording only'
export interface Finding { handle: string; title: string; level: Level; problem: string; affects: string }

type Need = [what: string, has: (i: StoreItem) => unknown, affects: string, when?: (i: StoreItem) => boolean]

const flat = (i: StoreItem) => i.x.design === 'flat-field' || i.x.design === 'flat-sct'
const oneSize = (i: StoreItem) => i.variants.length === 1
const aperture: Need = ['aperture', (i) => i.o.aperture_mm, 'Filters, eyepiece limits and solar safety checks']
const focal: Need = ['focal length', (i) => i.o.focal_length_mm, 'Field of view, pixel scale and eyepiece power']
const thread: Need = ['thread', (i) => threads(i).length, 'Whether it screws onto the next part']
const length: Need = ['optical path length', (i) => i.o.optical_path_length_mm ?? i.x.lengths, 'Spacing in the Backfocus tool and setups', oneSize]
const filters: Need = ['filter sizes', (i) => i.x.filterSizes, 'Which filters, wheels and sensors fit']
const barrel: Need = ['barrel size', (i) => i.x.barrel, 'Whether eyepieces and cameras fit the focuser']

const NEEDS: Partial<Record<Kind, Need[]>> = {
  scope: [
    aperture, focal, ['focal ratio', (i) => i.o.focal_ratio, 'Coma corrector and reducer checks'],
    ['optical design', (i) => i.x.design, 'Nearly every fit check, including solar safety'],
    ['tube weight', (i) => i.o.ota_weight_lbs, 'Whether a mount can carry it', (i) => i.x.design !== 'dobsonian'],
    ['dovetail plate', (i) => i.x.dovetail, 'Whether it fits the mount saddle', (i) => i.x.design !== 'dobsonian'],
    barrel, ['image circle', (i) => i.x.imageCircle, 'Warning about dark corners on large sensors', flat],
    ['rear thread', (i) => threads(i).length, 'Which adapter a camera needs', flat],
  ],
  smart: [aperture, focal],
  'solar-scope': [aperture, focal, ['tube weight', (i) => i.o.ota_weight_lbs, 'Whether a mount can carry it']],
  'guide-scope': [aperture, focal],
  mount: [
    ['payload', payload, 'Whether it can carry a telescope'],
    ['saddle', (i) => i.x.saddle, 'Whether the telescope plate fits'],
    ['drive type', (i) => i.o.mount_drive, 'Whether it suits long exposures'],
  ],
  camera: [
    ['sensor size', (i) => i.x.sensor, 'Field of view, filter size and dark corner checks'],
    ['pixel size', (i) => i.o.pixel_size_um, 'Pixel scale'],
    ['camera type (color or mono)', (i) => i.o.camera_type, 'Which filters suit it'],
    ['cooling', (i) => i.o.cooling, 'Whether it counts as a deep-sky camera'],
    ['flange distance', (i) => i.o.flange_distance_mm, 'All spacing sums', isCooled],
    ['thread', (i) => threads(i).length, 'Which adapter it needs', isCooled],
    ['power needed (A)', (i) => i.x.amps, 'Whether a battery or supply can run it', isCooled],
  ],
  'guide-camera': [['sensor size', (i) => i.x.sensor, 'Field of view'], ['pixel size', (i) => i.o.pixel_size_um, 'Pixel scale']],
  corrector: [
    ['backfocus', (i) => i.o.backfocus_required_mm, 'All spacing sums'], thread,
    ['image circle', (i) => i.x.imageCircle, 'Warning about dark corners on large sensors'],
    ['magnification', (i) => i.x.magnification, 'Focal length with a reducer'],
  ],
  filter: [filters, ['filter thickness', (i) => i.o.filter_thickness_mm, 'Fine spacing in the Backfocus tool', (i) => !i.tags.some((t) => t === 'visual' || t === 'moon-filter')]],
  wheel: [filters, thread, length],
  drawer: [filters, thread, length],
  oag: [thread, length],
  rotator: [thread, length],
  spacer: [thread, length],
  adapter: [thread, length],
  wedge: [['largest refractor aperture', (i) => i.o.max_refractor_aperture_mm, 'The solar safety limit']],
  'front-filter': [['compatible optics', (i) => i.o.compatible_optics, 'Which telescopes it is safe on']],
  eyepiece: [['focal length', (i) => i.x.eyepieces, 'Magnification'], barrel, ['apparent field', (i) => i.x.apparentField, 'View size in Sky Explorer']],
  barlow: [barrel],
  power: [['power supplied (A)', (i) => i.x.supplyAmps, 'Whether it can run a camera or mount', (i) => !/hub/i.test(i.title)]],
}
const SAFETY: Kind[] = ['wedge', 'front-filter']

/** Wide limits: only a slip of the decimal point or the wrong unit falls outside. */
const RANGES: Partial<Record<OpticsKey, [number, number]>> = {
  aperture_mm: [10, 1000], focal_length_mm: [20, 6000], focal_ratio: [1.4, 30], ota_weight_lbs: [0.2, 300], payload_no_cw_lbs: [1, 400],
  payload_with_cw_lbs: [1, 400], head_weight_lbs: [0.5, 250], flange_distance_mm: [2, 60], optical_path_length_mm: [0.05, 200], filter_thickness_mm: [0.5, 5],
  pixel_size_um: [1, 25], max_refractor_aperture_mm: [40, 300], battery_capacity_wh: [1, 5000], image_circle_mm: [5, 120], sensor_width_mm: [2, 60],
  sensor_height_mm: [2, 60], power_volts: [3, 48], power_amps: [0.05, 20], power_output_amps: [0.1, 60], magnification: [0.2, 100], apparent_field_deg: [20, 120],
}

const same = (a: unknown, b: unknown) => (Array.isArray(a) && Array.isArray(b) ? JSON.stringify([...a].sort()) === JSON.stringify([...b].sort()) : a === b)
const words = (key: string) => key.replace(/_/g, ' ')

export function checkProducts(products: Product[]): Finding[] {
  const out: Finding[] = []
  const skus = new Map<string, string>()
  const titles = new Map<string, string>()
  for (const p of products) {
    const i = toItem(p)
    const add = (level: Level, problem: string, affects: string) => out.push({ handle: p.handle, title: p.title, level, problem, affects })

    for (const v of i.variants) {
      const name = v.title ? ` (${v.title})` : ''
      if (!(v.price > 0)) add('fix first', `No price${name}`, 'It would sell for nothing')
      if (v.was !== null && v.was < v.price) add('fix first', `Old price is below the price${name}`, 'A false sale price')
      if (v.grams === null) add('fix first', `No packed weight${name}`, 'Shipping cost')
      if (!v.sku) add('fix first', `No SKU${name}`, 'Ordering from the supplier')
      else if (skus.has(v.sku)) add('fix first', `SKU ${v.sku} is also on ${skus.get(v.sku)}`, 'Stock updates can hit the wrong product')
      else skus.set(v.sku, p.handle)
    }
    const title = p.title.trim().toLowerCase()
    if (titles.has(title)) add('fix first', `Same title as ${titles.get(title)}`, 'Possible duplicate')
    else titles.set(title, p.handle)
    if (!i.pillar) add('fix first', 'No part of the store set (pillar: tag)', 'It is missing from the menus and collections')
    if (i.kind === 'accessory' && p.productType !== 'Accessory') add('check', `The product type "${p.productType}" has no fit checks`, 'It is listed as a plain accessory')
    if (!p.featuredImage && !i.placeholder) add('check', 'No photo', 'A stand-in photo or drawing shows instead')
    if (SAFETY.includes(i.kind) && !listingOf(p).safety) add('fix first', 'No safety note on a solar product', 'The safety warning on the product page')

    for (const [what, has, affects, when] of NEEDS[i.kind] ?? []) if ((!when || when(i)) && !has(i)) add('missing spec', `No ${what}`, affects)
    if (!i.x.box?.length) add('missing spec', 'No box contents', 'The page says the contents are not confirmed, and included parts are not counted')

    for (const [key, [min, max]] of Object.entries(RANGES) as [OpticsKey, [number, number]][]) {
      const v = p.optics[key] as number | undefined
      if (v !== undefined && (v < min || v > max)) add('check', `${words(key)} is ${v}, outside ${min} to ${max}`, 'Probably a wrong unit or decimal point')
    }
    const { aperture_mm: a, focal_length_mm: f, focal_ratio: r } = p.optics
    if (a && f && r && Math.abs(f / a - r) / r > 0.08) add('check', `f/${r} does not match ${f} mm ÷ ${a} mm (f/${(f / a).toFixed(1)})`, 'Coma corrector and field of view checks')

    // What the description alone says, against the fields.
    const said = toFields(toItem({ ...p, optics: withoutFacts(p.optics) }).x, null)
    const only: string[] = []
    for (const [key, value] of Object.entries(said) as [OpticsKey, unknown][]) {
      const field = p.optics[key]
      if (field === undefined) only.push(words(key))
      else if (!same(field, value)) add('check', `${words(key)}: the field says ${String(field)}, the description says ${String(value)}`, 'Shoppers see two different figures')
    }
    if (only.length) add('wording only', `Read from the description, no field yet: ${only.join(', ')}`, 'Works now, but rewording the description can switch it off')
  }
  const order: Level[] = ['fix first', 'missing spec', 'check', 'wording only']
  return out.sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level) || a.title.localeCompare(b.title, 'en'))
}

/** The fields that repeat something the description can state. */
const FACTS = Object.keys({
  image_circle_mm: 1, sensor_width_mm: 1, sensor_height_mm: 1, dovetail: 1, saddle: 1, power_volts: 1, power_amps: 1, power_output_amps: 1, power_source: 1,
  telescope_connection: 1, magnification: 1, filter_sizes: 1, eyepiece_focal_lengths_mm: 1, apparent_field_deg: 1, barrel_sizes: 1, thread_end_1: 1,
  thread_end_2: 1, ring_lengths_mm: 1, tripod_included: 1, in_the_box: 1, safety_note: 1,
} satisfies Partial<Record<OpticsKey, 1>>)
const withoutFacts = (o: OpticsSpecs): OpticsSpecs => Object.fromEntries(Object.entries(o).filter(([k]) => !FACTS.includes(k)))
