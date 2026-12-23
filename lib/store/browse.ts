// Browsing for people who shop by interest, not by spec: who a product is good for, photo tiles for each
// category, a plain line for cards, and similar products. Every rule reads published facts, never a hand-kept list.
import { DESIGN_LABEL } from './fit'
import { diagonal, isCooled, isMono, n, payload, type StoreItem } from './item'
import type { PhotoId } from './photos'

export const GOOD_FOR = ['Beginners', 'Kids and families', 'Moon and planets', 'Galaxies and nebulae', 'Photography', 'Travel', 'Watching the Sun'] as const
export type GoodFor = (typeof GOOD_FOR)[number]

export function goodFor(i: StoreItem): GoodFor[] {
  const { o, x } = i
  const tag = (...t: string[]) => t.some((k) => i.tags.includes(k))
  const out = new Set<GoodFor>()
  const aperture = o.aperture_mm ?? 0
  const photo = tag('astrograph') || x.design === 'flat-field' || x.design === 'rc'

  switch (i.kind) {
    case 'smart':
      for (const g of ['Beginners', 'Kids and families', 'Galaxies and nebulae', 'Photography', 'Travel'] as const) out.add(g)
      break
    case 'scope':
      if (x.design === 'dobsonian' && aperture <= 210) out.add('Beginners')
      if (!photo && x.design !== 'dobsonian' && i.price < 350) out.add('Beginners')
      if (tag('tabletop', 'beginner')) out.add('Kids and families')
      if (x.design === 'dobsonian' || x.design === 'maksutov' || x.design === 'sct' || x.design === 'flat-sct' || (o.focal_ratio ?? 0) >= 7) out.add('Moon and planets')
      if (photo || aperture >= 200) out.add('Galaxies and nebulae')
      if (photo) out.add('Photography')
      if (tag('travel', 'tabletop') || (o.ota_weight_lbs !== undefined && o.ota_weight_lbs <= 5)) out.add('Travel')
      break
    case 'mount':
      if ((/alt.?az/i.test(o.mount_drive ?? '') || tag('alt-az')) && i.price < 600) out.add('Beginners')
      if (!x.manual && !/alt.?az/i.test(o.mount_drive ?? '')) out.add('Photography')
      if (tag('travel', 'star-tracker')) out.add('Travel')
      break
    case 'camera':
      out.add('Photography')
      out.add(isCooled(i) ? 'Galaxies and nebulae' : 'Moon and planets')
      break
    case 'filter':
      if (tag('moon-filter')) { out.add('Beginners'); out.add('Moon and planets') }
      if (tag('nebula-filter', 'narrowband-filter', 'lrgb')) out.add('Galaxies and nebulae')
      if (!tag('visual')) out.add('Photography')
      break
    case 'eyepiece': case 'finder':
      if (i.price < 150) out.add('Beginners')
      break
    case 'barlow': out.add('Moon and planets'); break
    case 'power': if (tag('portable-power')) out.add('Travel'); break
    case 'guide-camera': case 'guide-scope': case 'controller': case 'focuser': case 'corrector': case 'wheel': case 'drawer': case 'oag': case 'rotator': case 'spacer': case 'adapter':
      out.add('Photography')
      break
  }
  if (tag('red-light', 'collimation')) out.add('Beginners')
  if (i.pillar === 'solar') {
    out.add('Watching the Sun')
    if (tag('eclipse', 'solar-binoculars')) { out.add('Beginners'); out.add('Kids and families') }
    if (tag('travel')) out.add('Travel')
  }
  return GOOD_FOR.filter((g) => out.has(g))
}

/** The first sentence of the description, for cards. */
export const firstLine = (text: string) => /^.*?[.!?](?=\s+[A-Z]|\s*$)/.exec(text.trim())?.[0] ?? text.trim()

const FORMAT: [max: number, name: string][] = [[9.9, 'Small sensor'], [17, '1-inch class sensor'], [24, 'Four Thirds sensor'], [30, 'APS-C sensor'], [50, 'Full-frame sensor']]

/** Two or three facts in words a first-time buyer knows. The full list is on the product page. */
export function cardFacts(i: StoreItem): string[] {
  const { o, x } = i
  const lb = (v?: number) => v !== undefined && `${n(v)} lb`
  const list: (string | false | undefined)[] = []
  switch (i.kind) {
    case 'scope': case 'smart': case 'solar-scope':
      list.push(o.aperture_mm !== undefined && `${n(o.aperture_mm / 25.4)} in (${n(o.aperture_mm)} mm) aperture`, lb(o.ota_weight_lbs))
      break
    case 'mount': list.push(payload(i) !== undefined && `Carries ${n(payload(i)!)} lb`, x.manual ? 'Moved by hand' : o.mount_drive && 'Motorized'); break
    case 'camera': {
      const d = diagonal(i)
      list.push(isMono(i) ? 'Mono' : 'Color', d !== undefined && FORMAT.find(([m]) => d <= m)?.[1])
      break
    }
    case 'filter': list.push(!!x.filterSizes?.length && `Sizes: ${x.filterSizes.join(', ')}`); break
    case 'eyepiece': list.push(!!x.eyepieces?.length && (/zoom/i.test(i.title) ? `Zooms ${x.eyepieces.map((e) => n(e)).join(' to ')} mm` : `${x.eyepieces.map((e) => n(e)).join(', ')} mm`)); break
    case 'power': list.push(o.battery_capacity_wh !== undefined && `${n(o.battery_capacity_wh)} Wh battery`); break
    case 'spacer': case 'adapter': list.push(o.optical_path_length_mm !== undefined && `Adds ${n(o.optical_path_length_mm)} mm`); break
  }
  return list.filter((v): v is string => Boolean(v))
}

/** What kind of thing it is, in one or two words. */
export const plainType = (i: StoreItem) => (i.x.design ? `${DESIGN_LABEL[i.x.design][0].toUpperCase()}${DESIGN_LABEL[i.x.design].slice(1)} telescope` : i.kind === 'smart' ? 'Smart telescope' : i.type)

/** Other products of the same kind: shared uses first, then the closest price. */
export function similar(item: StoreItem, all: StoreItem[], max = 4): StoreItem[] {
  const uses = goodFor(item)
  const shared = (i: StoreItem) => goodFor(i).filter((g) => uses.includes(g)).length + Number(i.x.design !== undefined && i.x.design === item.x.design)
  return all
    .filter((i) => i.handle !== item.handle && i.kind === item.kind && i.type === item.type && i.placeholder === item.placeholder && i.stock.canBuy)
    .sort((a, b) => shared(b) - shared(a) || Math.abs(Math.log(a.price / item.price)) - Math.abs(Math.log(b.price / item.price)))
    .slice(0, max)
}

/** One friendly line per category. */
export const INTRO: Record<string, string> = {
  telescopes: 'From a first look at the Moon to a lifetime of deep-sky photos.',
  mounts: 'What holds the telescope steady, and follows the stars if you want it to.',
  astrophotography: 'Cameras and helpers for taking pictures of the night sky.',
  solar: 'Safe ways to watch sunspots, flares and eclipses.',
  accessories: 'Eyepieces, filters, power and the small parts that finish a setup.',
}

export interface Tile { label: string; params: string; photo: PhotoId }
/** Photo tiles at the top of each category. They are filters, so one that finds nothing is dropped. */
export const TILES: Record<string, Tile[]> = {
  telescopes: [
    { label: 'For beginners', params: 'for=beginners', photo: 'dob-tabletop' },
    { label: 'Smart telescopes', params: 'design=smart-telescope', photo: 'smart-telescope' },
    { label: 'Dobsonians', params: 'design=dobsonian', photo: 'dob-classic' },
    { label: 'Refractors', params: 'design=refractor&design=flat-field-refractor', photo: 'refractor-triplet' },
    { label: 'Moon and planets', params: 'for=moon-and-planets', photo: 'maksutov' },
    { label: 'For photography', params: 'for=photography', photo: 'refractor-pier' },
  ],
  mounts: [
    { label: 'Easy to start with', params: 'for=beginners', photo: 'mount-altaz' },
    { label: 'For photography', params: 'for=photography', photo: 'mount-eq-heavy' },
    { label: 'For travel', params: 'for=travel', photo: 'star-tracker' },
    { label: 'No counterweight', params: 'balance=works-without-one', photo: 'mount-harmonic' },
    { label: 'Tripods', params: 'category=tripods', photo: 'tripod-steel' },
  ],
  astrophotography: [
    { label: 'Moon and planet cameras', params: 'category=cameras&for=moon-and-planets', photo: 'camera-square' },
    { label: 'Deep-sky cameras', params: 'category=cameras&for=galaxies-and-nebulae', photo: 'camera-cooled' },
    { label: 'Phone control', params: 'category=controllers', photo: 'mini-computer' },
    { label: 'Guiding', params: 'category=guide-cameras&category=guide-scopes&category=off-axis-guiders', photo: 'guide-scope' },
    { label: 'Flatteners and reducers', params: 'category=flatteners-and-reducers', photo: 'optic-ring' },
    { label: 'Filter wheels', params: 'category=filter-wheels', photo: 'filter-wheel' },
  ],
  solar: [
    { label: 'For families and eclipses', params: 'for=kids-and-families', photo: 'eclipse-viewers' },
    { label: 'Filters for your telescope', params: 'category=front-solar-filters', photo: 'solar-filter' },
    { label: 'Solar telescopes', params: 'category=solar-telescopes', photo: 'solar-telescope' },
    { label: 'Solar wedges', params: 'category=solar-wedges', photo: 'diagonal-prism' },
  ],
  accessories: [
    { label: 'Eyepieces', params: 'category=eyepieces', photo: 'eyepiece-plossl' },
    { label: 'Filters', params: 'category=filters', photo: 'filters-mounted' },
    { label: 'Power', params: 'category=power', photo: 'power-station' },
    { label: 'First-night extras', params: 'for=beginners', photo: 'headlamp' },
    { label: 'Adapters', params: 'category=adapters', photo: 'adapter-ring' },
    { label: 'Spacers', params: 'category=spacers', photo: 'spacers' },
  ],
  all: [
    { label: 'For beginners', params: 'for=beginners', photo: 'dob-tabletop' },
    { label: 'Kids and families', params: 'for=kids-and-families', photo: 'eclipse-viewers' },
    { label: 'Moon and planets', params: 'for=moon-and-planets', photo: 'maksutov' },
    { label: 'Galaxies and nebulae', params: 'for=galaxies-and-nebulae', photo: 'dob-truss' },
    { label: 'Photography', params: 'for=photography', photo: 'camera-cooled' },
    { label: 'Travel', params: 'for=travel', photo: 'refractor-travel' },
  ],
}

/** Plain advice at the foot of each category, for anyone who is not sure yet. */
export const HELP: Record<string, { title: string; text: string; href: string; link: string }> = {
  telescopes: { title: 'Not sure which telescope to get?', text: 'If you want to look with your own eyes, start with a Dobsonian. If you would rather see pictures on your phone, start with a smart telescope. Both work on the first night with nothing else to buy.', href: '/collections/telescopes?for=beginners', link: 'See telescopes for beginners' },
  mounts: { title: 'How strong does the mount need to be?', text: 'Add up the telescope, camera and accessories. For viewing, stay under the figure on the card. For photography, stay near two thirds of it.', href: '/setups', link: 'See setups with the mount already matched' },
  astrophotography: { title: 'New to photographing the sky?', text: 'A complete setup has a telescope, mount, camera and every small part between them, already matched. You can leave out anything you own.', href: '/setups', link: 'See complete setups' },
  solar: { title: 'Looking at the Sun safely', text: 'Never look at the Sun through a telescope, binoculars or finder without a certified solar filter over the front. Eclipse viewers are for your eyes alone.', href: '/setups/watch-the-sun', link: 'See a complete solar setup' },
  accessories: { title: 'Will it fit what you own?', text: 'Every product page lists what a part works with and what it does not. If you add your gear to My rig, each product here also says whether it fits.', href: '/rig', link: 'Add my gear' },
  all: { title: 'Not sure where to start?', text: 'Pick what you want to see or do, and get a full list of parts that work together.', href: '/setups', link: 'See complete setups' },
}
