// The Sun by day: how big it is in the sky, when it is up and when the air is likely steadiest.
import { Body, Equator, SearchHourAngle, SearchLocalSolarEclipse, SearchRiseSet, type Observer } from 'astronomy-engine'
import { bodyAltAz } from './ephemeris'

const D = Math.PI / 180
/** IAU nominal solar radius, km. */
const SUN_KM = 695700
const AU_KM = 149597870.7
const HOUR = 3600000

/** Lowest height worth observing at, degrees: below it the air blurs the edge of the Sun. */
export const SUN_MIN_ALT = 20
/** Ground warmed by the Sun stirs the air, so mornings are usually steadiest: hours after it clears 20°. */
const MORNING_HOURS = 3

export interface SunDay {
  sunrise: Date | null
  sunset: Date | null
  /** highest point */
  noon: Date
  noonAlt: number
  /** from the time it clears 20° (or the hour before noon in winter) */
  best: { from: Date; to: Date } | null
  /** true when it never clears 20° that day */
  low: boolean
}

export const sunDiameterArcsec = (t: Date, obs: Observer) => ((2 * Math.atan(SUN_KM / (Equator(Body.Sun, t, obs, true, true).dist * AU_KM))) / D) * 3600

/** Where it stands among the stars, J2000 hours and degrees. */
export function sunPlace(t: Date, obs: Observer): { ra: number; dec: number } {
  const e = Equator(Body.Sun, t, obs, false, true)
  return { ra: e.ra, dec: e.dec }
}

/** The daylight that is on now, or the next one after `from`. */
export function sunDay(from: Date, obs: Observer): SunDay | null {
  const up = bodyAltAz('Sun', from, obs).alt > -0.8
  // Backwards when it is up already, else the next one. None in polar night.
  const sunrise = SearchRiseSet(Body.Sun, obs, +1, from, up ? -1 : 2)?.date ?? null
  if (!sunrise && !up) return null
  const start = sunrise ?? new Date(from.getTime() - 12 * HOUR)
  const sunset = SearchRiseSet(Body.Sun, obs, -1, start, 1)?.date ?? null
  const top = SearchHourAngle(Body.Sun, obs, 0, start, +1)
  const noon = top.time.date
  const noonAlt = top.hor.altitude
  const alt = (t: number) => bodyAltAz('Sun', new Date(t), obs).alt
  if (noonAlt < SUN_MIN_ALT) {
    const best = noonAlt > 5 ? { from: new Date(noon.getTime() - HOUR), to: new Date(noon.getTime() + HOUR) } : null
    return { sunrise, sunset, noon, noonAlt, best, low: true }
  }
  // The morning crossing of 20°, by halving.
  let lo = start.getTime()
  let hi = noon.getTime()
  if (alt(lo) < SUN_MIN_ALT)
    while (hi - lo > 30000) {
      const mid = (lo + hi) / 2
      if (alt(mid) < SUN_MIN_ALT) lo = mid
      else hi = mid
    }
  else hi = lo
  // Not past the evening's 20°, which mirrors the morning's around noon.
  const to = Math.min(hi + MORNING_HOURS * HOUR, 2 * noon.getTime() - hi)
  return { sunrise, sunset, noon, noonAlt, best: { from: new Date(hi), to: new Date(to) }, low: false }
}

/** The next solar eclipse seen from here with the Sun up. */
export function nextSolarEclipse(from: Date, obs: Observer): { peak: Date; kind: string; covered: number } | null {
  let t = from
  for (let n = 0; n < 6; n++) {
    const e = SearchLocalSolarEclipse(t, obs)
    if (e.peak.altitude > 0) return { peak: e.peak.time.date, kind: String(e.kind), covered: e.obscuration }
    t = new Date(e.peak.time.date.getTime() + 10 * 86400000)
  }
  return null
}
