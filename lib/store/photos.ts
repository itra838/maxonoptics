// Stand-in photos for the invented products. Each one shows the same kind of thing, never the exact product, and the
// product page says so. Every one has a photo; where the closest
// match is only loosely related, LOOSE makes the page say what the photo shows instead. Sources and licences: data/store/photo-credits.json,
// shown on /help/photos.
import data from '@/data/store/photos.json'
import type { Kind, StoreItem } from './item'

export type PhotoId = keyof typeof data
export interface Photo { url: string; small: string; alt: string; width: number; height: number; loose?: boolean }
export const PHOTO_IDS = Object.keys(data) as PhotoId[]

export const photo = (id: PhotoId): Photo => {
  const { alt, width, height } = data[id]
  return { url: `/photos/${id}.webp`, small: `/photos/${id}-s.webp`, alt, width, height }
}

/** First match wins, tested against the handle. */
const BY_HANDLE: [RegExp, PhotoId][] = [
  [/scout-35/, 'smart-telescope-small'], [/smart-telescope/, 'smart-telescope'], [/pocket-tracker/, 'star-tracker'], [/tracker/, 'star-tracker-side'],
  [/harmonic/, 'mount-harmonic'], [/pier-extension/, 'mount-observatory'],
  [/projection-solar-finder/, 'solar-finder'], [/right-angle-finder/, 'finder-scope'], [/red-dot-finder/, 'finder-reflex'],
  [/herschel-wedge/, 'diagonal-prism'], [/solar-continuum/, 'filter-coated'], [/hydrogen-alpha-eyepiece-filter|calcium-k/, 'solar-telescope-large'],
  [/guide-camera/, 'camera-guide'], [/q678c|q432m/, 'camera-square'], [/planetary-camera/, 'camera-block'],
  [/off-axis-guider/, 'guide-scope'], [/hub-pro/, 'mini-computer'], [/hub-mini/, 'mini-computer-front'], [/autofocus-motor/, 'stepper-motor'],
  [/full-frame-reducer/, 'optic-ring'], [/sct-reducer/, 'optic-large'], [/reducer-flattener/, 'optic-side'], [/field-flattener/, 'optic-dark'], [/coma-corrector/, 'optic-ring'],
  [/filter-drawer|filter-tray/, 'filters-set'], [/shims/, 'adapter-ring'], [/camera-rotator/, 't-ring-black'], [/tilt-adjuster/, 't-ring-f'],
  [/panorama/, 'eyepiece-case'], [/zoom-eyepiece/, 'eyepiece-wide'], [/laser-collimator/, 'laser-collimator'], [/bahtinov/, 'front-mask'],
  [/96-wh/, 'power-station'], [/usb-hub/, 'usb-hub'], [/dew-heater/, 'heating-pad'], [/dew-controller/, 'power-supply'], [/dew-shield/, 'lens-shade'],
  [/headlamp/, 'headlamp'], [/telescope-case/, 'gear-bag'], [/cleaning-kit/, 'cleaning-kit'],
  [/tabletop/, 'dob-tabletop'], [/classic-.*dobsonian/, 'dob-classic'], [/truss-12/, 'dob-truss'], [/truss-16/, 'dob-truss-large'],
  [/carbon-newtonian/, 'newtonian-black'], [/newtonian/, 'newtonian'],
  [/starter-80/, 'refractor-starter'], [/meridian-102/, 'refractor-black'], [/ved-72/, 'refractor-travel'], [/ved-80/, 'refractor-tube-out'],
  [/vt-80|quad-55|quad-76/, 'refractor-tube'], [/vt-102/, 'refractor-triplet'], [/vt-130|quad-106/, 'refractor-pier'],
  [/mak-180/, 'maksutov-large'], [/mak-/, 'maksutov'], [/sc-8-/, 'sct'], [/sc-9-25/, 'sct-night'], [/ritchey/, 'ritchey-chretien'],
  [/az-5-/, 'mount-altaz'], [/az-goto/, 'mount-goto'], [/eq3-/, 'mount-eq-manual'], [/eq5-/, 'mount-eq-silver'], [/eq6-/, 'mount-eq-heavy'], [/eq8-/, 'mount-observatory'],
  [/carbon-field-tripod/, 'tripod'], [/steel-tripod/, 'tripod-steel'], [/counterweight/, 'counterweight'],
  [/solar-film|front-mount-solar/, 'solar-filter'], [/eclipse-viewers/, 'eclipse-viewers'], [/solar-binoculars/, 'binoculars'],
  [/ha[46]0-/, 'solar-telescope'], [/ha(80|100)-/, 'solar-telescope-large'],
  [/lrgb/, 'filters-mounted'], [/uv-ir-cut-filter/, 'filters-set'], [/moon-filter/, 'filter-dark'], [/oiii/, 'filter-blue'],
  [/duoband/, 'filter-dichroic'], [/lumenwick-/, 'filter-coated'],
  [/m48-spacer-set/, 'spacers'], [/m42-spacer/, 'spacers-three'], [/m54-spacer/, 'spacers-loose'], [/spacer/, 'spacers'],
  [/t-ring-for-canon/, 't-ring-steel'], [/t-ring-for-nikon/, 't-ring-f'], [/t-ring/, 't-ring-black'], [/-to-m\d+-adapter/, 'adapter-ring'],
  [/pl-ssl/, 'eyepiece-plossl'], [/widefield/, 'eyepiece-wide'], [/ultrawide/, 'eyepiece-case'], [/barlow/, 'barlow'], [/star-diagonal/, 'diagonal'],
  [/ac-power-supply/, 'power-supply'], [/power-station/, 'power-station'],
]
/** The photo shows related gear, not this type of product. */
const LOOSE = /pier-extension|herschel-wedge|hydrogen-alpha-eyepiece-filter|calcium-k|off-axis-guider|hub-(pro|mini)|autofocus-motor|reducer|flattener|coma-corrector|filter-drawer|filter-tray|shims|camera-rotator|tilt-adjuster|bahtinov|dew-/
const BY_KIND: Partial<Record<Kind, PhotoId>> = { wheel: 'filter-wheel', 'guide-scope': 'guide-scope' }

export function photoFor(i: Pick<StoreItem, 'handle' | 'kind' | 'tags' | 'placeholder'>): Photo | null {
  if (!i.placeholder) return null
  const id = BY_HANDLE.find(([re]) => re.test(i.handle))?.[1] ?? (i.tags.includes('cooled-camera') ? 'camera-cooled' : BY_KIND[i.kind])
  return id ? { ...photo(id), ...(LOOSE.test(i.handle) && { loose: true }) } : null
}

export const SETUP_PHOTO: Record<string, PhotoId> = {
  'city-nebula-rig': 'rig-city', 'first-deep-sky-rig': 'rig-first', 'fly-with-it-rig': 'rig-travel', 'backyard-visual': 'dob-classic',
  'planet-video-rig': 'sct-night', 'mono-narrowband-rig': 'rig-mono', 'full-frame-flagship': 'refractor-pier', 'watch-the-sun': 'solar-telescope',
}

export const PILLAR_PHOTO: Record<string, PhotoId> = {
  telescopes: 'dob-truss-large', mounts: 'mount-eq-heavy', astrophotography: 'rig-travel', solar: 'solar-telescope', accessories: 'spacers-three',
}
