// Satellites in the picture, answered in two ways:
//  1. How likely a trail is, hour by hour: from how many satellites share each height and tilt of
//     orbit (a small saved table). Thousands of satellites spread evenly along their orbits, so the
//     average can be worked out exactly without following each one.
//  2. Which bright ones really cross: today's orbits of the brightest satellites from CelesTrak,
//     followed with SGP4 (satellite.js).
import type { Visitor } from './visitors'
import type { SatRec } from 'satellite.js'
import type { Observer } from 'astronomy-engine'
import { horizonAltitude, type Horizon } from './horizon'
import { altAzToHor, bodyAltAz, eqjToHorMatrix, fixedAltAz, separationDeg, type Vec3 } from './ephemeris'

const D = Math.PI / 180
const EARTH = 6371
/** Gravitational parameter of the Earth, km³/s². */
const MU = 398600.8

// ── 1. How likely ───────────────────────────────────────────────────────────────────────────────

/** [height above ground in km, inclination in degrees, how many satellites] */
export type Shell = readonly [number, number, number]

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/**
 * Sunlit satellites expected to cross a frame each hour, pointed at (alt, az).
 * `across` is the frame's width as satellites meet it, degrees: averaged over all directions, that
 * is the frame's edge length divided by π.
 */
export function crossingsPerHour(shells: readonly Shell[], look: { alt: number; az: number }, sun: { alt: number; az: number }, latitude: number, across: number): number {
  if (look.alt <= 0) return 0
  const d = altAzToHor(look.alt, look.az)
  const s = altAzToHor(sun.alt, sun.az)
  const pole: Vec3 = [Math.cos(latitude * D), 0, Math.sin(latitude * D)]
  let total = 0
  for (const [height, tilt, count] of shells) {
    const r = EARTH + height
    const sinA = d[2]
    const range = -EARTH * sinA + Math.sqrt(r * r - EARTH * EARTH * (1 - sinA * sinA))
    const p: Vec3 = [range * d[0], range * d[1], EARTH + range * d[2]]
    // In the Earth's shadow it is dark and leaves no trail.
    const along = dot(p, s)
    if (along < 0 && Math.sqrt(Math.max(0, r * r - along * along)) < EARTH) continue
    const n: Vec3 = [p[0] / r, p[1] / r, p[2] / r]
    const sinLat = dot(n, pole)
    // Never quite zero, so a point over the pole still has a north.
    const cosLat = Math.sqrt(Math.max(1e-9, 1 - sinLat * sinLat))
    const i = (tilt > 90 ? 180 - tilt : tilt) * D
    const sinI = Math.sin(i)
    // Orbits crowd together at their northern and southern edge; soften that edge by about a degree.
    const room = sinI * sinI - sinLat * sinLat
    if (room < -0.015) continue
    // Satellites per km² at that latitude.
    const density = count / (2 * Math.PI * Math.PI * r * r) / Math.sqrt(Math.max(0.015, room))
    // The two ways a satellite can be heading there, north-going and south-going.
    const cosH = Math.min(1, Math.cos(i) / cosLat)
    const heading = Math.asin(cosH)
    const north: Vec3 = [(pole[0] - sinLat * n[0]) / cosLat, (pole[1] - sinLat * n[1]) / cosLat, (pole[2] - sinLat * n[2]) / cosLat]
    const west: Vec3 = [n[1] * north[2] - n[2] * north[1], n[2] * north[0] - n[0] * north[2], n[0] * north[1] - n[1] * north[0]].map((x) => (tilt > 90 ? -x : x)) as Vec3
    // n × north points west in this frame, whose axes are north, west and up; east is its opposite.
    const v = Math.sqrt(MU / r)
    let rate = 0
    for (const way of [1, -1]) {
      const u: Vec3 = [0, 1, 2].map((k) => way * Math.cos(heading) * north[k] - Math.sin(heading) * west[k]) as Vec3
      const toward = dot(u, d)
      rate += (v * Math.sqrt(Math.max(0, 1 - toward * toward))) / range / 2 // rad/s across the line of sight
    }
    // Per steradian of sky: the sight line meets the shell at an angle.
    const perSr = (density * range * range) / Math.max(0.05, dot(n, d))
    total += perSr * rate * across * D * 3600
  }
  return total
}

/** The frame's average width for a satellite coming from any side, degrees. */
export const meanWidth = (f: { w: number; h: number; circular: boolean }) => (f.circular ? f.w : (2 * (f.w + f.h)) / Math.PI)
/** Chance that an exposure catches at least one. */
export const trailChance = (perHour: number, exposureSec: number) => 1 - Math.exp((-perHour * exposureSec) / 3600)

export interface TrailHour {
  t: Date
  perHour: number
  up: boolean
}
export function trailsByHour(shells: readonly Shell[], target: { ra: number; dec: number }, times: readonly Date[], obs: Observer, across: number): TrailHour[] {
  return times.map((t) => {
    const p = fixedAltAz(target.ra, target.dec, eqjToHorMatrix(t, obs))
    return { t, up: p.alt > 0, perHour: crossingsPerHour(shells, p, bodyAltAz('Sun', t, obs), obs.latitude, across) }
  })
}

// ── 2. Bright ones ──────────────────────────────────────────────────────────────────────────────

/** One line of CelesTrak's CSV: names and values as they come. */
export type Orbit = Record<string, string>

const NEEDED = ['OBJECT_NAME', 'EPOCH', 'MEAN_MOTION', 'ECCENTRICITY', 'INCLINATION', 'RA_OF_ASC_NODE', 'ARG_OF_PERICENTER', 'MEAN_ANOMALY', 'NORAD_CAT_ID', 'BSTAR', 'MEAN_MOTION_DOT', 'MEAN_MOTION_DDOT', 'OBJECT_ID', 'EPHEMERIS_TYPE', 'CLASSIFICATION_TYPE', 'ELEMENT_SET_NO', 'REV_AT_EPOCH'] as const

export function parseOrbits(csv: string): Orbit[] {
  const [head, ...lines] = csv.trim().split(/\r?\n/)
  const cols = head.split(',')
  if (NEEDED.some((k) => !cols.includes(k))) throw new Error('CelesTrak: unexpected answer')
  return lines.flatMap((l) => {
    const v = l.split(',')
    return v.length === cols.length ? [Object.fromEntries(cols.map((c, i) => [c, v[i]]))] : []
  })
}

const PLAIN: [RegExp, string][] = [
  [/^ISS \(ZARYA\)$/, 'International Space Station'],
  [/^CSS \(TIANHE\)$/, 'Tiangong space station'],
  [/^HST$/, 'Hubble Space Telescope'],
  [/^(.+?) R\/B(\(\d\))?$/, 'Rocket stage ($1)'],
]
/** "SL-16 R/B" is a spent rocket stage: say so. */
export function satelliteName(raw: string): string {
  for (const [re, to] of PLAIN) if (re.test(raw)) return raw.replace(re, to)
  return raw
}

type Sgp4 = Pick<typeof import('satellite.js'), 'json2satrec' | 'propagate' | 'gstime' | 'eciToEcf' | 'ecfToLookAngles'>

export interface Crossing {
  name: string
  norad: string
  /** closest to the target */
  t: Date
  /** degrees from the target at that moment */
  sep: number
  alt: number
  az: number
  /** degrees per second across the sky */
  speed: number
  /** goes through the frame's circle, not just near it */
  inFrame: boolean
}

export function lookAt(lib: Sgp4, rec: SatRec, t: Date, obs: Observer): { alt: number; az: number; lit: boolean } | null {
  const pv = lib.propagate(rec, t)
  const p = pv && typeof pv === 'object' ? pv.position : null
  if (!p || typeof p !== 'object' || !Number.isFinite(p.x)) return null
  const l = lib.ecfToLookAngles({ latitude: obs.latitude * D, longitude: obs.longitude * D, height: obs.height / 1000 }, lib.eciToEcf(p, lib.gstime(t)))
  const alt = l.elevation / D
  const az = l.azimuth / D
  // Sunlit unless it is behind the Earth, seen from the Sun. Worked out in the observer's own frame.
  const s = bodyAltAz('Sun', t, obs)
  const d = altAzToHor(alt, az)
  const sv = altAzToHor(s.alt, s.az)
  const q: Vec3 = [l.rangeSat * d[0], l.rangeSat * d[1], EARTH + l.rangeSat * d[2]]
  const along = dot(q, sv)
  return { alt, az, lit: along > 0 || Math.sqrt(Math.max(0, dot(q, q) - along * along)) > EARTH }
}

async function sgp4(): Promise<Sgp4> {
  const mod = await import('satellite.js')
  return 'json2satrec' in mod ? mod : (mod as unknown as { default: Sgp4 }).default
}

/** Bright satellites in sunlight at a moment, each with its path over the next minute. */
export type SatelliteFinder = (t: Date, obs: Observer) => Visitor[]
export async function loadSatellites(orbits: readonly Orbit[]): Promise<SatelliteFinder> {
  const lib = await sgp4()
  const recs = orbits.map((o) => ({ o, rec: lib.json2satrec(o as unknown as Parameters<Sgp4['json2satrec']>[0]) })).filter((r) => !r.rec.error)
  return (t, obs) =>
    recs.flatMap(({ o, rec }) => {
      const now = lookAt(lib, rec, t, obs)
      if (!now || !now.lit || now.alt < 5) return []
      const path = [now]
      for (const s of [20, 40, 60]) {
        const p = lookAt(lib, rec, new Date(t.getTime() + s * 1000), obs)
        if (!p || !p.lit) break
        path.push(p)
      }
      return [{ id: `sat:${o.NORAD_CAT_ID}`, kind: 'satellite' as const, name: satelliteName(o.OBJECT_NAME.trim()), alt: now.alt, az: now.az, mag: null, path }]
    })
}

/** What it is, in a sentence, from its catalogue name and launch number ("1982-055B"). */
export function satelliteStory(o: Orbit): string {
  const raw = o.OBJECT_NAME.trim()
  const year = /^(\d{4})-/.exec(o.OBJECT_ID)?.[1]
  if (raw === 'ISS (ZARYA)') return 'Home and laboratory of a crew in orbit, and the brightest satellite of all.'
  if (raw === 'CSS (TIANHE)') return 'China’s space station, with a crew on board.'
  if (raw === 'HST') return `A space telescope of NASA and ESA${year ? `, launched in ${year}` : ''}.`
  if (/R\/B/.test(raw)) return `The empty upper stage of a rocket${year ? ` launched in ${year}` : ''}, left in orbit.`
  if (/^SPACEMOBILE/.test(raw)) return `A phone satellite with a very large antenna, which makes it bright${year ? `; launched in ${year}` : ''}.`
  return `A satellite${year ? ` launched in ${year}` : ''}.`
}

/** "About 840 km up", or its lowest and highest when they are far apart. */
export function heightText(s: { low: number; high: number }): string {
  const km = (v: number) => (Math.round(v / 10) * 10).toLocaleString('en-US')
  return s.high - s.low > 100 ? `Between ${km(s.low)} and ${km(s.high)} km up` : `About ${km((s.low + s.high) / 2)} km up`
}

export interface SatelliteNow {
  name: string
  story: string
  /** lowest and highest above the ground, km */
  low: number
  high: number
  /** minutes for one trip around the Earth */
  period: number
  alt: number
  az: number
  /** up and in sunlight, or why it can't be seen */
  state: 'visible' | 'down' | 'shadow'
  /** what ends this view of it, or null when nothing does within six hours */
  ends: { how: 'sets' | 'shadow'; t: Date; alt: number; az: number } | null
}

/** One satellite at a moment, and when it sets or runs into the Earth's shadow. */
export async function satelliteNow(o: Orbit, t: Date, obs: Observer, horizon?: Horizon | null): Promise<SatelliteNow | null> {
  const lib = await sgp4()
  const rec = lib.json2satrec(o as unknown as Parameters<Sgp4['json2satrec']>[0])
  const at = (ms: number) => {
    const p = rec.error ? null : lookAt(lib, rec, new Date(ms), obs)
    return p && { ...p, state: p.alt <= horizonAltitude(horizon, p.az) ? ('down' as const) : p.lit ? ('visible' as const) : ('shadow' as const) }
  }
  const t0 = t.getTime()
  const now = at(t0)
  if (!now) return null
  const period = 1440 / Number(o.MEAN_MOTION)
  // Half the length of its orbit, km, and how far that stretches either way.
  const half = Math.cbrt(MU * ((period * 60) / (2 * Math.PI)) ** 2)
  const stretch = half * Number(o.ECCENTRICITY)
  let ends: SatelliteNow['ends'] = null
  if (now.state === 'visible') {
    const STEP = 10000
    for (let ms = t0 + STEP; ms <= t0 + 6 * 3600000; ms += STEP) {
      const p = at(ms)
      if (!p) break
      if (p.state === 'visible') continue
      let lo = ms - STEP
      let hi = ms
      while (hi - lo > 200) {
        const mid = (lo + hi) / 2
        if (at(mid)?.state === 'visible') lo = mid
        else hi = mid
      }
      const last = at(hi) ?? p
      ends = { how: last.state === 'shadow' ? 'shadow' : 'sets', t: new Date(hi), alt: last.alt, az: last.az }
      break
    }
  }
  return { name: satelliteName(o.OBJECT_NAME.trim()), story: satelliteStory(o), low: half - stretch - EARTH, high: half + stretch - EARTH, period, alt: now.alt, az: now.az, state: now.state, ends }
}

/**
 * Bright satellites passing within `near` degrees of the target while it is dark. Works through the
 * list in slices so the page stays responsive; `stop` ends it early.
 */
export async function brightCrossings(orbits: readonly Orbit[], target: { ra: number; dec: number }, from: Date, to: Date, obs: Observer, frameRadius: number, near = 3, stop: () => boolean = () => false): Promise<Crossing[]> {
  const lib = await sgp4()
  const at = (t: number) => fixedAltAz(target.ra, target.dec, eqjToHorMatrix(new Date(t), obs))
  const STEP = 30000
  const n = Math.max(1, Math.ceil((to.getTime() - from.getTime()) / STEP))
  const track = Array.from({ length: n + 1 }, (_, i) => at(from.getTime() + i * STEP))
  const out: Crossing[] = []
  let slice = performance.now()
  for (const o of orbits) {
    if (performance.now() - slice > 25) {
      await new Promise((r) => setTimeout(r))
      if (stop()) return []
      slice = performance.now()
    }
    // CelesTrak's CSV has the same names as its JSON, which the library reads.
    const rec = lib.json2satrec(o as unknown as Parameters<Sgp4['json2satrec']>[0])
    if (rec.error) continue
    const sepAt = (t: number, p = at(t)) => {
      const l = lookAt(lib, rec, new Date(t), obs)
      return l ? { ...l, sep: separationDeg(l.alt, l.az, p.alt, p.az) } : null
    }
    let a: number | null = null
    let b: number | null = null
    for (let i = 0; i <= n; i++) {
      if (track[i].alt < 5) {
        a = b = null
        continue
      }
      const c = sepAt(from.getTime() + i * STEP, track[i])?.sep ?? null
      // A dip between samples, close enough to reach the target: a satellite moves up to about 1.5° a second.
      if (a != null && b != null && c != null && b <= a && b <= c && b < 50) {
        let lo = from.getTime() + (i - 2) * STEP
        let hi = lo + 2 * STEP
        for (let k = 0; k < 40 && hi - lo > 20; k++) {
          const m1 = lo + (hi - lo) / 3
          const m2 = hi - (hi - lo) / 3
          if ((sepAt(m1)?.sep ?? 180) < (sepAt(m2)?.sep ?? 180)) hi = m2
          else lo = m1
        }
        const t = (lo + hi) / 2
        const best = sepAt(t)
        if (best && best.lit && best.alt > 0 && best.sep <= Math.max(near, frameRadius)) {
          const next = sepAt(t + 1000)
          out.push({
            name: satelliteName(o.OBJECT_NAME.trim()),
            norad: o.NORAD_CAT_ID,
            t: new Date(t),
            sep: best.sep,
            alt: best.alt,
            az: best.az,
            speed: next ? separationDeg(best.alt, best.az, next.alt, next.az) : 0,
            inFrame: best.sep <= frameRadius,
          })
        }
      }
      a = b
      b = c
    }
  }
  return out.sort((x, y) => x.t.getTime() - y.t.getTime())
}
/** Orbits older than this are too far off to say when a satellite crosses. */
export const ORBIT_DAYS = 5
