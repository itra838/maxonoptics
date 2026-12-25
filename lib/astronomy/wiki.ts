// Maps planner target ids to English Wikipedia article titles (redirects resolve the rest).
import { DEEP_SKY, SOLAR_SYSTEM } from './catalog'
import { ASTERISMS, ASTERISM_WIKI, CONSTELLATION_FACTS, starWikiTitles } from './sky-index'

const SOLAR_TITLES: Record<string, string> = {
  moon: 'Moon',
  mercury: 'Mercury (planet)',
  venus: 'Venus',
  mars: 'Mars',
  jupiter: 'Jupiter',
  saturn: 'Saturn',
  uranus: 'Uranus',
  neptune: 'Neptune',
}

/** By catalogue number: the few satellites with an article of their own. */
const SATELLITE_TITLES: Record<string, string> = { '25544': 'International Space Station', '48274': 'Tiangong space station', '20580': 'Hubble Space Telescope' }

/** Objects known by a name of their own, whose catalogue number leads nowhere on Wikipedia. */
const NAMED: Record<string, string> = { 'ESO 56-115': 'Large Magellanic Cloud', 'NGC 292': 'Small Magellanic Cloud' }

/** Candidate Wikipedia titles for a known target id, best first; empty for unknown ids (so the API is not an open proxy). */
export function wikiTitlesFor(id: string): string[] {
  const [kind, key] = id.includes(':') ? id.split(':', 2) : ['', '']
  if (kind === 'star') return /^\d{1,6}$/.test(key) ? starWikiTitles(Number(key)) : []
  if (kind === 'ngc') {
    if (NAMED[key]) return [NAMED[key]]
    // OpenNGC designations; the pattern keeps this from proxying arbitrary titles.
    const m = /^(NGC|IC|B|C|Mel|Cr|UGC|ESO|PGC) (\d{1,6}(?:-\d{1,4})?[A-Z]?)$/.exec(key)
    const sh = /^Sh2-(\d{1,3})$/.exec(key)
    if (sh) return [`Sh 2-${sh[1]}`, `Sharpless ${sh[1]}`]
    if (!m) return []
    const full: Record<string, string> = { B: 'Barnard', C: 'Caldwell', Mel: 'Melotte', Cr: 'Collinder' }
    return [`${full[m[1]] ?? m[1]} ${m[2]}`]
  }
  // Comets and asteroids as JPL names them; the patterns keep this from proxying arbitrary titles.
  if (kind === 'asteroid') return /^\d{1,6} [A-Z][a-z]{1,20}$/.test(key) ? [key] : []
  if (kind === 'comet') return /^(\d{1,3}P\/|[CP]\/\d{4} [A-Z]{1,2}\d{1,3}(-[A-Z])? \()[A-Za-z0-9 -]{2,40}\)?$/.test(key) ? [...new Set([key, key.replace(/-(?=[A-Z])/g, '–')])] : []
  if (kind === 'sat') return SATELLITE_TITLES[key] ? [SATELLITE_TITLES[key]] : []
  if (id === 'sun') return ['Sun']
  if (kind === 'con') {
    const c = CONSTELLATION_FACTS.get(key)
    return c ? [`${c.name} (constellation)`, c.name] : []
  }
  if (kind === 'ast') {
    const a = ASTERISMS.find((x) => x.id === key)
    return a && ASTERISM_WIKI[a.name] ? [ASTERISM_WIKI[a.name]] : []
  }
  if (SOLAR_TITLES[id] && SOLAR_SYSTEM.some((s) => s.id === id)) return [SOLAR_TITLES[id]]
  const o = DEEP_SKY.find((d) => d.id === id)
  if (!o) return []
  const m = /^M(\d+)$/.exec(o.id)
  if (m) return [`Messier ${m[1]}`]
  if (o.id === 'Mizar') return ['Mizar and Alcor']
  return o.name !== o.id ? [o.name, o.id] : [o.id]
}

/** A map, chart, drawing or negative rather than a photo of the object, going by the file's name. */
const NOT_A_PHOTO = /\.svg|\.gif|invert|(^|[_\W])(map|chart|diagram|sketch|annotated|locat\w*|iau)(?=[_\W]|$)/i

/** Objects whose article opens with a photo of another part of the sky. */
const OTHER_PART = new Set(['NGC 6992', 'ngc:NGC 6992', 'ngc:NGC 6995', 'ngc:NGC 6974', 'ngc:NGC 6979', 'ngc:IC 1340'])

/**
 * Whether an article's lead picture shows this very object as a photo. Constellations and star
 * patterns are the exception: for those a map is the right picture.
 */
export function wikiPhotoFits(id: string, file: string, title: string): boolean {
  if (id.startsWith('con:') || id.startsWith('ast:') || id.startsWith('star:')) return true
  let name = file
  try {
    name = decodeURIComponent(file)
  } catch {
    // keep the encoded name
  }
  if (NOT_A_PHOTO.test(name.split('/').pop() ?? '') || OTHER_PART.has(id)) return false
  // A redirect to a neighbour's own article ("NGC 3584" to "NGC 3576") brings the neighbour's photo.
  if (id.startsWith('ngc:') && /^(NGC|IC) \d/.test(title)) return new RegExp(`\\D${id.replace(/^\D+/, '')}(?!\\d)`).test(` ${title}`)
  return true
}

/**
 * Words the article summary must contain to be accepted, so a redirect that lands on an unrelated
 * page (a band, a TV episode) is never shown as the object's description.
 */
export function wikiMustMatch(id: string): RegExp | null {
  if (id.startsWith('star:')) return /\bstars?\b|binary|variable/i
  if (id.startsWith('con:') || id.startsWith('ast:')) return /constellation|asterism/i
  if (id.startsWith('asteroid:')) return /asteroid|minor planet|dwarf planet|planetoid/i
  if (id.startsWith('comet:')) return /comet/i
  if (id.startsWith('ngc:')) return /galax|nebula|cluster|\bstars?\b|remnant|association/i
  return null
}
