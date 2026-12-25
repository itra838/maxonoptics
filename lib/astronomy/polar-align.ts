// Where the pole star sits around the true pole of the sky, for a mount's polar scope.
// Positions are for the date (precession and nutation from astronomy-engine, plus the star's own
// motion): with J2000 positions Polaris would be drawn several arcminutes from where it is.
import { Rotation_EQJ_EQD, SiderealTime, type Observer } from 'astronomy-engine'
import { eqjVector, rotate } from './ephemeris'
import { STARS } from './star-catalog'

const D = Math.PI / 180

interface PoleStar {
  name: string
  /** J2000, hours and degrees */
  ra: number
  dec: number
  /** proper motion, mas per year; the first already multiplied by cos(dec) */
  pmRa: number
  pmDec: number
  mag: number
}
/** Hipparcos, new reduction (van Leeuwen 2007). */
export const POLARIS: PoleStar = { name: 'Polaris', ra: 2 + 31 / 60 + 49.09 / 3600, dec: 89 + 15 / 60 + 50.8 / 3600, pmRa: 44.48, pmDec: -11.85, mag: 1.98 }
export const SIGMA_OCT: PoleStar = { name: 'Sigma Octantis', ra: 21 + 8 / 60 + 46.86 / 3600, dec: -(88 + 57 / 60 + 23.4 / 3600), pmRa: 26.33, pmDec: 5.22, mag: 5.45 }

/** Position for the date, hours and degrees. */
export function ofDate(raH: number, decDeg: number, date: Date): { ra: number; dec: number } {
  const v = rotate(Rotation_EQJ_EQD(date), eqjVector(raH, decDeg))
  const ra = Math.atan2(v[1], v[0]) / D / 15
  return { ra: (ra + 24) % 24, dec: Math.atan2(v[2], Math.hypot(v[0], v[1])) / D }
}

const wrap24 = (h: number) => ((h % 24) + 24) % 24
/** Local apparent sidereal time, hours. */
export const localSidereal = (date: Date, obs: Observer) => wrap24(SiderealTime(date) + obs.longitude / 15)

export interface PolarStar {
  name: string | null
  mag: number
  /** distance from the pole, degrees */
  dist: number
  /** direction from the pole as seen by eye facing it, degrees clockwise from straight up */
  angle: number
}

export interface PolarView {
  south: boolean
  star: PolarStar
  /** hour angle, 0–24 h */
  hourAngle: number
  /** the pole's height above the horizon, degrees */
  poleAlt: number
  /** stars around the pole, for the drawing */
  field: PolarStar[]
}

/** Facing north, the sky turns anticlockwise about the pole; facing south, clockwise. */
const eyeAngle = (ha: number, south: boolean) => (((south ? ha : -ha) * 15) % 360 + 360) % 360

export function polarView(date: Date, obs: Observer, fieldDeg: number): PolarView {
  const south = obs.latitude < 0
  const p = south ? SIGMA_OCT : POLARIS
  const lst = localSidereal(date, obs)
  const years = (date.getTime() - Date.UTC(2000, 0, 1, 12)) / (365.25 * 86400000)
  const now = ofDate(p.ra + (p.pmRa * years) / 3.6e6 / Math.cos(p.dec * D) / 15, p.dec + (p.pmDec * years) / 3.6e6, date)
  const place = (ra: number, dec: number) => ({ dist: south ? 90 + dec : 90 - dec, angle: eyeAngle(lst - ra, south) })
  const field: PolarStar[] = []
  for (const s of STARS) {
    if (Math.abs(s.dec) < 90 - fieldDeg - 0.6 || s.dec < 0 !== south) continue
    // The pole star itself is drawn from the precise position above.
    if (Math.abs(s.dec - p.dec) < 0.05 && Math.abs(s.mag - p.mag) < 0.4) continue
    const q = ofDate(s.ra, s.dec, date)
    const at = place(q.ra, q.dec)
    if (at.dist <= fieldDeg) field.push({ name: s.name, mag: s.mag, ...at })
  }
  return { south, star: { name: p.name, mag: p.mag, ...place(now.ra, now.dec) }, hourAngle: wrap24(lst - now.ra), poleAlt: Math.abs(obs.latitude), field }
}

/** A polar scope without an erecting prism turns the view upside down. */
export const scopeAngle = (eye: number) => (eye + 180) % 360

/** The angle read as a clock face: 4.5 is half past four. */
export const clockHours = (angle: number) => {
  const h = (((angle % 360) + 360) % 360) / 30
  return h
}
/** "4:30" on a 12-hour dial, 12 at the top. */
export function clockText(angle: number): string {
  const m = Math.round(clockHours(angle) * 60) % 720
  return `${Math.floor(m / 60) || 12}:${String(m % 60).padStart(2, '0')}`
}
/** "13h 05m" */
export function haText(h: number): string {
  const m = Math.round(h * 60) % 1440
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`
}
