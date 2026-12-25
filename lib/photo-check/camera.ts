// What a camera adds to a photo, from two evenly lit photos and two dark, shortest ones; and how bright the
// sky was, from one night photo. The first is the photon transfer method: the noise of light itself grows with
// its square root, so the noise in two equal photos tells how many electrons one count stands for.
import type { Plane } from './photo'
import { median, spread } from './stars'

export interface CameraReading {
  /** Electrons per count */
  ePerAdu: number
  readNoiseE: number
  /** Counts the camera gives without any light */
  offsetAdu: number
  fullWellE: number
  /** Steps of twice the light between read noise and full */
  stops: number
  /** Average of the bright pair, percent of the way to full */
  flatPercent: number
}
export type CameraProblem = 'size' | 'flat-dark' | 'flat-full' | 'flats-differ' | 'bias-bright' | 'noise'

/** Average, and the noise of the difference, over small tiles so uneven light and stray pixels do not count. */
function pair(a: Plane, b: Plane): { mean: number; variance: number; meanA: number; meanB: number } {
  const T = 32
  const x0 = Math.floor(a.width / 4), x1 = Math.floor((a.width * 3) / 4), y0 = Math.floor(a.height / 4), y1 = Math.floor((a.height * 3) / 4)
  const vars: number[] = [], as: number[] = [], bs: number[] = []
  for (let y = y0; y + T <= y1; y += T) for (let x = x0; x + T <= x1; x += T) {
    const d: number[] = []
    let ta = 0, tb = 0
    for (let j = y; j < y + T; j++) for (let i = x; i < x + T; i++) {
      const p = a.data[j * a.width + i], q = b.data[j * a.width + i]
      d.push(p - q); ta += p; tb += q
    }
    const m = median(d), s = Math.max(spread(d, m), 1e-9)
    const keep = d.filter((v) => Math.abs(v - m) < 5 * s + 1)
    const mean = keep.reduce((t, v) => t + v, 0) / keep.length
    vars.push(keep.reduce((t, v) => t + (v - mean) ** 2, 0) / (keep.length - 1))
    as.push(ta / (T * T)); bs.push(tb / (T * T))
  }
  const v = median(vars), s = spread(vars, v), good = vars.filter((q) => Math.abs(q - v) <= 4 * s + 1e-12)
  const [meanA, meanB] = [median(as), median(bs)]
  return { mean: (meanA + meanB) / 2, variance: good.reduce((t, q) => t + q, 0) / good.length, meanA, meanB }
}

export function readCamera(flats: [Plane, Plane], darks: [Plane, Plane], full: number): CameraReading | CameraProblem {
  const all = [...flats, ...darks]
  if (all.some((p) => p.width !== all[0].width || p.height !== all[0].height) || all[0].width < 128 || all[0].height < 128) return 'size'
  const f = pair(...flats), d = pair(...darks)
  const light = f.mean - d.mean
  if (d.mean > full * 0.4) return 'bias-bright'
  if (light < (full - d.mean) * 0.05) return 'flat-dark'
  if (f.mean > full * 0.9) return 'flat-full'
  if (Math.abs(f.meanA - f.meanB) > 0.05 * light) return 'flats-differ'
  const grown = f.variance - d.variance
  if (!(grown > 0) || !(d.variance > 0)) return 'noise'
  // Both photos of a pair add their noise to the difference, hence the two averages above the line.
  const ePerAdu = (2 * light) / grown
  const readNoiseE = ePerAdu * Math.sqrt(d.variance / 2)
  const fullWellE = ePerAdu * (full - d.mean)
  return { ePerAdu, readNoiseE, offsetAdu: d.mean, fullWellE, stops: Math.log2(fullWellE / readNoiseE), flatPercent: (100 * light) / (full - d.mean) }
}

export type Band = 'lum' | 'color'
export interface SkySetup { ePerAdu: number; offsetAdu: number; exposureSec: number; pixelUm: number; focalMm: number; apertureMm: number; band: Band }
/**
 * Photons per second and square meter from a star of magnitude 0 (AB system: 3631 jansky) in a band:
 * 3631e-26 / Planck's constant, times the natural log of the band's edges.
 */
const PHOTONS = 5.48e10
/** Band edges in nanometers, and the share of light that a typical telescope and camera turn into electrons */
export const BANDS: Record<Band, { from: number; to: number; share: number; label: string }> = {
  lum: { from: 400, to: 700, share: 0.55, label: 'Mono camera, clear or luminance filter' },
  color: { from: 470, to: 630, share: 0.6, label: 'Color camera, no special filter' },
}
export interface SkyReading { mag: number; ePerSec: number; scaleArcsec: number }
/** Brightness of the sky background in magnitudes per square arcsecond. A higher number is a darker sky. */
export function readSky(level: number, s: SkySetup): SkyReading | null {
  const e = ((level - s.offsetAdu) * s.ePerAdu) / s.exposureSec
  const scaleArcsec = (206.265 * s.pixelUm) / s.focalMm
  const area = Math.PI * (s.apertureMm / 2000) ** 2
  const b = BANDS[s.band]
  if (!(e > 0) || !(area > 0) || !(scaleArcsec > 0)) return null
  return { ePerSec: e, scaleArcsec, mag: -2.5 * Math.log10(e / (scaleArcsec ** 2 * area * PHOTONS * Math.log(b.to / b.from) * b.share)) }
}
