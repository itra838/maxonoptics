// Ranks tonight's targets. Deterministic: same inputs → same order.
// Factors: altitude through the dark window, time near the viewing instant, Moon separation × phase,
// light-pollution feasibility per object type, and hardware fit (resolving power / framing).
import type { Observer } from 'astronomy-engine'
import { Constellation } from 'astronomy-engine'
import { horizonAltitude, horizonTable, type Horizon } from './horizon'
import { bodyAltAz, eqjToHorMatrix, eqjVector, fixedAltAz, separationDeg } from './ephemeris'
import type { NightWindow } from './ephemeris'
import { solarView } from './framing'
import { fieldOfView, telescopeLimitingMag, type OpticsReadout } from './optics'
import type { DeepSkyObject, Hardware, SkyVariables, SolarSystemEntry, TargetType } from './types'
import { clamp } from './sky-variables'

export interface ScoredTarget {
  id: string
  name: string
  type: TargetType
  mag: number
  sizeArcmin: [number, number]
  constellation: string | null
  /** 0–100 */
  score: number
  altNow: number
  azNow: number
  maxAlt: number
  bestTime: Date
  hoursUp: number
  moonSepDeg: number
  /** First / last moment tonight (in darkness, 20-min steps) with the object ≥ 15° up; null if never. */
  upFrom: Date | null
  upUntil: Date | null
  reasons: string[]
  /** up, but behind the visitor's own horizon at the viewing time */
  hidden?: boolean
  ra?: number
  dec?: number
  /** finer catalogue label, e.g. "Galaxy pair" */
  label?: string
  /** "ngc": from the full OpenNGC list, not a curated showpiece */
  source?: 'ngc'
  /** false when the catalogue lists no magnitude (mag is then an assumed faint value) */
  magKnown?: boolean
  /** false when the catalogue lists no size (sizeArcmin is then only a field to aim at) */
  sizeKnown?: boolean
  showpiece?: boolean
  /** position angle of the long axis, degrees north through east, where catalogued */
  pa?: number
}

export interface ScoringContext {
  obs: Observer
  window: NightWindow
  viewingTime: Date
  moon: { alt: number; az: number; illumination: number }
  bortle: number
  variables: SkyVariables
  hardware: Hardware
  optics: OpticsReadout
  /** the visitor's own horizon */
  horizon?: Horizon | null
}

const SAMPLE_MIN = 20

/** How much each object type suffers from sky brightness (0 = immune, 1 = very sensitive). */
const SKY_SENSITIVITY: Record<TargetType, number> = {
  galaxy: 1,
  reflection: 0.95,
  emission: 0.7,
  snr: 0.8,
  planetary: 0.35,
  globular: 0.4,
  'open-cluster': 0.25,
  'star-cloud': 0.6,
  'double-star': 0,
  nebula: 0.8,
  'dark-nebula': 1,
  planet: 0,
  moon: 0,
}

function sampleTimes(w: NightWindow, viewing: Date): Date[] {
  const start = Math.min(w.darkStart.getTime(), viewing.getTime())
  const end = Math.max(w.darkEnd.getTime(), viewing.getTime())
  const out: Date[] = []
  for (let t = start; t <= end; t += SAMPLE_MIN * 60000) out.push(new Date(t))
  return out
}

export function scoreTargets(
  deepSky: readonly DeepSkyObject[],
  solar: readonly SolarSystemEntry[],
  ctx: ScoringContext,
): ScoredTarget[] {
  const times = sampleTimes(ctx.window, ctx.viewingTime)
  const mats = times.map((t) => eqjToHorMatrix(t, ctx.obs))
  const ground = horizonTable(ctx.horizon)
  const nowMat = eqjToHorMatrix(ctx.viewingTime, ctx.obs)
  const results: ScoredTarget[] = []

  for (const o of deepSky) {
    // Only the altitude is needed along the track, and the direction where the visitor has a horizon: z of the rotated vector (see rotate()).
    const v = eqjVector(o.ra, o.dec)
    const track = mats.map((m) => {
      const r = m.rot
      const alt = Math.asin(Math.max(-1, Math.min(1, r[0][2] * v[0] + r[1][2] * v[1] + r[2][2] * v[2]))) / (Math.PI / 180)
      if (!ground || alt <= 0) return alt
      const az = Math.atan2(-(r[0][1] * v[0] + r[1][1] * v[1] + r[2][1] * v[2]), r[0][0] * v[0] + r[1][0] * v[1] + r[2][0] * v[2]) / (Math.PI / 180)
      return alt < ground[Math.floor((az + 360) * 10) % 3600] ? -1 : alt
    })
    const now = fixedAltAz(o.ra, o.dec, nowMat)
    results.push(
      finish(
        { id: o.id, name: o.name, type: o.type, mag: o.mag, sizeArcmin: o.size, constellation: o.constellation, ra: o.ra, dec: o.dec, label: o.label, source: o.source, magKnown: o.magKnown, sizeKnown: o.sizeKnown, showpiece: o.showpiece, pa: o.pa },
        track,
        times,
        now,
        ctx,
      ),
    )
  }

  for (const s of solar) {
    const track = times.map((t) => behind(bodyAltAz(s.body, t, ctx.obs), ctx.horizon))
    const now = bodyAltAz(s.body, ctx.viewingTime, ctx.obs)
    const view = solarView(s.body, ctx.viewingTime, ctx.obs)
    const size = view.diameterArcsec / 60
    results.push(
      finish({ id: s.id, name: s.name, type: s.type, mag: view.mag, sizeArcmin: [size, size], constellation: Constellation(view.ra, view.dec).symbol }, track, times, now, ctx),
    )
  }

  return results.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
}

/** Altitude, or a little below zero while the visitor's own horizon hides it. */
function behind(p: { alt: number; az: number }, h: Horizon | null | undefined): number {
  return h?.length && p.alt > 0 && p.alt < horizonAltitude(h, p.az) ? -1 : p.alt
}

type Base = Pick<ScoredTarget, 'id' | 'name' | 'type' | 'mag' | 'sizeArcmin' | 'constellation' | 'ra' | 'dec' | 'label' | 'source' | 'magKnown' | 'sizeKnown' | 'showpiece' | 'pa'>

function finish(base: Base, track: number[], times: Date[], now: { alt: number; az: number }, ctx: ScoringContext): ScoredTarget {
  const reasons: string[] = []
  const darkStart = ctx.window.darkStart.getTime()
  const darkEnd = ctx.window.darkEnd.getTime()
  let maxAlt = -90
  let best = ctx.viewingTime
  let hoursUp = 0
  let upFrom: Date | null = null
  let upUntil: Date | null = null
  track.forEach((alt, i) => {
    const t = times[i].getTime()
    const inDark = t >= darkStart && t <= darkEnd
    if (inDark && alt >= 15) {
      upFrom ??= times[i]
      upUntil = times[i]
    }
    if (inDark && alt > maxAlt) {
      maxAlt = alt
      best = times[i]
    }
    if (inDark && alt >= 30) hoursUp += SAMPLE_MIN / 60
  })
  if (maxAlt === -90) maxAlt = Math.max(...track)

  const isSolar = base.type === 'planet' || base.type === 'moon'
  const moonSep = base.type === 'moon' ? 0 : separationDeg(now.alt, now.az, ctx.moon.alt, ctx.moon.az)

  // 1. Altitude (now and peak) — 35 pts
  const altNowScore = clamp((now.alt - 10) / 50, 0, 1)
  const altPeakScore = clamp((maxAlt - 15) / 50, 0, 1)
  let score = 20 * altNowScore + 15 * altPeakScore
  const hidden = now.alt >= 0 && behind(now, ctx.horizon) < 0
  if (now.alt < 0) reasons.push('Below the horizon at your viewing time')
  else if (hidden) reasons.push('Behind your horizon at your viewing time')
  else if (now.alt >= 50) reasons.push(`High in the sky (${Math.round(now.alt)}°)`)
  else if (now.alt < 20) reasons.push(`Low (${Math.round(now.alt)}°): thick air near the horizon`)

  // 2. Darkness-window coverage — 15 pts
  const windowHours = Math.max(1, (darkEnd - darkStart) / 3600000)
  score += 15 * clamp(hoursUp / Math.min(windowHours, 5), 0, 1)
  if (hoursUp >= 4) reasons.push(`${Math.round(hoursUp)} h above 30° tonight`)

  // 3. Moon — 15 pts
  const sens = SKY_SENSITIVITY[base.type]
  const moonUp = ctx.moon.alt > 0 ? 1 : 0
  const moonPenalty = isSolar ? 0 : moonUp * ctx.moon.illumination * clamp(1 - (moonSep - 15) / 75, 0, 1) * sens
  const highMoon = ctx.moon.illumination >= 0.5 && moonUp
  let moonPts = 15 * (1 - moonPenalty)
  if (highMoon && ctx.hardware.mode === 'imaging' && (base.type === 'emission' || base.type === 'snr')) {
    moonPts = 15 // narrowband cuts through moonlight
    reasons.push('Narrowband-friendly under a bright Moon')
  }
  if (highMoon && isSolar) {
    moonPts += 5
  }
  score += moonPts
  if (!isSolar && moonPenalty > 0.4) reasons.push(`Washed by the Moon (${Math.round(moonSep)}° away)`)

  // 4. Light pollution feasibility — 15 pts
  const bortleFactor = clamp((ctx.bortle - 2) / 7, 0, 1)
  score += 15 * (1 - bortleFactor * sens)
  if (sens >= 0.9 && ctx.bortle >= 6) reasons.push(`Hard from Bortle ${ctx.bortle} skies`)

  // 5. Hardware fit — 20 pts
  score += 20 * hardwareFit(base, ctx, reasons)

  // Clouds scale everything a bit (the whole sky suffers, but ranking stays meaningful).
  const cloud = (ctx.variables.cloudinessLevel - 1) / 9
  score *= 1 - cloud * 0.35
  if (now.alt < 0 || hidden) score *= 0.35

  return { ...base, score: Math.round(clamp(score, 0, 100)), altNow: now.alt, azNow: now.az, maxAlt, bestTime: best, hoursUp, moonSepDeg: moonSep, upFrom, upUntil, reasons: reasons.slice(0, 3), ...(hidden ? { hidden } : {}) }
}

function hardwareFit(base: Base, ctx: ScoringContext, reasons: string[]): number {
  const h = ctx.hardware
  const fov = fieldOfView(ctx.optics)
  const sizeDeg = base.sizeArcmin[0] / 60
  const isSolar = base.type === 'planet' || base.type === 'moon'

  if (ctx.optics.kind === 'naked-eye') {
    if (base.mag <= 4.5 || isSolar) {
      reasons.push('Visible to the naked eye')
      return 1
    }
    if (base.mag <= 6) return 0.55
    return 0.1
  }

  // Brightness vs. instrument reach (surface brightness matters for extended objects).
  const reach = telescopeLimitingMag(h.apertureMm)
  const area = Math.max(0.01, base.sizeArcmin[0] * base.sizeArcmin[1])
  const surface = base.mag + 2.5 * Math.log10(area) // crude mag/arcmin² proxy
  const brightness = isSolar ? 1 : clamp((reach - base.mag) / 4, 0, 1) * clamp((19 - surface) / 8 + 0.4, 0.2, 1)

  let framing = 1
  if (ctx.optics.kind === 'imaging') {
    const fill = sizeDeg / Math.min(fov.w, fov.h)
    if (isSolar) framing = base.type === 'moon' ? clamp(1.2 - Math.abs(fill - 0.7), 0.3, 1) : ctx.optics.scaleArcsecPerPx < 0.8 ? 1 : 0.45
    else framing = fill > 1.1 ? clamp(1.6 - fill * 0.5, 0.3, 0.8) : fill < 0.05 ? 0.35 : fill < 0.15 ? 0.7 : 1
    if (!isSolar && fill > 1.1) reasons.push('Larger than your sensor: plan a mosaic')
    else if (!isSolar && fill >= 0.2 && fill <= 0.9) reasons.push('Frames well with your camera')
  } else if (ctx.optics.kind === 'visual') {
    const fill = sizeDeg / fov.w
    framing = fill > 1 ? 0.6 : 1
    if (isSolar) framing = 1
    if (base.type === 'planet' || base.type === 'double-star') {
      // Small, high-contrast targets reward aperture/resolution.
      framing = clamp(h.apertureMm / 150, 0.5, 1)
    }
  }
  if (brightness < 0.35 && !isSolar) reasons.push('Faint for your aperture')
  return clamp(brightness * 0.6 + framing * 0.4, 0, 1)
}

/**
 * Tonight's best `n` from a score-sorted list: the curated showpieces and Messier objects, plus at
 * most a sixth of the slots for other catalogue objects of mag 8.5 or brighter (and not right next to
 * one already listed, like the second half of the Double Cluster), so the many minor
 * NGC clusters don't crowd out the classics. Everything else stays in "All targets".
 */
export function bestOf<T extends Pick<ScoredTarget, 'source' | 'magKnown' | 'mag' | 'showpiece' | 'ra' | 'dec'>>(sorted: readonly T[], n: number): T[] {
  const out: T[] = []
  let extra = 0
  for (const t of sorted) {
    if (out.length >= n) break
    if (t.source !== 'ngc' || t.showpiece) out.push(t)
    else if (t.magKnown !== false && t.mag <= 8.5 && extra < Math.ceil(n / 6) && !out.some((o) => near(o, t))) {
      out.push(t)
      extra++
    }
  }
  return out
}

/** Within about a degree of each other on the sky. */
function near(a: { ra?: number; dec?: number }, b: { ra?: number; dec?: number }): boolean {
  if (a.ra == null || b.ra == null || a.dec == null || b.dec == null) return false
  const dRaH = ((((a.ra - b.ra) % 24) + 36) % 24) - 12
  return Math.hypot(dRaH * 15 * Math.cos((a.dec * Math.PI) / 180), a.dec - b.dec) < 1
}
