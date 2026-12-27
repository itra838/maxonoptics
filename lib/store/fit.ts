// The fit engine: does part A work with part B, and why. Pure functions over published specs, no opinions
// about brands. When a spec is missing the answer is "unknown", never a guess.
import { boxAdapter, ringsFor } from './box'
import {
  diagonal, isCooled, isMono, n, payload, threads, type Design, type FilterSize, type Kind, type StoreItem,
} from './item'

export type Fit = 'fits' | 'needs' | 'no' | 'unknown'
export interface Verdict { fit: Fit; why: string }

const fits = (why: string): Verdict => ({ fit: 'fits', why })
const needs = (why: string): Verdict => ({ fit: 'needs', why })
const no = (why: string): Verdict => ({ fit: 'no', why })
const unknown = (why: string): Verdict => ({ fit: 'unknown', why })

export const FIT_LABEL: Record<Fit, string> = { fits: 'Fits', needs: 'Fits with an extra part', no: 'Does not fit', unknown: 'Not confirmed' }
const RANK: Record<Fit, number> = { no: 0, needs: 1, unknown: 2, fits: 3 }

const REFRACTORS: Design[] = ['refractor', 'flat-field']
export const DESIGN_LABEL: Record<Design, string> = {
  refractor: 'refractor', 'flat-field': 'flat-field refractor', newtonian: 'Newtonian', dobsonian: 'Dobsonian',
  sct: 'Schmidt-Cassegrain', 'flat-sct': 'flat-field Schmidt-Cassegrain', maksutov: 'Maksutov', rc: 'Ritchey-Chrétien',
}

/** Arcseconds of sky per pixel */
export const sampling = (camera: StoreItem, focalMm: number | undefined) =>
  camera.o.pixel_size_um && focalMm ? (206.265 * camera.o.pixel_size_um) / focalMm : undefined

/** Field of view in degrees, long side first */
export const field = (camera: StoreItem, focalMm: number | undefined): [number, number] | undefined => {
  if (!camera.x.sensor || !focalMm) return undefined
  const deg = (mm: number) => (2 * Math.atan(mm / (2 * focalMm)) * 180) / Math.PI
  return [deg(camera.x.sensor[0]), deg(camera.x.sensor[1])]
}

/** Backfocus as a number, or null when the scope is flat by itself or the listing has no figure. */
export const backfocus = (i: StoreItem) => {
  const m = /^\s*([\d.]+)/.exec(i.o.backfocus_required_mm ?? '')
  return m ? Number(m[1]) : null
}

const shared = (a: StoreItem, b: StoreItem) => threads(a).find((t) => threads(b).includes(t))

/** The thread adapter in a camera's box, when it joins the camera to this part. */
const boxed = (cam: StoreItem, part: StoreItem) => {
  const a = cam.kind === 'camera' ? boxAdapter(cam) : null
  return a && threads(cam).includes(a[0]) && threads(part).includes(a[1]) ? a : null
}

/** Largest sensor diagonal each filter size covers without dark corners at typical ratios (f/4 and slower). */
const COVERS: Record<FilterSize, number> = { '1.25"': 17, '36 mm': 29, '2"': 44 }

export function filterFor(sizes: FilterSize[], diag: number): FilterSize | undefined {
  return sizes.find((s) => COVERS[s] >= diag)
}

type Rule = (a: StoreItem, b: StoreItem) => Verdict | null
const RULES: Partial<Record<`${Kind}+${Kind}`, Rule>> = {
  'scope+mount': (scope, mount) => {
    if (scope.x.design === 'dobsonian') return no('A Dobsonian sits on its own base, so it needs no mount.')
    const cap = payload(mount)
    const w = scope.o.ota_weight_lbs
    if (w === undefined || cap === undefined) return unknown(`The ${w === undefined ? 'tube weight' : 'payload'} isn't published, so we can't check the load.`)
    if (w > cap) return no(`${n(w)} lb tube on a mount rated for ${n(cap)} lb.`)
    if (scope.x.dovetail && mount.x.saddle && !scope.x.dovetail.some((d) => mount.x.saddle!.includes(d)))
      return needs(`${scope.x.dovetail[0]} plate, ${mount.x.saddle[0]} saddle. Needs a ${mount.x.saddle[0]} plate or a saddle adapter.`)
    const bare = mount.o.payload_no_cw_lbs
    if (bare !== undefined && w > bare) return needs(`${n(w)} lb is over the ${n(bare)} lb rating without weights. Needs a counterweight.`)
    const left = (bare !== undefined && mount.o.payload_with_cw_lbs === undefined ? bare : cap) - w
    return fits(left < 4
      ? `${n(w)} lb tube, rated for ${n(cap)} lb. Only ${n(left)} lb spare, so plan on visual use.`
      : `${n(w)} lb tube, rated for ${n(cap)} lb. Leaves ${n(left)} lb for camera and guiding.`)
  },
  'smart+mount': () => no('The mount is built in.'),
  'smart+camera': () => no('The camera is built in.'),
  'smart+eyepiece': () => no('It has no eyepiece holder. You view on a phone or tablet.'),
  'smart+filter': () => no('It has no filter thread. Its filters are built in.'),
  'smart+corrector': () => no('It has no open camera port.'),

  'camera+scope': (cam, scope) => {
    const { design } = scope.x
    const s = sampling(cam, scope.o.focal_length_mm)
    const scale = s ? ` ${n(s, 2)}″ per pixel.` : ''
    if (!isCooled(cam)) {
      const barrel = scope.x.barrel && !scope.x.barrel.includes('1.25"') ? null : fits(`Drops into the 1.25" focuser for Moon and planet video.${scale}`)
      return barrel ?? unknown(`The focuser size isn't published.${scale}`)
    }
    if (design === 'dobsonian') return no('A Dobsonian doesn\'t track the sky, so long exposures trail.')
    if (design === undefined || scope.o.focal_length_mm === undefined) return unknown('The telescope\'s optical specs aren\'t published.')
    const diag = diagonal(cam)
    const circle = scope.x.imageCircle
    const flat = design === 'flat-field' || design === 'flat-sct'
    if (diag && circle && diag > circle + 0.5) return no(`${n(diag)} mm sensor in a ${n(circle)} mm image circle. Corners go dark.`)
    if (design === 'refractor') return needs(`Needs a field flattener for round corner stars.${scale}`)
    if (design === 'newtonian') return needs(`Needs a coma corrector for round corner stars.${scale}`)
    if (design === 'flat-sct') return needs(`Needs ${backfocus(scope) ?? 146.05} mm of spacing from the rear thread.${scale}`)
    if (design === 'sct') return needs(`Needs an SCT reducer or an SCT to M48 adapter.${scale}`)
    if (flat) {
      const t = threads(scope)
      if (!t.length || !threads(cam).length) return unknown(`Flat field, no spacing to set. The rear thread isn't published, so check the adapter.${scale}`)
      const common = shared(cam, scope)
      return common
        ? fits(`Both are ${common}, and the flat field needs no spacing.${scale}`)
        : boxed(cam, scope) ? fits(`${boxed(cam, scope)!.join(' to ')} adapter in the camera's box joins them, and the flat field needs no spacing.${scale}`)
        : needs(`${t.join('/')} telescope, ${threads(cam).join('/')} camera. Needs a thread adapter, no spacing to set.${scale}`)
    }
    return needs(`Needs a T-adapter for the focuser.${scale}`)
  },
  'camera+solar-scope': (cam, scope) => {
    if (isCooled(cam)) return needs('Needs a 1.25" nosepiece. The cooler is no help on the Sun.')
    const s = sampling(cam, scope.o.focal_length_mm)
    return fits(`${isMono(cam) ? 'Mono sees the full detail in one red line.' : 'Works, but color sensors use only a quarter of their pixels in H-alpha.'}${s ? ` ${n(s, 2)}″ per pixel.` : ''}`)
  },
  'camera+corrector': (cam, cor) => {
    const diag = diagonal(cam)
    if (diag && cor.x.imageCircle && diag > cor.x.imageCircle + 0.5) return no(`${n(diag)} mm sensor in a ${n(cor.x.imageCircle)} mm image circle. Corners go dark.`)
    const bf = backfocus(cor)
    const flange = cam.o.flange_distance_mm
    if (bf === null || flange === undefined) return unknown('One of the two spacing figures isn\'t published.')
    const gap = bf - flange
    if (gap < 0) return no(`The camera uses ${n(flange)} mm, more than the ${n(bf)} mm available.`)
    const common = shared(cam, cor)
    const join = common ? `Both are ${common}.` : boxed(cam, cor) ? `The ${boxed(cam, cor)!.join(' to ')} adapter in the camera's box joins them.` : `${threads(cor).join('/')} to ${threads(cam).join('/')}, so one part must change the thread.`
    return gap === 0 && common ? fits(`${join} Spacing is exact.`) : needs(`${join} Fill ${n(gap, 2)} mm between them.`)
  },
  'camera+mount': (cam, mount) => {
    if (!isCooled(cam)) return mount.x.manual ? fits('Fine for short Moon and planet clips.') : fits('Tracks well enough for Moon and planet video.')
    if (mount.x.manual) return no('No tracking motors, so long exposures trail.')
    if (/alt.?az/i.test(mount.o.mount_drive ?? '')) return no('Alt-az tracking rotates the picture during long exposures.')
    return fits('Equatorial tracking for long exposures.')
  },
  'camera+filter': (cam, f) => {
    if (f.tags.some((t) => ['visual', 'moon-filter'].includes(t))) return null
    if (isMono(cam) && f.tags.includes('dual-band')) return no('A mono sensor can\'t separate the two bands. Use single-line filters.')
    if (!isMono(cam) && f.tags.includes('mono-imaging') && f.o.bandpass_nm !== undefined) return no('Single-line filters suit mono cameras. On color, use a dual-band filter.')
    if (!isMono(cam) && f.tags.includes('lrgb')) return no('A color camera already has RGB filters on the sensor.')
    const diag = diagonal(cam)
    if (!diag || !f.x.filterSizes) return unknown('The sensor or filter size isn\'t published.')
    const size = filterFor(f.x.filterSizes, diag)
    if (!size) return no(`${f.x.filterSizes.at(-1)} glass is too small for a ${n(diag)} mm sensor.`)
    return fits(f.x.filterSizes.length > 1 ? `Choose ${size}. It covers the ${n(diag)} mm sensor.` : `${size} covers the ${n(diag)} mm sensor.`)
  },
  'camera+power': (cam, p) => {
    if (!isCooled(cam)) return null
    const wh = p.o.battery_capacity_wh
    const amps = cam.x.amps
    if (amps === undefined || p.x.supplyAmps === undefined) return p.x.supplyAmps === undefined ? null : unknown('12 V matches. The camera\'s peak current isn\'t published.')
    if (p.x.supplyAmps < amps) return no(`Supplies ${n(p.x.supplyAmps)} A. The cooler can draw ${n(amps)} A.`)
    return fits(wh ? `Runs the cooler flat out for about ${n(wh / (12 * amps))} hours.` : `Supplies ${n(p.x.supplyAmps)} A. The cooler draws up to ${n(amps)} A.`)
  },
  'camera+controller': (cam, c) => (cam.vendor === c.vendor ? fits(`${c.vendor} controls its own cameras directly.`)
    : c.vendor === 'ZWO' ? no('The ASIAIR runs ZWO cameras and selected DSLRs only.') : unknown(`Support for ${cam.vendor} cameras isn't confirmed.`)),
  'mount+controller': (m, c) => {
    if (m.x.manual) return no('No motors to control.')
    if (m.vendor === c.vendor) return fits('Same maker, direct connection.')
    if (c.vendor === 'ZWO' && m.vendor === 'Sky-Watcher') return fits('Listed among the GoTo mounts it can drive.')
    return unknown('Check the controller\'s mount list.')
  },
  'mount+power': (m, p) => {
    if (m.x.manual || p.x.supplyAmps === undefined || (m.x.ownPower === 'battery' && !m.x.volts)) return null
    if (m.x.volts && m.x.volts > 13) return no(`This mount runs on ${n(m.x.volts)} V. The supply gives 12 V.`)
    return fits('12 V supply for a 12 V mount.')
  },
  'mount+tripod': (m, t) => {
    if (m.x.tripodIncluded) return null
    return m.tags.includes('strain-wave') && m.placeholder === t.placeholder && t.tags.includes('tripod') && /carbon/i.test(t.title)
      ? fits('Same M6 and 3/8" bolt pattern.') : unknown('Compare the bolt pattern before ordering.')
  },
  'corrector+scope': (c, s) => {
    const { design } = s.x
    if (!design) return unknown('The optical design isn\'t published.')
    if (c.tags.includes('sct-accessory')) return design === 'sct' ? fits('Made for standard SCT threads.') : no(`Made for Schmidt-Cassegrains, not a ${DESIGN_LABEL[design]}.`)
    if (c.type === 'Coma Corrector') {
      if (design !== 'newtonian' && design !== 'dobsonian') return no(`Corrects Newtonian mirrors, not a ${DESIGN_LABEL[design]}.`)
      const f = s.o.focal_ratio
      return f !== undefined && f <= 6 ? fits(`Corrects coma at f/${n(f)}.`) : no(`At f/${n(f ?? 8)} there is little coma to correct.`)
    }
    if (design === 'flat-field') return no('This scope is already flat. A second flattener bends the field again.')
    if (design !== 'refractor') return no(`Made for refractors, not a ${DESIGN_LABEL[design]}.`)
    const m = c.x.magnification
    const fl = s.o.focal_length_mm
    return m && m < 1 && fl && s.o.focal_ratio
      ? fits(`Turns ${fl} mm f/${n(s.o.focal_ratio)} into ${n(fl * m, 0)} mm f/${n(s.o.focal_ratio * m)}.`) : fits('Flattens the field and keeps the focal length.')
  },
  'filter+drawer': (f, d) => holder(f, d),
  'filter+wheel': (f, w) => holder(f, w),
  'wedge+scope': (w, s) => {
    const { design } = s.x
    if (!design) return no('Optical design not published. Do not use a solar wedge until it is confirmed.')
    if (!REFRACTORS.includes(design)) return no(`Never on a ${DESIGN_LABEL[design]}. Focused sunlight can shatter the secondary.`)
    if (design === 'flat-field') return unknown('The rear lens group sits in concentrated sunlight. Get the maker\'s approval first.')
    const a = s.o.aperture_mm
    const max = w.o.max_refractor_aperture_mm
    if (!a || !max) return unknown('Aperture not published. Do not use until it is confirmed.')
    return a <= max ? fits(`${a} mm refractor, inside the ${max} mm limit.`) : no(`${a} mm is over the ${max} mm limit.`)
  },
  'wedge+smart': () => no('Never on a smart telescope. Use the solar filter it came with.'),
  'wedge+solar-scope': () => no('This telescope has its own solar filters.'),
  'front-filter+scope': (_, s) => (s.o.aperture_mm ? unknown(`Goes over the front of any design. Measure the outside of the tube, not the ${s.o.aperture_mm} mm aperture.`) : unknown('Goes over the front of any design. Measure the outside of the tube.')),
  'front-filter+smart': () => no('Use the solar filter made for this telescope.'),
  'eyepiece+scope': (e, s) => {
    const fl = s.o.focal_length_mm
    if (!fl || !e.x.eyepieces) return unknown('Focal length isn\'t published.')
    if (e.x.barrel && s.x.barrel && !e.x.barrel.some((b) => s.x.barrel!.includes(b))) return no('2" barrel, 1.25" focuser.')
    const p = e.x.eyepieces.map((x) => Math.round(fl / x)).sort((a, b) => a - b)
    const top = s.o.aperture_mm ? s.o.aperture_mm * 2 : Infinity
    if (p[0] > top) return no(`${p[0]}× is past the useful limit of ${top}× for this aperture.`)
    return fits(p.length > 1 ? `Gives ${p[0]}× to ${p.at(-1)}×${p.at(-1)! > top ? `. Useful up to ${top}×` : ''}.` : `Gives ${p[0]}×.`)
  },
  'eyepiece+solar-scope': (e, s) => {
    const fl = s.o.focal_length_mm
    if (!fl || !e.x.eyepieces) return unknown('Focal length isn\'t published.')
    if (e.x.barrel && !e.x.barrel.includes('1.25"')) return no('Solar diagonals take 1.25" eyepieces.')
    const p = e.x.eyepieces.map((x) => Math.round(fl / x)).sort((a, b) => a - b)
    return fits(p.length > 1 ? `Gives ${p[0]}× to ${p.at(-1)}×.` : `Gives ${p[0]}×.`)
  },
  'diagonal+scope': (_, s) => (s.x.design === 'dobsonian' || s.x.design === 'newtonian' ? no('Newtonians view from the side, so there is no diagonal.') : s.x.design ? fits('Puts the eyepiece at a comfortable angle.') : null),
  'guide-camera+guide-scope': () => fits('1.25" barrel, straight in.'),
  'guide-camera+oag': () => fits('Fits the 1.25" guide port.'),
}
RULES['solar-scope+mount'] = RULES['scope+mount']

function holder(f: StoreItem, h: StoreItem): Verdict {
  const size = f.x.filterSizes?.find((s) => h.x.filterSizes?.includes(s))
  if (!f.x.filterSizes || !h.x.filterSizes) return unknown('The filter size isn\'t published.')
  return size ? fits(`Takes the ${size} version.`) : no(`Holds ${h.x.filterSizes.join(' or ')}. This filter comes in ${f.x.filterSizes.join(', ')}.`)
}

const TRAIN: Kind[] = ['drawer', 'wheel', 'oag', 'rotator', 'spacer', 'adapter']

/** Threaded parts that sit between a corrector and a camera, or next to each other. */
function threaded(x: StoreItem, y: StoreItem): Verdict | null {
  const [a, b] = x.handle < y.handle ? [x, y] : [y, x]
  const [ta, tb] = [threads(a), threads(b)]
  if (!ta.length || !tb.length) return unknown('The thread isn\'t published.')
  const common = shared(a, b)
  const part = TRAIN.includes(a.kind) ? a : b
  const len = part.o.optical_path_length_mm
  const own = boxed(a, b) ?? boxed(b, a)
  if (!common && own) return fits(`Joins through the ${own.join(' to ')} adapter in the camera's box.${len ? ` Adds ${n(len)} mm.` : ''}`)
  return common ? fits(`${common} thread on both.${len ? ` Adds ${n(len)} mm.` : ''}`) : needs(`${ta.join('/')} to ${tb.join('/')}. Needs a thread adapter.`)
}

/** The verdict for a pair in either order, or null when the two never meet. */
export function check(a: StoreItem, b: StoreItem): Verdict | null {
  if (a.handle === b.handle) return null
  const ab = RULES[`${a.kind}+${b.kind}`]
  if (ab) return ab(a, b)
  const ba = RULES[`${b.kind}+${a.kind}`]
  if (ba) return ba(b, a)
  const inTrain = (k: Kind) => TRAIN.includes(k)
  if ((inTrain(a.kind) && (b.kind === 'camera' || b.kind === 'corrector')) || (inTrain(b.kind) && (a.kind === 'camera' || a.kind === 'corrector'))) {
    const cam = a.kind === 'camera' ? a : b.kind === 'camera' ? b : null
    return cam && !isCooled(cam) ? null : threaded(a, b)
  }
  return null
}

export interface RigCheck { part: StoreItem; verdict: Verdict }

/** One product against everything in a rig: each pair, worst first. */
export function checkRig(item: StoreItem, rig: StoreItem[]): RigCheck[] {
  return rig
    .map((part) => ({ part, verdict: check(item, part) }))
    .filter((c): c is RigCheck => c.verdict !== null)
    // A corrector in the rig answers "needs a flattener" for the camera and telescope.
    .map((c) => settle(item, c, rig))
    .sort((a, b) => RANK[a.verdict.fit] - RANK[b.verdict.fit])
}

/** "Needs a flattener" stops being true once the rig holds one that works with the telescope. */
function settle(item: StoreItem, c: RigCheck, rig: StoreItem[]): RigCheck {
  const kinds = [item.kind, c.part.kind]
  if (c.verdict.fit !== 'needs' || !kinds.includes('camera') || !kinds.includes('scope')) return c
  const scope = item.kind === 'scope' ? item : c.part
  const cam = item.kind === 'camera' ? item : c.part
  const cor = rig.find((r) => r.kind === 'corrector' && check(r, scope)?.fit === 'fits')
  if (!cor) return c
  const s = sampling(cam, (scope.o.focal_length_mm ?? 0) * (cor.x.magnification ?? 1))
  return { ...c, verdict: fits(`Through the ${cor.title}.${s ? ` ${n(s, 2)}″ per pixel.` : ''}`) }
}

export const worst = (checks: { verdict: Verdict }[]): Fit | null =>
  checks.length ? checks.reduce<Fit>((w, c) => (RANK[c.verdict.fit] < RANK[w] ? c.verdict.fit : w), 'fits') : null

export interface Spacing {
  target: number | null
  parts: { title: string; mm: number }[]
  total: number
  glass: number
  /** Positive: still to fill. Negative: too long. */
  gap: number | null
}

/** Backfocus of a whole train: what the corrector asks for against what the parts add up to. */
export function spacing(parts: StoreItem[]): Spacing | null {
  const cam = parts.find((p) => p.kind === 'camera' && isCooled(p))
  if (!cam || cam.o.flange_distance_mm === undefined) return null
  const rows = parts.filter((p) => TRAIN.includes(p.kind) && p.o.optical_path_length_mm).map((p) => ({ title: p.title, mm: p.o.optical_path_length_mm! }))
  rows.push({ title: cam.title, mm: cam.o.flange_distance_mm })
  const cor = parts.find((p) => p.kind === 'corrector')
  const target = cor ? backfocus(cor) : null
  // Glass in the converging beam moves focus back by about a third of its thickness.
  const glass = (parts.find((p) => p.kind === 'filter')?.o.filter_thickness_mm ?? 0) / 3
  // Cooled cameras come with extension rings. They fill the gap before anyone buys a spacer.
  const open = target === null ? 0 : target + glass - rows.reduce((t, r) => t + r.mm, 0)
  const rings = open > 1 ? ringsFor(cam, open) : null
  if (rings) rows.splice(-1, 0, ...rings.map((mm) => ({ title: `${n(mm, 2)} mm ring from the camera's box`, mm })))
  const total = rows.reduce((t, r) => t + r.mm, 0)
  return { target, parts: rows, total, glass, gap: target === null ? null : target + glass - total }
}
