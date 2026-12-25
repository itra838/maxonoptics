// Session planning for one target: the next 30 nights (dark, Moon-free time with the target high
// enough), how far the Moon is from it, and plain observing and imaging recipes from its type and
// size, the user's gear and the sky. Rules of thumb are named as such in the copy; numbers are
// computed, never guessed.
import { Body, Equator, Illumination, type Observer } from 'astronomy-engine'
import { bodyAltAz, eqjToHorMatrix, fixedAltAz } from './ephemeris'
import type { OpticsReadout } from './optics'
import type { Hardware, TargetType } from './types'
import type { AltitudeFn, ClearFn } from './visibility'

const D = Math.PI / 180

export interface NightSummary {
  /** local noon that starts this night */
  noon: Date
  /** hours in astronomical darkness with the target at or above minAlt */
  darkHours: number
  /** of those, hours with the Moon below the horizon */
  moonFreeHours: number
  /** Moon's lit fraction at local midnight */
  moonIllum: number
}

/**
 * Summarise the next `nights` nights from `firstNoon` (a local noon), sampling every 15 minutes.
 * `sunLimit` is how far down the Sun has to be: full darkness, or less for planets.
 * The Moon counts as no trouble when it is below the horizon or less than 10% lit.
 */
export function upcomingNights(alt: AltitudeFn, obs: Observer, firstNoon: Date, nights = 30, minAlt = 30, clear?: ClearFn, sunLimit = -18): NightSummary[] {
  const out: NightSummary[] = []
  const step = 15 * 60000
  for (let n = 0; n < nights; n++) {
    const noon = new Date(firstNoon.getTime() + n * 86400000)
    let dark = 0
    let free = 0
    const illum = Illumination(Body.Moon, new Date(noon.getTime() + 12 * 3600000)).phase_fraction
    for (let t = noon.getTime() + 4 * 3600000; t < noon.getTime() + 20 * 3600000; t += step) {
      const d = new Date(t)
      if (bodyAltAz('Sun', d, obs).alt > sunLimit) continue
      if (alt(d) < minAlt || (clear && !clear(d))) continue
      dark += 0.25
      if (illum < 0.1 || bodyAltAz('Moon', d, obs).alt < 0) free += 0.25
    }
    out.push({ noon, darkHours: dark, moonFreeHours: free, moonIllum: illum })
  }
  return out
}

/** Angle between the Moon and a fixed RA/Dec (hours, degrees) at `date`. */
export function moonSeparation(raH: number, decDeg: number, date: Date, obs: Observer): { sep: number; alt: number; illum: number } {
  const m = Equator(Body.Moon, date, obs, false, true)
  const a1 = raH * 15 * D
  const a2 = m.ra * 15 * D
  const d1 = decDeg * D
  const d2 = m.dec * D
  const sep = Math.acos(Math.min(1, Math.sin(d1) * Math.sin(d2) + Math.cos(d1) * Math.cos(d2) * Math.cos(a1 - a2))) / D
  const alt = fixedAltAz(m.ra, m.dec, eqjToHorMatrix(date, obs)).alt
  return { sep, alt, illum: Illumination(Body.Moon, date).phase_fraction }
}

const NEBULA: TargetType[] = ['emission', 'planetary', 'snr']

/** Filter advice by target type, sky and Moon. Imaging and visual differ. */
export function filterAdvice(type: TargetType | null, imaging: boolean, bortle: number, moonBright: boolean): string | null {
  if (!type || type === 'planet' || type === 'moon') return null
  if (type === 'dark-nebula')
    return imaging
      ? 'A dust cloud seen in silhouette, so it needs broadband imaging, long total exposure and a dark, Moon-free sky; narrowband filters show only the glowing gas behind it.'
      : 'It shows only as a dark, starless patch against the stars or glow behind it: use your lowest power, no filter, and the darkest sky you can reach.'
  if (NEBULA.includes(type)) {
    if (imaging)
      return `It glows in hydrogen-alpha and oxygen-III light, so a dual-band filter (colour camera) or Hα/OIII narrowband filters (mono camera) cut ${bortle >= 5 ? 'city skyglow' : 'skyglow'}${moonBright ? ' and moonlight' : ''} and still let it through.`
    return type === 'planetary'
      ? 'An OIII or UHC nebula filter makes it stand out, and you can blink it in and out of view to find a small one.'
      : 'A UHC or OIII nebula filter boosts its contrast a lot, even from a dark site.'
  }
  if (type === 'reflection' || type === 'galaxy')
    return imaging
      ? `It shines in starlight, so it needs broadband (colour or LRGB) imaging; narrowband filters remove it.${bortle >= 6 ? ' From bright skies a mild light-pollution filter helps a little; darker skies help far more.' : ''}${moonBright ? ' Moonlight washes it out: save it for Moon-free time.' : ''}`
      : `Nebula filters dim it, so observe it without one${moonBright ? ', on a Moon-free night' : ''}.`
  return null
}

export interface EyepieceAdvice {
  /** magnification that frames the target at about half the field of a 52° eyepiece */
  mag: number
  /** eyepiece focal length (mm) to get it with this telescope */
  eyepieceMm: number
  /** resulting exit pupil, mm */
  exitPupilMm: number
  /** highest useful magnification (2 × aperture in mm, a common rule) */
  maxUseful: number
  /** true when the usual seeing limit (about 250×) capped the suggestion */
  seeingCapped: boolean
  /** true when the 2 mm exit-pupil limit for faint, diffuse objects capped it */
  diffuseCapped: boolean
}

/** Typical seeing rarely supports more than about 250×, whatever the aperture. */
export const SEEING_LIMIT_MAG = 250

/** A starting magnification for a visual target of `sizeDeg`. */
/** Diffuse objects (galaxies, nebulae) show best at a 2 mm exit pupil or larger, so their magnification is capped there. */
export function eyepieceFor(sizeDeg: number, h: Hardware, diffuse = false): EyepieceAdvice | null {
  if (h.apertureMm <= 0 || h.focalLengthMm <= 0) return null
  const maxUseful = 2 * h.apertureMm
  const minUseful = h.apertureMm / 7 // 7 mm exit pupil
  const ideal = sizeDeg > 0 ? 26 / sizeDeg : maxUseful * 0.6 // fill about half of a 52° field
  const cap = Math.min(maxUseful, SEEING_LIMIT_MAG, diffuse ? h.apertureMm / 2 : Infinity)
  const mag = Math.min(cap, Math.max(minUseful, ideal))
  return { mag, eyepieceMm: h.focalLengthMm / mag, exitPupilMm: h.apertureMm / mag, maxUseful, seeingCapped: ideal > cap && cap === SEEING_LIMIT_MAG, diffuseCapped: diffuse && ideal > cap && cap === h.apertureMm / 2 }
}

/** Is the scope's field already wide enough? (visual readout) */
export function visualFieldOk(optics: OpticsReadout, sizeDeg: number): boolean {
  return optics.kind === 'visual' && sizeDeg <= optics.trueFovDeg * 0.8
}
