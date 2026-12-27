// Complete setups: hand-picked parts, machine-checked. A setup only shows when every part is in the catalogue,
// so placeholder setups disappear together with the placeholder products.
import { boxEyepieces, hasOwnMount } from './box'
import { check, field, filterFor, sampling, spacing, type Fit, type Spacing } from './fit'
import { diagonal, isCooled, n, payload, type StoreItem } from './item'

export interface SetupDef {
  slug: string
  name: string
  goal: string
  story: string
  parts: { handle: string; variant?: string; role: string }[]
}

export const SETUPS: SetupDef[] = [
  {
    slug: 'city-nebula-rig', name: 'City nebula rig', goal: 'Photograph nebulae from a bright backyard',
    story: 'A sharp refractor, a cooled color camera and a filter that blocks most of the streetlight. You run all of it from your phone.',
    parts: [
      { handle: 'velmora-quad-76-f-4-5-petzval-astrograph', role: 'Telescope' }, { handle: 'drexmoor-harmonic-h10', variant: 'With Carbon Tripod', role: 'Mount' },
      { handle: 'quorvane-q571c-pro-cooled-color-camera', role: 'Camera' }, { handle: 'brackwater-magnetic-filter-drawer-m54', role: 'Filter drawer' },
      { handle: 'lumenwick-duoband-4-nm-filter', role: 'Filter' }, { handle: 'quorvane-hub-pro-wireless-controller', variant: '256 GB', role: 'Controller' },
      { handle: 'brackwater-12-v-ac-power-supply', variant: '10 A', role: 'Power' },
    ],
  },
  {
    slug: 'first-deep-sky-rig', name: 'First deep-sky rig', goal: 'Start deep-sky photography without replacing it in a year',
    story: 'A light telescope on a mount with room to grow. The adapter and spacing ring it needs come in the camera\'s box, so nothing is missing on your first night.',
    parts: [
      { handle: 'velmora-ved-72-f-6-ed-doublet', role: 'Telescope' }, { handle: 'velmora-1-0-field-flattener', role: 'Flattener' },
      { handle: 'drexmoor-eq5-goto-equatorial-mount', role: 'Mount' }, { handle: 'quorvane-q585c-pro-cooled-color-camera', role: 'Camera' },
      { handle: 'brackwater-magnetic-filter-drawer-m48', role: 'Filter drawer' },
      { handle: 'lumenwick-duoband-7-nm-filter', variant: '2"', role: 'Filter' }, { handle: 'brackwater-12-v-ac-power-supply', variant: '10 A', role: 'Power' },
    ],
  },
  {
    slug: 'fly-with-it-rig', name: 'Fly-with-it rig', goal: 'Take a full imaging rig on a plane',
    story: 'A small telescope, a mount that needs no counterweight, and a battery under the 100 Wh airline limit.',
    parts: [
      { handle: 'velmora-quad-55-f-4-6-petzval-astrograph', variant: 'White', role: 'Telescope' }, { handle: 'drexmoor-harmonic-h10', variant: 'With Carbon Tripod', role: 'Mount' },
      { handle: 'quorvane-q533c-pro-cooled-color-camera', role: 'Camera' },
      { handle: 'quorvane-hub-mini-wireless-controller', role: 'Controller' }, { handle: 'brackwater-fieldcell-96-wh-power-pack', role: 'Power' },
    ],
  },
  {
    slug: 'backyard-visual', name: 'Backyard visual', goal: 'See Saturn and the Orion Nebula with your own eyes',
    story: 'A big, simple telescope on a base a child can push. No power, no alignment and no app.',
    parts: [
      { handle: 'tarnfield-classic-8in-dobsonian', variant: 'Dual Speed', role: 'Telescope' }, { handle: 'velmora-widefield-68-eyepiece', variant: '16 mm', role: 'Eyepiece' },
      { handle: 'lumenwick-neutral-density-moon-filter', role: 'Moon filter' }, { handle: 'brackwater-red-headlamp', role: 'Red light' },
    ],
  },
  {
    slug: 'planet-video-rig', name: 'Planet video rig', goal: 'Record Jupiter\'s bands and Saturn\'s rings',
    story: 'A powerful telescope and a fast camera that fill the frame with the planets, with nothing else to add.',
    parts: [
      { handle: 'velmora-sc-8-schmidt-cassegrain', variant: 'Standard Coatings', role: 'Telescope' }, { handle: 'drexmoor-eq5-goto-equatorial-mount', role: 'Mount' },
      { handle: 'quorvane-q678c-color-planetary-camera', variant: 'With UV/IR Cut Filter', role: 'Camera' }, { handle: 'brackwater-flexible-dew-shield', variant: '8 in Tube', role: 'Dew shield' },
    ],
  },
  {
    slug: 'mono-narrowband-rig', name: 'Mono narrowband rig', goal: 'Shoot narrowband through a full Moon',
    story: 'The camera records one color of light at a time through very narrow filters, so moonlight and city glow stay out of the picture.',
    parts: [
      { handle: 'velmora-quad-76-f-4-5-petzval-astrograph', role: 'Telescope' }, { handle: 'drexmoor-harmonic-h15', variant: 'Head Only', role: 'Mount' },
      { handle: 'drexmoor-carbon-field-tripod-cf40', role: 'Tripod' }, { handle: 'quorvane-q571m-pro-cooled-mono-camera', role: 'Camera' },
      { handle: 'quorvane-filter-wheel-7-36-mm', role: 'Filter wheel' }, { handle: 'lumenwick-h-alpha-3-nm-narrowband-filter', variant: '36 mm', role: 'Hydrogen filter' },
      { handle: 'lumenwick-oiii-3-nm-narrowband-filter', variant: '36 mm', role: 'Oxygen filter' }, { handle: 'lumenwick-sii-3-nm-narrowband-filter', variant: '36 mm', role: 'Sulfur filter' },
      { handle: 'quorvane-hub-pro-wireless-controller', variant: '256 GB', role: 'Controller' }, { handle: 'brackwater-12-v-ac-power-supply', variant: '10 A', role: 'Power' },
    ],
  },
  {
    slug: 'full-frame-flagship', name: 'Full-frame flagship', goal: 'Fill a full-frame sensor with sharp stars to the corners',
    story: 'Our largest refractor and a full-frame camera, on a mount that carries them at about a third of its limit.',
    parts: [
      { handle: 'velmora-quad-106-f-5-petzval-astrograph', role: 'Telescope' }, { handle: 'drexmoor-eq6-belt-drive-equatorial-mount', role: 'Mount' },
      { handle: 'quorvane-q455c-pro-full-frame-color-camera', role: 'Camera' }, { handle: 'quorvane-hub-pro-wireless-controller', variant: '256 GB', role: 'Controller' },
      { handle: 'brackwater-12-v-ac-power-supply', variant: '10 A', role: 'Power' },
    ],
  },
  {
    slug: 'watch-the-sun', name: 'Watch the Sun', goal: 'Watch flames rise off the edge of the Sun',
    story: 'A dedicated hydrogen-alpha telescope is safe as it comes. Center the Sun once and the mount tracks it. The finder shows a shadow instead of a view, so nobody looks up the tube.',
    parts: [
      { handle: 'osterfell-ha40-hydrogen-alpha-telescope', role: 'Solar telescope' }, { handle: 'drexmoor-az-goto-compact', role: 'Mount' },
      { handle: 'quorvane-q678c-color-planetary-camera', role: 'Camera' }, { handle: 'osterfell-projection-solar-finder', role: 'Solar finder' },
    ],
  },
  // The setups below use real products. They return with the real catalog.
  {
    slug: 'flat-field-aps-c', name: 'Flat-field APS-C rig', goal: 'Photograph deep-sky objects with no spacing to work out',
    story: 'The flattener is inside the Askar 71F, so there is no 55 mm to hit. The AM5N carries it without a counterweight and the ASIAIR runs both the mount and the camera.',
    parts: [
      { handle: 'askar-71f-quadruplet', role: 'Telescope' }, { handle: 'zwo-am5n-tc40-tripod', role: 'Mount' }, { handle: 'zwo-asi2600mc-pro', role: 'Camera' },
      { handle: 'zwo-gen2-magnetic-filter-drawer', variant: 'M42', role: 'Filter drawer' }, { handle: 'optolong-l-extreme-2in-7nm', role: 'Filter' },
      { handle: 'zwo-asiair-plus-256gb', role: 'Controller' }, { handle: 'apertura-5a-ac-adapter-12v', role: 'Power' },
    ],
  },
  {
    slug: 'light-travel-rig', name: 'Light travel rig', goal: 'Carry a deep-sky rig in one bag',
    story: 'A 3.4 lb telescope on a GoTo tracker, with the tripod, pier extension and counterweight already in the kit.',
    parts: [
      { handle: 'william-optics-cat-a-51-wifd', role: 'Telescope' }, { handle: 'sky-watcher-star-adventurer-gti-kit', role: 'Mount' }, { handle: 'zwo-asi533mc-pro', role: 'Camera' },
      { handle: 'zwo-asiair-plus-256gb', role: 'Controller' }, { handle: 'celestron-powertank-lithium-pro', role: 'Power' },
    ],
  },
  {
    slug: 'sun-in-hydrogen-alpha', name: 'Sun in hydrogen-alpha', goal: 'Watch and record prominences in daylight',
    story: 'The SolarQuest mount follows the Sun by itself. Swap the eyepiece for the camera when something erupts.',
    parts: [{ handle: 'sky-watcher-heliostar-76ha', variant: 'With SolarQuest', role: 'Solar telescope and mount' }, { handle: 'zwo-asi678mc', role: 'Camera' }],
  },
]

export interface SetupPart { role: string; item: StoreItem; variant: StoreItem['variants'][number] }
export interface SetupFact { fit: Fit; label: string; value: string; why: string }
export interface Setup extends Omit<SetupDef, 'parts'> { parts: SetupPart[]; total: number; facts: SetupFact[]; canBuy: boolean; spacing: Spacing | null }

/** The picture row already gives the scale. */
const noScale = (why: string) => why.replace(/ [\d.]+″ per pixel\.$/, '')

/** What decides whether these parts work as one rig, each with its numbers. */
export function rigFacts(items: StoreItem[], chosenEyepieces?: number[]): SetupFact[] {
  const get = (k: StoreItem['kind']) => items.find((i) => i.kind === k)
  const scope = get('scope') ?? get('solar-scope')
  const mount = get('mount')
  const cam = get('camera')
  const cor = get('corrector')
  const out: SetupFact[] = []
  if (scope && !mount && hasOwnMount(scope)) out.push({ fit: 'fits', label: 'Mount', value: 'Included', why: scope.x.design === 'dobsonian' ? 'The telescope comes with the base it turns on, so there is no mount to match.' : 'The telescope comes with its own tripod.' })
  if (scope && mount) {
    const v = check(scope, mount)
    const cap = payload(mount)
    if (v) out.push({ fit: v.fit, label: 'Load', value: cap && scope.o.ota_weight_lbs ? `${n(scope.o.ota_weight_lbs)} of ${n(cap)} lb` : 'Not published', why: v.why })
  }
  if (cor && scope) {
    const v = check(cor, scope)
    if (v) out.push({ fit: v.fit, label: 'Field', value: v.fit === 'fits' ? 'Corrected' : 'Mismatch', why: v.why })
  }
  if (cam && scope) {
    const fl = (scope.o.focal_length_mm ?? 0) * (cor?.x.magnification ?? 1)
    const s = sampling(cam, fl)
    const f = field(cam, fl)
    const v = cor ? check(cam, cor) : check(cam, scope)
    const diagOk = v?.fit !== 'no'
    if (s && f) out.push({ fit: diagOk ? 'fits' : 'no', label: 'Picture', value: `${n(f[0])}° × ${n(f[1])}°`, why: diagOk ? `${n(s, 2)}″ of sky per pixel at ${n(fl, 0)} mm.` : v!.why })
    const sp = spacing(items)
    if (sp && sp.gap !== null) {
      const ok = Math.abs(sp.gap) <= 1
      out.push({ fit: ok ? 'fits' : 'needs', label: 'Backfocus', value: `${n(sp.total)} of ${n(sp.target! + sp.glass, 2)} mm`, why: ok ? (sp.gap > 0.05 ? `Shim the last ${n(sp.gap, 2)} mm, or fine-tune on the first night.` : 'On target.') : sp.gap > 0 ? `${n(sp.gap, 2)} mm still to fill.` : `${n(-sp.gap, 2)} mm too long.` })
    } else if (isCooled(cam) && !cor && scope.x.design === 'flat-field') {
      const train = items.filter((i) => ['drawer', 'wheel', 'adapter', 'oag', 'rotator'].includes(i.kind))
      const bridged = train.some((t) => check(t, cam)?.fit === 'fits')
      out.push(v?.fit === 'fits' || bridged
        ? { fit: 'fits', label: 'Backfocus', value: 'Nothing to set', why: 'The field is flat by design. Focus and shoot.' }
        : { fit: v?.fit ?? 'unknown', label: 'Backfocus', value: 'Nothing to set', why: noScale(v?.why ?? '') })
    } else if (isCooled(cam) && !cor && v && v.fit !== 'fits') out.push({ fit: v.fit, label: 'Coupling', value: v.fit === 'no' ? 'Not possible' : 'Part missing', why: noScale(v.why) })
  }
  if (cam && mount) {
    const v = check(cam, mount)
    if (v && isCooled(cam)) out.push({ fit: v.fit, label: 'Tracking', value: v.fit === 'fits' ? 'Equatorial' : 'Not suitable', why: v.why })
  }
  // An eyepiece line that comes in several lengths says nothing until one is chosen.
  const eye = chosenEyepieces ?? items.filter((i) => i.kind === 'eyepiece' && i.variants.length < 2).flatMap((e) => e.x.eyepieces ?? [])
  const fl = scope?.o.focal_length_mm
  const own = scope ? boxEyepieces(scope) : []
  if (scope && fl && (eye.length || own.length)) {
    const powers = (list: number[]) => [...new Set(list.map((e) => Math.round(fl / e)))].sort((a, b) => a - b)
    const top = scope.o.aperture_mm ? scope.o.aperture_mm * 2 : Infinity
    const all = powers([...eye, ...own]).filter((p) => p <= top)
    if (all.length) out.push({ fit: 'fits', label: 'Magnification', value: all.length > 1 ? `${all[0]}× to ${all.at(-1)}×` : `${all[0]}×`, why: `${own.length ? `The box has ${own.length > 1 ? `${own.map((e) => `${n(e)} mm`).join(' and ')} eyepieces` : `one ${n(own[0])} mm eyepiece`}, for ${powers(own).map((p) => `${p}×`).join(' and ')}.` : `At ${n(fl, 0)} mm focal length.`}${eye.length && own.length ? ` The ${eye.map((e) => n(e)).join(' to ')} mm adds ${powers(eye).filter((p) => p <= top).map((p) => `${p}×`).join(' to ')}.` : ''}${top < Infinity ? ` Up to ${top}× is useful at this aperture.` : ''}` })
  }
  if (scope && !cam && scope.x.box?.some((b) => /collimat/i.test(b))) out.push({ fit: 'fits', label: 'Mirror alignment', value: 'Tool included', why: 'The tool for lining up the mirrors is in the box. Check them before the first night out.' })
  const f = get('filter')
  if (cam && f) {
    const v = check(cam, f)
    // The drawer or wheel decides which size to order, not the sensor alone.
    const holder = get('drawer') ?? get('wheel')
    const sizes = f.x.filterSizes?.filter((s) => !holder?.x.filterSizes || holder.x.filterSizes.includes(s))
    const size = sizes && filterFor(sizes, diagonal(cam) ?? Infinity)
    if (v?.fit === 'fits' && holder && !size) out.push({ fit: 'no', label: 'Filter', value: 'Wrong size', why: check(f, holder)?.why ?? 'The holder takes another size.' })
    else if (v) out.push({ fit: v.fit, label: 'Filter', value: v.fit === 'fits' ? 'Covers the sensor' : 'Mismatch', why: v.fit === 'fits' && size && holder ? `Order the ${size} version. It suits the ${holder.kind} and covers the ${n(diagonal(cam)!)} mm sensor.` : v.why })
  }
  if (cam && isCooled(cam)) {
    const p = items.filter((i) => i.kind === 'power')
    const v = p.map((x) => check(cam, x)).find((x) => x !== null)
    out.push(v ? { fit: v.fit, label: 'Power', value: '12 V', why: v.why } : { fit: 'needs', label: 'Power', value: 'None yet', why: 'The camera needs a 12 V supply. None is in the box.' })
  }
  return out
}

export function buildSetups(catalogue: StoreItem[]): Setup[] {
  const by = new Map(catalogue.map((i) => [i.handle, i]))
  return SETUPS.flatMap((d) => {
    const parts = d.parts.flatMap((p): SetupPart[] => {
      const item = by.get(p.handle)
      const variant = item && (p.variant ? item.variants.find((v) => v.title === p.variant) : item.variants[0])
      return item && variant ? [{ role: p.role, item, variant }] : []
    })
    if (parts.length !== d.parts.length) return []
    const items = parts.map((p) => p.item)
    const eyes = parts.filter((p) => p.item.kind === 'eyepiece').flatMap((p) => (/([\d.]+) mm/.exec(p.variant.title) ? [Number(/([\d.]+) mm/.exec(p.variant.title)![1])] : p.item.x.eyepieces ?? []))
    return [{ ...d, parts, total: Math.round(parts.reduce((t, p) => t + p.variant.price, 0) * 100) / 100, facts: rigFacts(items, eyes.length ? eyes : undefined), canBuy: parts.every((p) => p.variant.stock.canBuy), spacing: spacing(items) }]
  })
}

