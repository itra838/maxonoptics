// Client-side ephemeris on top of astronomy-engine: twilight windows, Moon, planets and fast
// J2000 → horizontal transforms for fixed objects (stars, deep-sky). No network, no keys.
import {
  Body,
  CombineRotation,
  Equator,
  Horizon,
  Illumination,
  MoonPhase,
  Observer,
  Rotation_EQJ_GAL,
  Rotation_EQJ_HOR,
  SearchAltitude,
  SearchRiseSet,
  type RotationMatrix,
} from 'astronomy-engine'
import type { SolarBodyName } from './types'

const DEG = Math.PI / 180

export type Vec3 = [number, number, number]

export function makeObserver(lat: number, lon: number, elevationM = 0): Observer {
  return new Observer(lat, lon, elevationM)
}

/** Unit vector in the J2000 equatorial frame. */
export function eqjVector(raHours: number, decDeg: number): Vec3 {
  const ra = raHours * 15 * DEG
  const dec = decDeg * DEG
  return [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)]
}

/** astronomy-engine RotateVector convention: out_i = Σ_j rot[j][i] · v_j */
export function rotate(m: RotationMatrix, v: Vec3): Vec3 {
  const r = m.rot
  return [
    r[0][0] * v[0] + r[1][0] * v[1] + r[2][0] * v[2],
    r[0][1] * v[0] + r[1][1] * v[1] + r[2][1] * v[2],
    r[0][2] * v[0] + r[1][2] * v[1] + r[2][2] * v[2],
  ]
}

/**
 * Horizontal frame in astronomy-engine: x = north, y = west, z = zenith.
 * We report azimuth clockwise from north (N=0, E=90) and altitude in degrees (geometric, no refraction).
 */
export function horToAltAz(v: Vec3): { alt: number; az: number } {
  const alt = Math.asin(Math.max(-1, Math.min(1, v[2]))) / DEG
  let az = Math.atan2(-v[1], v[0]) / DEG
  if (az < 0) az += 360
  return { alt, az }
}

export function altAzToHor(alt: number, az: number): Vec3 {
  const a = alt * DEG
  const z = az * DEG
  return [Math.cos(a) * Math.cos(z), -Math.cos(a) * Math.sin(z), Math.sin(a)]
}

export function eqjToHorMatrix(date: Date, obs: Observer): RotationMatrix {
  return Rotation_EQJ_HOR(date, obs)
}

/** Horizontal → galactic, used by the renderer for the Milky Way band. */
export function horToGalMatrix(date: Date, obs: Observer): RotationMatrix {
  const horToEqj = invert(Rotation_EQJ_HOR(date, obs))
  return CombineRotation(horToEqj, Rotation_EQJ_GAL())
}

function invert(m: RotationMatrix): RotationMatrix {
  const r = m.rot
  return { rot: [[r[0][0], r[1][0], r[2][0]], [r[0][1], r[1][1], r[2][1]], [r[0][2], r[1][2], r[2][2]]] }
}

export function fixedAltAz(raHours: number, decDeg: number, m: RotationMatrix) {
  return horToAltAz(rotate(m, eqjVector(raHours, decDeg)))
}

/** Great-circle separation in degrees between two alt/az directions. */
export function separationDeg(alt1: number, az1: number, alt2: number, az2: number): number {
  const a = altAzToHor(alt1, az1)
  const b = altAzToHor(alt2, az2)
  const d = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))
  return Math.acos(d) / DEG
}

export function bodyAltAz(body: SolarBodyName | 'Sun', date: Date, obs: Observer) {
  const eq = Equator(Body[body], date, obs, true, true)
  const h = Horizon(date, obs, eq.ra, eq.dec, 'normal')
  return { alt: h.altitude, az: h.azimuth, ra: eq.ra, dec: eq.dec, distAu: eq.dist }
}

export interface NightWindow {
  sunset: Date | null
  civilDusk: Date | null
  nauticalDusk: Date | null
  astroDusk: Date | null
  astroDawn: Date | null
  nauticalDawn: Date | null
  sunrise: Date | null
  /** Best available dark window: astronomical if it exists, else nautical, else sunset→sunrise. */
  darkStart: Date
  darkEnd: Date
  darkness: 'astronomical' | 'nautical' | 'twilight-only' | 'polar'
}

function searchTime(fn: () => { date: Date } | null): Date | null {
  try {
    return fn()?.date ?? null
  } catch {
    return null
  }
}

/** Twilight window for the evening starting at `noon` (local noon of the chosen date). */
export function nightWindow(noon: Date, obs: Observer): NightWindow {
  const down = (alt: number) => searchTime(() => SearchAltitude(Body.Sun, obs, -1, noon, 1, alt))
  const sunset = searchTime(() => SearchRiseSet(Body.Sun, obs, -1, noon, 1))
  const civilDusk = down(-6)
  const nauticalDusk = down(-12)
  const astroDusk = down(-18)
  const up = (alt: number, from: Date | null) =>
    from ? searchTime(() => SearchAltitude(Body.Sun, obs, +1, from, 1, alt)) : null
  const astroDawn = up(-18, astroDusk)
  const nauticalDawn = up(-12, nauticalDusk ?? noon)
  const sunrise = searchTime(() => SearchRiseSet(Body.Sun, obs, +1, sunset ?? noon, 1))

  if (astroDusk && astroDawn) {
    return { sunset, civilDusk, nauticalDusk, astroDusk, astroDawn, nauticalDawn, sunrise, darkStart: astroDusk, darkEnd: astroDawn, darkness: 'astronomical' }
  }
  if (nauticalDusk && nauticalDawn) {
    return { sunset, civilDusk, nauticalDusk, astroDusk: null, astroDawn: null, nauticalDawn, sunrise, darkStart: nauticalDusk, darkEnd: nauticalDawn, darkness: 'nautical' }
  }
  if (sunset && sunrise) {
    return { sunset, civilDusk, nauticalDusk, astroDusk: null, astroDawn: null, nauticalDawn: null, sunrise, darkStart: sunset, darkEnd: sunrise, darkness: 'twilight-only' }
  }
  // Polar day or night: use local evening 8 pm → 4 am as a planning window.
  const start = new Date(noon.getTime() + 8 * 3600000)
  return { sunset, civilDusk, nauticalDusk, astroDusk: null, astroDawn: null, nauticalDawn: null, sunrise, darkStart: start, darkEnd: new Date(start.getTime() + 8 * 3600000), darkness: 'polar' }
}

export interface MoonInfo {
  alt: number
  az: number
  /** 0–1 illuminated fraction */
  illumination: number
  /** 0–360 ecliptic phase angle (0 new, 180 full) */
  phaseAngle: number
  phaseName: string
  waxing: boolean
  rise: Date | null
  set: Date | null
}

export function moonPhaseName(angle: number): string {
  const a = ((angle % 360) + 360) % 360
  if (a < 11.25 || a >= 348.75) return 'New Moon'
  if (a < 78.75) return 'Waxing Crescent'
  if (a < 101.25) return 'First Quarter'
  if (a < 168.75) return 'Waxing Gibbous'
  if (a < 191.25) return 'Full Moon'
  if (a < 258.75) return 'Waning Gibbous'
  if (a < 281.25) return 'Last Quarter'
  return 'Waning Crescent'
}

export function moonInfo(date: Date, obs: Observer, searchFrom: Date): MoonInfo {
  const pos = bodyAltAz('Moon', date, obs)
  const illum = Illumination(Body.Moon, date)
  const phaseAngle = MoonPhase(date)
  return {
    alt: pos.alt,
    az: pos.az,
    illumination: illum.phase_fraction,
    phaseAngle,
    phaseName: moonPhaseName(phaseAngle),
    waxing: phaseAngle < 180,
    rise: searchTime(() => SearchRiseSet(Body.Moon, obs, +1, searchFrom, 1)),
    set: searchTime(() => SearchRiseSet(Body.Moon, obs, -1, searchFrom, 1)),
  }
}

export function planetMagnitude(body: SolarBodyName, date: Date): number {
  try {
    return Illumination(Body[body], date).mag
  } catch {
    return 0
  }
}

export function sunAltitude(date: Date, obs: Observer): number {
  return bodyAltAz('Sun', date, obs).alt
}

/** Default viewing instant: astronomical dusk tonight, or a sensible fallback. */
export function defaultViewingTime(noon: Date, obs: Observer): Date {
  const w = nightWindow(noon, obs)
  return w.astroDusk ?? w.nauticalDusk ?? w.darkStart
}
