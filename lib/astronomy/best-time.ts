// Best time tonight for one target, weighing its height, twilight, the Moon and the site's own sky.
import { Body, Illumination, type Observer } from 'astronomy-engine'
import { bodyAltAz, separationDeg, sunAltitude } from './ephemeris'
import { pace, skyBehind } from './sky-brightness'

export interface PacePoint {
  t: Date
  /** share of the site's best speed: 1 = overhead, fully dark, no Moon */
  pace: number
  /** brightness of the sky behind the target, mag per square arcsecond */
  sky: number
  alt: number
  moonAlt: number
}

/**
 * The night in steps, from sunset to sunrise. `at` gives the target's direction; `clear` is false while
 * the visitor's own horizon hides it.
 */
export function nightPace(o: { at: (d: Date) => { alt: number; az: number }; clear?: (d: Date) => boolean; from: Date; to: Date; obs: Observer; sqm: number; stepMin?: number }): PacePoint[] {
  const out: PacePoint[] = []
  const step = (o.stepMin ?? 10) * 60000
  // The phase hardly moves in a night, so one value for the middle of it will do.
  const phase = Illumination(Body.Moon, new Date((o.from.getTime() + o.to.getTime()) / 2)).phase_angle
  for (let t = o.from.getTime(); t <= o.to.getTime(); t += step) {
    const d = new Date(t)
    const p = o.at(d)
    const moon = bodyAltAz('Moon', d, o.obs)
    const m = { alt: p.alt, sunAlt: sunAltitude(d, o.obs), moonAlt: moon.alt, moonSep: separationDeg(p.alt, p.az, moon.alt, moon.az), moonPhase: phase }
    out.push({ t: d, alt: p.alt, moonAlt: moon.alt, sky: skyBehind(m, o.sqm), pace: p.alt > 0 && (o.clear?.(d) ?? true) ? pace(m, o.sqm) : 0 })
  }
  return out
}

export interface BestStretch {
  from: Date
  to: Date
  /** average share of the site's best speed in it */
  pace: number
  /** average brightness of the sky behind the target */
  sky: number
  moonUp: boolean
}

/** Average pace under which a stretch is not worth naming: `atLeast`, 0 where it is known to be high and dark.
 *  The `hours` in a row with the highest average pace, less where fewer are usable; null when the target never gathers anything worth having. */
export function bestStretch(points: readonly PacePoint[], hours = 2, atLeast = 0.05): BestStretch | null {
  if (points.length < 2) return null
  const step = points[1].t.getTime() - points[0].t.getTime()
  const n = Math.min(points.length - 1, Math.max(1, Math.round((hours * 3600000) / step)))
  let best = -1
  let at = 0
  let sum = 0
  for (let i = 0; i < points.length; i++) {
    sum += points[i].pace
    if (i > n) sum -= points[i - n - 1].pace
    if (i >= n && sum > best + 1e-9) {
      best = sum
      at = i - n
    }
  }
  if (best <= 0 || best / (n + 1) < atLeast) return null
  // Where the usable time is shorter than that, name only the usable time, up to the moment it ends.
  let to = at + n
  // Bright twilight gathers next to nothing, so it doesn't count as usable either.
  const little = Math.max(...points.slice(at, to + 1).map((p) => p.pace)) * 0.1
  while (points[at].pace <= little) at++
  while (points[to].pace <= little) to--
  if (to - at < n) to = Math.min(to + 1, points.length - 1, at + n)
  const part = points.slice(at, to + 1)
  const mean = best / part.length
  return { from: part[0].t, to: part[part.length - 1].t, pace: mean, sky: part.reduce((a, p) => a + p.sky, 0) / part.length, moonUp: part.filter((p) => p.moonAlt > 0).length > part.length / 2 }
}
