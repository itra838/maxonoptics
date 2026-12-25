// Comets and bright asteroids: where they are and how bright, from NASA JPL's orbit elements.
// Two-body motion from the elements' own epoch. JPL refreshes them, so over weeks the error stays
// around an arcminute or less for objects this far out, which is fine for framing and finding.
import { Body, HelioVector, ObserverVector, type Observer } from 'astronomy-engine'
import type { Vec3 } from './ephemeris'

export interface SmallBody {
  kind: 'comet' | 'asteroid'
  /** "C/2026 A2 (Bok)", "4 Vesta" */
  name: string
  /** eccentricity, perihelion distance (AU), then angles in degrees, ecliptic J2000 */
  e: number
  q: number
  i: number
  node: number
  peri: number
  /** time of perihelion, Julian date (TDB) */
  tp: number
  /** comets: total magnitude M1 and slope K1. Asteroids: H and G. */
  m: number
  k: number
}

export interface SmallBodiesPayload {
  bodies: SmallBody[]
  /** when JPL gave these elements */
  fetchedAt: string
  source: 'live' | 'saved'
}

const D = Math.PI / 180
/** Gaussian gravitational constant: AU^1.5 per day. */
const K = 0.01720209895
/** Light travel, AU per day. */
const C = 173.1446327
/** Obliquity of the ecliptic at J2000 (IAU 1976), degrees. */
const OBLIQUITY = 23.4392911

/** Stumpff functions C and S, with a series near zero so parabolas work too. */
function stumpff(z: number): [number, number] {
  if (Math.abs(z) < 1e-3) return [1 / 2 - z / 24 + (z * z) / 720, 1 / 6 - z / 120 + (z * z) / 5040]
  if (z > 0) {
    const s = Math.sqrt(z)
    return [(1 - Math.cos(s)) / z, (s - Math.sin(s)) / (s * z)]
  }
  const s = Math.sqrt(-z)
  return [(Math.cosh(s) - 1) / -z, (Math.sinh(s) - s) / (s * -z)]
}

/** Position in the orbit's plane, `days` after perihelion: x towards perihelion. AU. Any eccentricity. */
export function inPlane(e: number, q: number, days: number): [number, number] {
  let dt = days
  const alpha = (1 - e) / q
  if (e < 1) {
    const period = (2 * Math.PI) / (K * alpha ** 1.5)
    if (period < 1e6) dt = days - period * Math.round(days / period)
  }
  if (dt === 0) return [q, 0]
  const target = K * Math.abs(dt)
  // K·dt = e·χ³·S(αχ²) + q·χ rises steadily with χ: bracket it, then Newton inside the bracket.
  const f = (x: number) => e * x ** 3 * stumpff(alpha * x * x)[1] + q * x
  let lo = 0
  let hi = 1
  while (f(hi) < target) hi *= 2
  let x = Math.min(hi, target / q)
  for (let n = 0; n < 100; n++) {
    const v = f(x) - target
    if (v > 0) hi = x
    else lo = x
    const slope = e * x * x * stumpff(alpha * x * x)[0] + q // the distance from the Sun, always positive
    let next = x - v / slope
    if (!(next > lo && next < hi)) next = (lo + hi) / 2
    if (Math.abs(next - x) < 1e-13 * Math.max(1, x)) {
      x = next
      break
    }
    x = next
  }
  const [c, s] = stumpff(alpha * x * x)
  const speed = K * Math.sqrt((1 + e) / q)
  const along = q * (1 - (x * x * c) / q)
  const across = (target / K - (x ** 3 * s) / K) * speed
  return [along, Math.sign(dt) * across]
}

/** Heliocentric position, equatorial J2000, AU. */
export function heliocentric(b: SmallBody, jd: number): Vec3 {
  const [x, y] = inPlane(b.e, b.q, jd - b.tp)
  const [cw, sw, cn, sn, ci, si] = [b.peri, b.node, b.i].flatMap((a) => [Math.cos(a * D), Math.sin(a * D)])
  const X = x * (cn * cw - sn * sw * ci) + y * (-cn * sw - sn * cw * ci)
  const Y = x * (sn * cw + cn * sw * ci) + y * (-sn * sw + cn * cw * ci)
  const Z = x * (sw * si) + y * (cw * si)
  const ce = Math.cos(OBLIQUITY * D)
  const se = Math.sin(OBLIQUITY * D)
  return [X, Y * ce - Z * se, Y * se + Z * ce]
}

export interface SmallBodyNow {
  /** J2000, hours and degrees, as seen from the observer */
  ra: number
  dec: number
  /** distances, AU */
  sun: number
  earth: number
  /** estimated magnitude; comets are often a magnitude or two off */
  mag: number
  /** angle from the Sun, degrees */
  elongation: number
}

export function smallBodyAt(b: SmallBody, date: Date, obs: Observer): SmallBodyNow {
  const earth = HelioVector(Body.Earth, date)
  const on = ObserverVector(date, obs, false)
  const from: Vec3 = [earth.x + on.x, earth.y + on.y, earth.z + on.z]
  const jd = 2451545 + earth.t.tt
  let v: Vec3 = [0, 0, 0]
  let h: Vec3 = [0, 0, 0]
  let dist = 0
  // Seen where it was when the light left it.
  for (let n = 0; n < 3; n++) {
    h = heliocentric(b, jd - dist / C)
    v = [h[0] - from[0], h[1] - from[1], h[2] - from[2]]
    dist = Math.hypot(...v)
  }
  const sun = Math.hypot(...h)
  const R = Math.hypot(...from)
  const elongation = Math.acos(Math.max(-1, Math.min(1, -(v[0] * from[0] + v[1] * from[1] + v[2] * from[2]) / (dist * R)))) / D
  let mag = b.m + 5 * Math.log10(dist)
  if (b.kind === 'comet') mag += b.k * Math.log10(sun)
  else {
    // The IAU's H, G system.
    const phase = Math.acos(Math.max(-1, Math.min(1, (sun * sun + dist * dist - R * R) / (2 * sun * dist))))
    const t = Math.tan(phase / 2)
    mag += 5 * Math.log10(sun) - 2.5 * Math.log10((1 - b.k) * Math.exp(-3.33 * t ** 0.63) + b.k * Math.exp(-1.87 * t ** 1.22))
  }
  const ra = Math.atan2(v[1], v[0]) / D / 15
  return { ra: (ra + 24) % 24, dec: Math.asin(v[2] / dist) / D, sun, earth: dist, mag, elongation }
}

/** Movement against the stars, arcseconds per minute. */
export function motion(b: SmallBody, date: Date, obs: Observer): number {
  const a = smallBodyAt(b, date, obs)
  const z = smallBodyAt(b, new Date(date.getTime() + 600000), obs)
  const dRa = ((((z.ra - a.ra + 36) % 24) - 12) * 15) * Math.cos(a.dec * D)
  return (Math.hypot(dRa, z.dec - a.dec) * 3600) / 10
}

// ── From JPL's Small-Body Database query service (server side only) ─────────────────────────────

const API = 'https://ssd-api.jpl.nasa.gov/sbdb_query.api'
const COMET_FIELDS = 'full_name,e,q,i,om,w,tp,M1,K1'
const ASTEROID_FIELDS = 'pdes,name,e,q,i,om,w,tp,H,G'
/** Days either side of closest approach to the Sun. Comets are brightest around then. */
const COMET_DAYS = 400
/** Nothing fainter than this at its best is worth sending to the page. */
export const COMET_LIMIT = 15
export const ASTEROID_LIMIT = 10.5

export function cometUrl(now: number): string {
  const jd = 2440587.5 + now / 86400000
  return `${API}?${new URLSearchParams({ fields: COMET_FIELDS, 'full-prec': 'true', 'sb-kind': 'c', 'sb-cdata': JSON.stringify({ AND: [`tp|RG|${Math.round(jd - COMET_DAYS)}|${Math.round(jd + COMET_DAYS)}`, 'M1|DF'] }) })}`
}
export function asteroidUrl(): string {
  return `${API}?${new URLSearchParams({ fields: ASTEROID_FIELDS, 'full-prec': 'true', 'sb-kind': 'a', 'sb-cdata': JSON.stringify({ AND: ['H|LT|9', 'q|LT|2.6'] }) })}`
}

function rows(json: unknown, fields: string): (string | null)[][] {
  const j = json as { fields?: unknown; data?: unknown }
  if (!Array.isArray(j?.data) || !Array.isArray(j.fields) || j.fields.join() !== fields) throw new Error('JPL: unexpected answer')
  return j.data as (string | null)[][]
}
const good = (b: SmallBody) => [b.e, b.q, b.i, b.node, b.peri, b.tp, b.m, b.k].every(Number.isFinite) && b.q > 0 && b.e >= 0
/** Missing values become NaN, not 0. */
const val = (v: string | null) => (v == null || v === '' ? NaN : Number(v))

export function parseComets(json: unknown): SmallBody[] {
  return rows(json, COMET_FIELDS)
    .map((r): SmallBody => ({ kind: 'comet', name: (r[0] ?? '').trim(), e: val(r[1]), q: val(r[2]), i: val(r[3]), node: val(r[4]), peri: val(r[5]), tp: val(r[6]), m: val(r[7]), k: r[8] ? val(r[8]) : 10 }))
    .filter((b) => b.name && good(b) && b.m + b.k * Math.log10(b.q) + 5 * Math.log10(Math.max(0.3, b.q - 1)) <= COMET_LIMIT)
}
export function parseAsteroids(json: unknown): SmallBody[] {
  return rows(json, ASTEROID_FIELDS)
    .map((r): SmallBody => ({ kind: 'asteroid', name: `${r[0]} ${r[1] ?? ''}`.trim(), e: val(r[2]), q: val(r[3]), i: val(r[4]), node: val(r[5]), peri: val(r[6]), tp: val(r[7]), m: val(r[8]), k: r[9] ? val(r[9]) : 0.15 }))
    .filter((b) => good(b) && b.m + 5 * Math.log10(b.q * Math.max(0.05, b.q - 1)) <= ASTEROID_LIMIT)
}

/** JPL asks for a name, version and contact, and for one request at a time. */
const HEADERS = { 'user-agent': 'MaxonOptics-SkyExplorer/1.0 (arti@maxonoptics.com)', accept: 'application/json' }
async function ask(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000), headers: HEADERS })
  if (!res.ok) throw new Error(`JPL HTTP ${res.status}`)
  return res.json()
}
export async function fetchSmallBodies(now: number): Promise<SmallBody[]> {
  const comets = parseComets(await ask(cometUrl(now)))
  const asteroids = parseAsteroids(await ask(asteroidUrl()))
  return [...comets, ...asteroids]
}
