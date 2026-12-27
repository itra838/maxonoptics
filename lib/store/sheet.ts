// Turns fit verdicts into what a product page shows: Works with / Requires / Does not fit,
// the "Complete your setup" picks, and the fit matrix.
import { hasOwnMount, inTheBox, nextEyepiece, ringsFor } from './box'
import { check, DESIGN_LABEL, filterFor, type Fit, type Verdict } from './fit'
import { diagonal, flags, isCooled, isMono, n, payload, threads, type Kind, type StoreItem } from './item'

export interface Line { text: string; items: { handle: string; title: string }[] }
export interface FitSheet { works: Line[]; requires: Line[]; never: Line[] }

export interface Pick {
  handle: string
  title: string
  variantId: string
  variantTitle: string
  price: number
  canBuy: boolean
  stockLabel: string
  /** Needed for the product to work, or a common addition */
  need: boolean
  why: string
}

const PLURAL: Partial<Record<Kind, string>> = {
  scope: 'Telescopes', smart: 'Smart telescopes', 'solar-scope': 'Solar telescopes', mount: 'Mounts', camera: 'Cameras', corrector: 'Flatteners and reducers',
  filter: 'Filters', wheel: 'Filter wheels', drawer: 'Filter drawers', eyepiece: 'Eyepieces', controller: 'Controllers', power: 'Power',
  oag: 'Off-axis guiders', spacer: 'Spacers', adapter: 'Adapters', wedge: 'Solar wedges', 'guide-scope': 'Guide scopes', 'guide-camera': 'Guide cameras',
  tripod: 'Tripods', rotator: 'Rotators', diagonal: 'Diagonals', 'front-filter': 'Front solar filters',
}
export const kindPlural = (k: Kind) => PLURAL[k] ?? 'Accessories'

const inStock = (i: StoreItem) => (i.stock.mode === 'in_stock' ? 0 : i.stock.canBuy ? 1 : 2)

/** Same data world first (real with real), then in stock, then closest in price. */
const near = (item: StoreItem) => (a: StoreItem, b: StoreItem) =>
  Number(a.placeholder !== item.placeholder) - Number(b.placeholder !== item.placeholder) || inStock(a) - inStock(b)
  || Math.abs(Math.log(a.price / item.price)) - Math.abs(Math.log(b.price / item.price))

const link = (i: StoreItem) => ({ handle: i.handle, title: i.title })

export interface MatrixGroup { kind: Kind; label: string; rows: { item: StoreItem; verdict: Verdict }[]; counts: Record<Fit, number> }

const FIT_ORDER: Fit[] = ['fits', 'needs', 'unknown', 'no']

export function fitMatrix(item: StoreItem, catalogue: StoreItem[], limit = 8): MatrixGroup[] {
  const groups = new Map<Kind, { item: StoreItem; verdict: Verdict }[]>()
  for (const other of catalogue) {
    const verdict = check(item, other)
    if (!verdict) continue
    const list = groups.get(other.kind) ?? []
    list.push({ item: other, verdict })
    groups.set(other.kind, list)
  }
  const order: Kind[] = ['scope', 'solar-scope', 'smart', 'mount', 'camera', 'corrector', 'drawer', 'wheel', 'filter', 'oag', 'spacer', 'adapter', 'rotator', 'controller', 'power', 'tripod', 'eyepiece', 'diagonal', 'wedge', 'front-filter', 'guide-scope', 'guide-camera']
  const cmp = near(item)
  return order.flatMap((kind) => {
    const all = groups.get(kind)
    // A group where nothing can ever fit says more as one "does not fit" line than as a table.
    if (!all || all.every((r) => r.verdict.fit === 'no')) return []
    const counts = { fits: 0, needs: 0, unknown: 0, no: 0 }
    for (const r of all) counts[r.verdict.fit]++
    const sorted = [...all].sort((a, b) => cmp(a.item, b.item))
    // Show each kind of answer, so the table also teaches where the limit is.
    const rows = FIT_ORDER.flatMap((f) => sorted.filter((r) => r.verdict.fit === f).slice(0, f === 'fits' ? limit - 3 : f === 'no' ? 3 : 4))
    return [{ kind, label: kindPlural(kind), rows: rows.slice(0, limit + 2), counts }]
  })
}

const named = (item: StoreItem, catalogue: StoreItem[], kind: Kind, fit: Fit[] = ['fits'], max = 3) =>
  catalogue.filter((c) => c.kind === kind && c.placeholder === item.placeholder && fit.includes(check(item, c)?.fit ?? 'unknown')).sort(near(item)).slice(0, max).map(link)

export function fitSheet(item: StoreItem, catalogue: StoreItem[]): FitSheet {
  const { o, x } = item
  const works: Line[] = []
  const requires: Line[] = []
  const never: Line[] = []
  const w = (text: string, kind?: Kind, fit?: Fit[]) => works.push({ text, items: kind ? named(item, catalogue, kind, fit) : [] })
  const r = (text: string, kind?: Kind, fit?: Fit[]) => requires.push({ text, items: kind ? named(item, catalogue, kind, fit) : [] })
  const no = (text: string, kind?: Kind) => never.push({ text, items: kind ? named(item, catalogue, kind, ['no'], 2) : [] })
  const t = threads(item).join(' or ')

  switch (item.kind) {
    case 'smart':
      w('A phone or tablet over Wi-Fi')
      no('Separate cameras, eyepieces or mounts. All three are built in or replaced by the app.')
      no('A solar wedge or eyepiece solar filter. Use only the front solar filter made for it.')
      break
    case 'scope': {
      const own = x.design === 'dobsonian'
      if (own) {
        w('Eyepieces for viewing by eye', 'eyepiece')
        w('Small uncooled cameras for the Moon and planets', 'camera')
        r('Nothing else. The base it stands on is part of the telescope.')
        no('Cooled cameras. The base doesn\'t track, so long exposures trail.')
        no('An equatorial mount. The tube is built for its own base.')
      } else {
        w(o.ota_weight_lbs ? `Mounts rated for ${n(o.ota_weight_lbs + 4, 0)} lb or more` : 'Mounts, once the tube weight is confirmed', 'mount')
        if (x.design === 'flat-field') w(x.imageCircle ? `Cameras with a sensor up to ${n(x.imageCircle)} mm across` : 'Cooled cameras with no spacing to work out', 'camera', ['fits', 'needs', 'unknown'])
        else if (x.design === 'refractor') w('Refractor flatteners and reducers', 'corrector')
        else if (x.design === 'sct') w('Standard SCT accessories', 'corrector')
        else if (x.design === 'newtonian') w('A coma corrector and cooled camera', 'corrector')
        if (x.design !== 'flat-field') w('Eyepieces for viewing by eye', 'eyepiece')
        if (hasOwnMount(item)) w('The tripod in its box, or any mount with a Vixen saddle')
        else r('A mount. This is the telescope tube only.')
        if (x.design === 'refractor') r('A field flattener for imaging. Without one, corner stars stretch.', 'corrector')
        if (x.design === 'newtonian') r('A coma corrector for imaging.', 'corrector')
        if (x.design === 'flat-field') no('Flatteners and reducers. The field is already flat.', 'corrector')
        if (x.dovetail && !x.dovetail.includes('Vixen')) no('Vixen-only saddles. The plate is Losmandy width.')
        if (o.ota_weight_lbs) no(`Mounts rated under ${n(o.ota_weight_lbs)} lb`, 'mount')
      }
      if (x.design && x.design !== 'refractor') no(x.design === 'flat-field' ? 'Solar wedges, unless the maker approves it for this lens layout' : `Solar wedges. Dangerous on a ${DESIGN_LABEL[x.design]}.`)
      break
    }
    case 'solar-scope':
      w(o.ota_weight_lbs ? `Mounts rated for ${n(o.ota_weight_lbs + 3, 0)} lb or more` : 'Light tracking mounts', 'mount')
      w('Mono cameras for full H-alpha detail, or 1.25" eyepieces', 'camera')
      r('A mount', undefined)
      no('Solar wedges or front solar film. The filters it needs are built in.')
      if (!/lunt ls60mt/i.test(item.title)) no('Night use. It passes one wavelength of sunlight.')
      break
    case 'mount': {
      const cap = payload(item)
      if (cap) w(`Telescopes up to ${n(cap)} lb${o.payload_no_cw_lbs && o.payload_with_cw_lbs ? `, or ${n(o.payload_no_cw_lbs)} lb without a counterweight` : ''}`, 'scope')
      if (x.saddle) w(`${x.saddle.join(' and ')} dovetail plates`)
      if (x.manual) w('Viewing by eye')
      if (x.tripodIncluded === false && !x.manual) r('A tripod or pier. None is included.', 'tripod')
      if (x.ownPower === 'battery') w('Its own battery. Nothing to buy for power.')
      else if (x.ownPower === 'aa') w('Eight AA batteries or a 12 V supply', 'power')
      else if (x.ownPower === 'supply') w('The power supply in its box')
      else if (!x.manual) r(x.volts && x.volts > 13 ? `A ${n(x.volts)} V supply` : 'A 12 V power source in the field', x.volts && x.volts > 13 ? undefined : 'power')
      if (o.payload_no_cw_lbs && o.payload_with_cw_lbs) r(`A counterweight above ${n(o.payload_no_cw_lbs)} lb`)
      if (cap) no(`Tubes heavier than ${n(cap)} lb`, 'scope')
      if (x.saddle?.length === 1) no(`${x.saddle[0] === 'Vixen' ? 'Losmandy' : 'Vixen'} plates without a saddle adapter`)
      if (/alt.?az/i.test(o.mount_drive ?? '')) no('Long exposures. Alt-az tracking slowly rotates the picture.')
      if (x.manual) no('Long exposures. There is no tracking.')
      break
    }
    case 'camera': case 'guide-camera': {
      const diag = diagonal(item)
      if (item.kind === 'guide-camera') {
        w('Guide scopes and off-axis guiders with a 1.25" port', 'guide-scope')
        no('Use as a main deep-sky camera. It has no cooling.')
        break
      }
      if (!isCooled(item)) {
        w('Any telescope with a 1.25" focuser', 'scope')
        w('Solar telescopes', 'solar-scope')
        if (isMono(item)) no('One-shot color. Color needs filters and separate exposures.')
        no('Smart telescopes. Their camera is built in.')
        break
      }
      w('Flat-field refractors, with no spacing to work out', 'scope', ['fits'])
      w('Other telescopes through a flattener, reducer or coma corrector', 'corrector', ['fits', 'needs'])
      if (diag) w(`Filters: ${filterFor(['1.25"', '36 mm', '2"'], diag) ?? 'larger than 2"'} or larger for this ${n(diag)} mm sensor`)
      r('12 V power. The supply isn\'t in the box.', 'power')
      if (o.flange_distance_mm) r(`${n(55 - o.flange_distance_mm, 2)} mm of spacing to reach the usual 55 mm behind a flattener`)
      if (isMono(item)) r('Filters. A mono sensor records brightness only.', 'wheel')
      no('Dobsonians. Without tracking, long exposures trail.')
      no(isMono(item) ? 'Dual-band filters. Use single-line filters instead.' : 'Single-line H-alpha, OIII or SII filters. Use a dual-band filter instead.', 'filter')
      if (diag && diag > 17) no(`1.25" filters. They shade the corners of this sensor.`)
      break
    }
    case 'corrector':
      w(item.tags.includes('sct-accessory') ? 'Standard Schmidt-Cassegrains' : item.type === 'Coma Corrector' ? 'Newtonians at f/6 and faster' : 'Refractors with a doublet or triplet lens', 'scope')
      if (x.imageCircle) w(`Sensors up to ${n(x.imageCircle)} mm across`, 'camera', ['fits', 'needs'])
      if (o.backfocus_required_mm) r(`Exactly ${o.backfocus_required_mm} mm from its rear shoulder to the sensor`)
      if (x.connection) r(`A telescope that takes ${x.connection}`)
      no(item.tags.includes('sct-accessory') ? 'Flat-field Schmidt-Cassegrains and refractors' : 'Flat-field and Petzval refractors. They are flat already.', 'scope')
      break
    case 'filter': {
      const single = item.tags.includes('mono-imaging')
      const visual = item.tags.includes('visual')
      if (visual) { w('Any 1.25" or 2" eyepiece with filter threads'); no('Solar viewing. This is not a solar filter.'); break }
      if (item.tags.includes('continuum')) { w('Solar wedges and front solar filters', undefined); r('A certified solar filter or wedge in front of it'); no('Use on its own. It does not make the Sun safe to view.'); break }
      w(single ? 'Mono cameras' : item.tags.includes('dual-band') ? 'Color cameras' : 'Color and mono cameras', 'camera')
      w('Filter drawers and wheels that take its size', single ? 'wheel' : 'drawer')
      r(`A filter drawer or wheel${x.filterSizes ? ` for ${x.filterSizes.join(', ')}` : ''}`)
      no(single ? 'Color cameras. Most of their pixels go dark.' : item.tags.includes('dual-band') ? 'Mono cameras. They can\'t tell the two bands apart.' : 'Solar viewing. This is not a solar filter.', single || item.tags.includes('dual-band') ? 'camera' : undefined)
      if (item.tags.includes('narrowband-filter')) no('Galaxies and star clusters. It blocks most of their light.')
      break
    }
    case 'wheel': case 'drawer':
      if (x.filterSizes) w(`${x.filterSizes.join(' and ')} filters`, 'filter')
      if (t) w(`${t} cameras and correctors`, 'camera')
      if (o.optical_path_length_mm) r(`${n(o.optical_path_length_mm)} mm of your backfocus`)
      if (x.filterSizes && !x.filterSizes.includes('2"')) no('2" filters', 'filter')
      if (x.filterSizes?.length === 1 && x.filterSizes[0] === '2"') no('1.25" filters without a step ring')
      break
    case 'spacer': case 'adapter': case 'oag': case 'rotator':
      if (t) w(item.kind === 'adapter' && threads(item).length > 1 ? `Joining ${threads(item).join(' to ')}` : `${t} threads`, 'camera')
      if (o.optical_path_length_mm) r(`${n(o.optical_path_length_mm)} mm of your backfocus`)
      if (item.kind === 'oag') r('A guide camera', 'guide-camera')
      if (t) no(`Other threads without an adapter`)
      break
    case 'wedge':
      w(`Refractors up to ${n(o.max_refractor_aperture_mm ?? 0, 0)} mm aperture`, 'scope')
      no('Newtonians, Dobsonians, Maksutovs, Schmidt-Cassegrains or smart telescopes. Focused sunlight can shatter a mirror and blind you.')
      no('Any refractor over the aperture limit', 'scope')
      break
    case 'front-filter':
      w('Every telescope design. It goes over the front, before any lens or mirror.')
      r('The outside diameter of your tube, measured in inches')
      no('Behind an eyepiece or inside a diagonal. Never use it there.')
      break
    case 'eyepiece':
      w('Telescopes for viewing by eye', 'scope')
      no('Smart telescopes. They have no eyepiece holder.')
      break
    case 'power':
      if (x.supplyAmps) w(`12 V gear drawing up to ${n(x.supplyAmps)} A in total`, 'camera')
      if (o.battery_capacity_wh) w(`About ${n(o.battery_capacity_wh / 36)} hours of a 36 W cooled camera at full power`)
      if (o.battery_capacity_wh && o.battery_capacity_wh > 100) no(`Checked bags. Airlines also ask for approval above 100 Wh${o.battery_capacity_wh > 160 ? ', and refuse batteries above 160 Wh' : ''}.`)
      no('24 V mounts')
      break
    case 'controller':
      w(item.vendor === 'ZWO' ? 'ZWO cameras and selected Canon, Nikon and Sony cameras' : `${item.vendor} cameras`, 'camera')
      w('GoTo mounts', 'mount')
      r('12 V power', 'power')
      no(item.vendor === 'ZWO' ? 'Astronomy cameras from other makers' : 'Mounts without motors', item.vendor === 'ZWO' ? undefined : 'mount')
      break
    case 'tripod':
      w('Mounts with the same bolt pattern', 'mount')
      no('Mounts with a different bolt pattern. Compare before ordering.')
      break
    case 'guide-scope':
      w('Guide cameras with a 1.25" barrel', 'guide-camera')
      r('A finder shoe or guide rings on the main telescope')
      break
    case 'diagonal':
      w('Refractors, Maksutovs and Schmidt-Cassegrains', 'scope')
      no('Newtonians and Dobsonians. They view from the side.')
      break
  }
  return { works, requires, never }
}

/** A sentence for safety-critical products, shown above everything else. */
export function warning(item: StoreItem): string | null {
  const f = flags(item)
  if (f.refractorsOnly) return `Refractors only, up to ${f.refractorsOnly.maxApertureMm} mm. Never use it on a reflector, Maksutov or Schmidt-Cassegrain.`
  if (item.kind === 'front-filter') return 'Never look at the Sun through a telescope without a certified solar filter over the front. Inspect it before every use.'
  return null
}

function toPick(i: StoreItem, need: boolean, why: string, variant = (i.variants.find((v) => v.stock.canBuy) ?? i.variants[0])): Pick {
  return { handle: i.handle, title: i.title, variantId: variant.id, variantTitle: variant.title, price: variant.price, canBuy: variant.stock.canBuy, stockLabel: variant.stock.label, need, why }
}

/** Up to two spacers of one thread that come closest to a length without going over. */
export function spacersFor(mm: number, thread: string, catalogue: StoreItem[]): { items: StoreItem[]; left: number } {
  const all = catalogue.filter((c) => c.kind === 'spacer' && c.o.optical_path_length_mm && threads(c).includes(thread) && c.stock.canBuy)
  let best: { items: StoreItem[]; left: number } = { items: [], left: mm }
  const consider = (items: StoreItem[]) => {
    const left = mm - items.reduce((s, i) => s + i.o.optical_path_length_mm!, 0)
    if (left > -0.01 && left < best.left - 0.01) best = { items, left: Math.max(0, left) }
  }
  all.forEach((a, i) => { consider([a]); all.slice(i + 1).forEach((b) => consider([a, b])) })
  return best
}

export function completeSetup(item: StoreItem, catalogue: StoreItem[]): Pick[] {
  const pool = catalogue.filter((c) => c.handle !== item.handle && c.placeholder === item.placeholder)
  const cmp = near(item)
  const out: Pick[] = []
  const find = (kind: Kind, test: (c: StoreItem) => boolean = () => true) => pool.filter((c) => c.kind === kind && c.stock.canBuy && test(c)).sort(cmp)[0]
  const add = (c: StoreItem | undefined, need: boolean, why: string, variant?: (v: { title: string }) => boolean) => {
    if (!c || inTheBox(item, c) || out.some((p) => p.handle === c.handle)) return
    const v = variant && c.variants.find((x) => variant(x) && x.stock.canBuy)
    // A part that comes in sizes is left out when none of them fits.
    if (variant && !v && c.variants.length > 1) return
    out.push(toPick(c, need, why, v || undefined))
  }
  const good = (c: StoreItem) => check(item, c)?.fit === 'fits'
  const tag = (t: string) => (c: StoreItem) => c.tags.includes(t)
  /** An eyepiece that adds something to the ones in the box. */
  const eyepiece = (why: string) => {
    const wide = item.x.barrel?.includes('2"')
    const mm = (v: { title: string }) => (!wide && /\(2"\)/.test(v.title) ? NaN : Number(/([\d.]+) mm/.exec(v.title)?.[1]))
    const lengths = (c: StoreItem) => c.variants.filter((v) => v.stock.canBuy).map(mm).filter((v) => v > 0)
    const own = item.x.box?.some((b) => /eyepiece/i.test(b))
    if (!own) return add(find('eyepiece', good), false, why)
    const c = find('eyepiece', (e) => good(e) && nextEyepiece(item, lengths(e)) !== null)
    const next = c && nextEyepiece(item, lengths(c))
    if (c && next) add(c, false, next.why, (v) => mm(v) === next.mm)
  }
  const ac = (amps: number) => find('power', (c) => c.tags.includes('power-supply') && (c.x.supplyAmps ?? 0) >= amps)

  if (item.kind === 'camera' && isCooled(item)) {
    add(ac(item.x.amps ?? 3), true, 'The camera ships without a 12 V supply.')
    const diag = diagonal(item) ?? 0
    const holderKind: Kind = isMono(item) ? 'wheel' : 'drawer'
    const holder = find(holderKind, (c) => good(c) && Boolean(filterFor(c.x.filterSizes ?? [], diag)))
    const size = holder && filterFor(holder.x.filterSizes ?? [], diag)
    add(holder, isMono(item), isMono(item) ? 'Swaps filters between exposures without touching the rig.' : 'Holds a filter where you can change it in the dark.')
    const filter = find('filter', (c) => good(c) && c.tags.includes(isMono(item) ? 'lrgb' : 'dual-band') && (!size || Boolean(c.x.filterSizes?.includes(size))))
    add(filter, isMono(item), isMono(item) ? 'Color from a mono sensor needs red, green and blue filters.' : 'Brings out nebulae under city skies.', size ? (v) => v.title.startsWith(size) : undefined)
    const len = holder?.o.optical_path_length_mm
    if (len && item.o.flange_distance_mm) {
      const gap = 55 - item.o.flange_distance_mm - len
      const thread = threads(item).find((t) => threads(holder).includes(t))
      // The rings in the camera's own box come first.
      const own = ringsFor(item, gap)
      const left = own ? gap - own.reduce((t, v) => t + v, 0) : gap
      if (thread && gap > 0 && left > 1) {
        const s = spacersFor(gap, thread, pool)
        if (s.items.length && s.left <= 1) for (const sp of s.items) add(sp, true, `Makes ${n(55 - s.left)} mm with the camera and ${holder.kind === 'wheel' ? 'wheel' : 'drawer'}${s.left > 0.05 ? `. Shim the last ${n(s.left)} mm` : ', the usual backfocus'}.`)
      }
    }
  } else if (item.kind === 'camera') {
    if (item.tags.includes('solar-imaging')) add(find('solar-scope', good), false, 'Shows the surface detail this sensor is made for.')
    else {
      add(find('barlow'), false, 'Enlarges the planets to suit small pixels.')
      add(find('filter', tag('uv-ir-cut')), false, 'Sharper color on lenses and corrector plates.')
    }
  } else if (item.kind === 'scope') {
    const d = item.x.design
    if (d === 'dobsonian') {
      add(find('accessory', tag('collimation')), false, 'Lines the mirrors up in two minutes, day or night.')
      eyepiece('A wide field for finding things, more power for planets.')
      add(find('filter', tag('moon-filter')), false, 'The full Moon is uncomfortably bright at this aperture.')
      add(find('finder'), false, 'Points the scope with both eyes open.')
    } else {
      add(find('mount', (c) => good(c) && (payload(c) ?? 0) >= (item.o.ota_weight_lbs ?? 0) + 6 && !c.x.manual && Boolean(c.x.saddle) && (!item.tags.includes('astrograph') || !/alt.?az/i.test(c.o.mount_drive ?? ''))), true, `Carries this ${item.o.ota_weight_lbs ? `${n(item.o.ota_weight_lbs)} lb ` : ''}tube with room for a camera.`)
      if (d === 'refractor' || d === 'sct' || d === 'newtonian') add(pool.filter((c) => c.kind === 'corrector' && c.stock.canBuy && good(c)).sort((a, b) => a.price - b.price)[0], item.tags.includes('astrograph'), 'For imaging. Keeps stars round to the corners of the picture.')
      if (d === 'flat-field') add(find('camera', (c) => isCooled(c) && ['fits', 'needs', 'unknown'].includes(check(c, item)?.fit ?? 'no')), false, 'Sits behind the flat field with no spacing to work out.')
      if (!item.tags.includes('astrograph')) { add(find('diagonal', good), false, 'Brings the eyepiece to a comfortable angle.'); eyepiece('A first set of magnifications.') }
      const inches = (item.o.aperture_mm ?? 0) / 25.4
      add(find('accessory', tag('bahtinov')), false, 'Gives exact focus in under a minute.', (v) => { const m = /(\d+)–(\d+)/.exec(v.title); return Boolean(m && (item.o.aperture_mm ?? 0) >= Number(m[1]) && (item.o.aperture_mm ?? 0) <= Number(m[2])) })
      add(find('dew', tag('dew-heater')), false, 'Stops dew ending the night early.', (v) => { const m = /(\d+)(?:–(\d+))? in/.exec(v.title); return Boolean(m && inches <= Number(m[2] ?? m[1])) })
    }
  } else if (item.kind === 'solar-scope') {
    add(find('mount', (c) => good(c) && !c.x.manual), true, 'Follows the Sun so you can look instead of nudge.')
    add(find('camera', (c) => c.tags.includes('solar-imaging')), false, 'A mono sensor records every detail in one red line.')
    add(find('solar-other', tag('solar-finder')), false, 'Points at the Sun without looking at it.')
  } else if (item.kind === 'mount' && !item.x.manual) {
    if (item.x.tripodIncluded === false) add(find('tripod', (c) => check(item, c)?.fit === 'fits') ?? undefined, true, 'The head is sold without legs.')
    if (!(item.x.volts && item.x.volts > 13)) add(ac(5), item.x.ownPower !== 'aa', item.x.ownPower === 'aa' ? 'Saves the AA batteries when there is an outlet nearby.' : 'Runs the mount from a wall outlet.')
    if (item.x.ownPower !== 'battery') add(find('power', (c) => c.tags.includes('portable-power') && good(c)), false, 'Runs the mount away from home.')
    if (item.tags.includes('strain-wave')) add(find('mount-part', tag('pier-extension')), false, 'Stops long tubes hitting the tripod legs overhead.')
  } else if (item.kind === 'corrector') {
    const cam = find('camera', (c) => isCooled(c) && ['needs', 'fits'].includes(check(c, item)?.fit ?? 'no'))
    add(cam, false, 'Matches the thread and image circle.')
    add(find('adapter', tag('t-ring')), false, 'Uses a DSLR you already own.')
    add(find('spacer', (c) => /set/i.test(c.title)), false, 'Sets the exact distance to the sensor.')
  } else if (item.kind === 'filter' && !item.tags.includes('visual')) {
    add(find(item.tags.includes('mono-imaging') ? 'wheel' : 'drawer', good), true, 'Holds the filter in front of the sensor.')
  } else if (item.kind === 'guide-scope' || item.kind === 'oag') {
    add(find('guide-camera'), true, 'Watches the guide star.')
  } else if (item.kind === 'guide-camera') {
    add(find('guide-scope'), false, 'Gives the guide camera its own view of the sky.')
  } else if (item.kind === 'smart') {
    add(find('power', (c) => c.tags.includes('portable-power') && (c.o.battery_capacity_wh ?? 0) <= 100), false, 'Extends a session past the built-in battery.')
    add(find('accessory', tag('case')), false, 'Protects it in the car.')
  } else if (item.kind === 'wedge') {
    add(find('filter', tag('continuum')), false, 'Sharpens granulation and sunspots.')
    add(find('solar-other', tag('solar-finder')), false, 'Points at the Sun without looking at it.')
  } else if (item.kind === 'controller') {
    add(ac(5), true, 'The controller ships without a supply.')
    add(find('guide-camera'), false, 'Lets the controller guide the mount.')
  }
  return out.slice(0, 5)
}
