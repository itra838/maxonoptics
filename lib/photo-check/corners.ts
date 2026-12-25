// Compares star size and shape across the picture, to tell tilt, spacing and tracking apart.
import { median, spread, type Star } from './stars'

export interface Zone {
  col: number
  row: number
  count: number
  fwhm: number | null
  hfr: number | null
  ecc: number | null
  /** How far the median could be off by chance */
  error: number
}
export type CornerCause = 'even' | 'tilt' | 'spacing' | 'both' | 'trailing' | 'few'
export interface Corners {
  zones: Zone[]
  cause: CornerCause
  /** Softest corner against the sharpest, percent larger. Null with too few stars. */
  tiltPercent: number | null
  /** The four corners together against the middle, percent larger */
  edgePercent: number | null
  softest: string | null
  sharpest: string | null
  /** Which way corner stars stretch, when they agree. out: away from the middle. around: circling it. */
  stretch: 'out' | 'around' | null
  /** All stars stretch the same way: 0 to 1 */
  sameWay: number
  /** Direction they share: degrees from horizontal */
  wayDeg: number
}

export const MIN_IN_ZONE = 6
/** Differences smaller than this are normal in good photos. Our own choice. */
const NOTABLE = 12
const NAMES: Record<string, string> = { '0,0': 'top left', '2,0': 'top right', '0,2': 'bottom left', '2,2': 'bottom right' }

export function checkCorners(stars: Star[], width: number, height: number): Corners {
  const zones: Zone[] = []
  for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) {
    const here = stars.filter((s) => Math.min(2, Math.floor((s.x * 3) / width)) === col && Math.min(2, Math.floor((s.y * 3) / height)) === row)
    const f = here.map((s) => s.fwhm)
    const ok = here.length >= MIN_IN_ZONE
    zones.push({
      col, row, count: here.length,
      fwhm: ok ? median(f) : null, hfr: ok ? median(here.map((s) => s.hfr)) : null, ecc: ok ? median(here.map((s) => s.ecc)) : null,
      error: ok ? (1.253 * spread(f)) / Math.sqrt(here.length) : Infinity,
    })
  }

  // Shared direction. Doubled angles, because a stretch to the left is a stretch to the right.
  const long = stars.filter((s) => s.ecc > 0.4)
  let u = 0, v = 0
  for (const s of long) { u += Math.cos(2 * s.angle); v += Math.sin(2 * s.angle) }
  const sameWay = long.length >= 12 ? Math.hypot(u, v) / long.length : 0
  let wayDeg = (Math.atan2(v, u) * 90) / Math.PI
  if (wayDeg < 0) wayDeg += 180

  // In the corners only, compared with the direction to the middle.
  const outer = long.filter((s) => Math.hypot((2 * s.x) / width - 1, (2 * s.y) / height - 1) > 0.9)
  let along = 0
  for (const s of outer) along += Math.cos(2 * (s.angle - Math.atan2(s.y - height / 2, s.x - width / 2)))
  along /= outer.length || 1
  const stretch = outer.length >= 12 && Math.abs(along) > 0.35 ? (along > 0 ? 'out' : 'around') : null

  const base = { zones, stretch, sameWay, wayDeg } as const
  const corners = zones.filter((z) => z.col !== 1 && z.row !== 1), middle = zones[4]
  const eccentric = median(stars.map((s) => s.ecc))
  const trailing = sameWay > 0.6 && eccentric > 0.5
  if (corners.some((z) => z.fwhm === null) || middle.fwhm === null) {
    return { ...base, cause: trailing ? 'trailing' : 'few', tiltPercent: null, edgePercent: null, softest: null, sharpest: null }
  }
  const order = [...corners].sort((a, b) => a.fwhm! - b.fwhm!)
  const lo = order[0], hi = order[3]
  const mean = corners.reduce((t, z) => t + z.fwhm!, 0) / 4
  const tiltPercent = 100 * (hi.fwhm! / lo.fwhm! - 1), edgePercent = 100 * (mean / middle.fwhm! - 1)
  // A difference counts when it is large enough to matter and too large for chance.
  const tilt = tiltPercent > NOTABLE && hi.fwhm! - lo.fwhm! > 3 * Math.hypot(hi.error, lo.error)
  const spacing = edgePercent > NOTABLE && mean - middle.fwhm! > 3 * Math.hypot(middle.error, ...corners.map((z) => z.error / 4))
  const cause: CornerCause = tilt && spacing ? 'both' : tilt ? 'tilt' : spacing ? 'spacing' : trailing ? 'trailing' : 'even'
  return { ...base, cause, tiltPercent, edgePercent, softest: NAMES[`${hi.col},${hi.row}`], sharpest: NAMES[`${lo.col},${lo.row}`] }
}
