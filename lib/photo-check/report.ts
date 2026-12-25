// Everything the page shows about one photo, measured in one go.
import { checkCorners, type Corners } from './corners'
import type { Frame } from './night'
import { factsOf, measurePlane, noisePlane, type Facts, type Photo, type Plane } from './photo'
import { curvesOf, drawPart, numbersOf, preview, type ChannelStats, type Curve, type Histogram, type Picture } from './picture'
import { positionOf, type SkyPosition } from './position'
import { backgroundOf, findStars, median, type Star, type StarField } from './stars'

export interface StarSummary {
  count: number
  measured: number
  saturated: number
  fwhm: number | null
  hfr: number | null
  ecc: number | null
  /** Width on the sky, when the file names pixel size and focal length */
  arcsec: number | null
}
export interface Report {
  name: string
  format: Photo['format']
  width: number
  height: number
  color: boolean
  white: number
  facts: Facts
  /** What the file says besides the picture */
  notes: [string, string][]
  histogram: Histogram[]
  stats: ChannelStats[]
  stars: StarSummary
  /** The stars measured, brightest first, for marking them on the picture */
  marks: Pick<Star, 'x' | 'y' | 'fwhm'>[]
  corners: Corners
  crops: Picture[]
  position: SkyPosition | null
  /** Sky background in counts, on untouched pixels of one color */
  skyLevel: number
  picture: Picture
}

const summary = (s: StarField, f: Facts): StarSummary => {
  const ok = s.stars.length >= 3
  const fwhm = ok ? median(s.stars.map((x) => x.fwhm)) : null
  return {
    count: s.count, measured: s.stars.length, saturated: s.saturated, fwhm,
    hfr: ok ? median(s.stars.map((x) => x.hfr)) : null, ecc: ok ? median(s.stars.map((x) => x.ecc)) : null,
    arcsec: fwhm && f.pixelUm && f.focalMm ? (fwhm * 206.265 * f.pixelUm) / f.focalMm : null,
  }
}

export const CROP = 220
/** The middle and the edges side by side, at full size. Outer crops hug the edges, where faults show first. */
export function cropsOf(p: Photo, curves: Curve[]): Picture[] {
  const n = Math.min(CROP, Math.floor(p.width / 3), Math.floor(p.height / 3))
  return [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => drawPart(p, curves, Math.round((c * (p.width - n)) / 2), Math.round((r * (p.height - n)) / 2), n, n, n)))
}

/** A finished picture is already bright; a raw one is almost black. */
export const needsBrightening = (p: Photo) => p.format === 'FITS' || p.format === 'XISF' || p.white === 65535

export function reportOn(p: Photo, brighten: boolean): { report: Report; plane: Plane } {
  const facts = factsOf(p.header), plane = measurePlane(p), field = findStars(plane, p.white)
  const curves = curvesOf(p, brighten)
  return {
    plane,
    report: {
      name: p.name, format: p.format, width: p.width, height: p.height, color: p.planes.length === 3 || p.bayer !== null, white: p.white, facts,
      notes: Object.entries(p.header).slice(0, 400).map(([k, v]) => [k, String(v).slice(0, 200)]),
      ...numbersOf(p), stars: summary(field, facts), marks: field.stars.slice(0, 600).map(({ x, y, fwhm }) => ({ x, y, fwhm })),
      corners: checkCorners(field.stars, p.width, p.height), crops: cropsOf(p, curves),
      position: positionOf(p.header, p.width, p.height, facts.pixelUm, facts.focalMm),
      skyLevel: backgroundOf(noisePlane(p)).median, picture: preview(p, curves),
    },
  }
}

export function frameOf(p: Photo): Frame {
  const facts = factsOf(p.header), field = findStars(measurePlane(p), p.white), s = summary(field, facts)
  const { kind, filter, start, startText, exposureSec, sensorC, target } = facts
  return { name: p.name, width: p.width, height: p.height, facts: { kind, filter, start, startText, exposureSec, sensorC, target }, stars: s.count, measured: s.measured, fwhm: s.fwhm, hfr: s.hfr, ecc: s.ecc, sky: (100 * field.background.median) / p.white }
}

/** The brightest patch of light, which is the star someone took the photo for */
export function brightest({ data, width: w, height: h }: Plane): { x: number; y: number } {
  const cell = Math.max(4, Math.round(Math.min(w, h) / 200))
  let top = -Infinity, bx = w / 2, by = h / 2
  const cols = Math.floor(w / cell), rows = Math.floor(h / cell)
  const sums = new Float64Array(cols * rows)
  for (let y = 0; y < rows * cell; y++) for (let x = 0; x < cols * cell; x++) sums[Math.floor(y / cell) * cols + Math.floor(x / cell)] += data[y * w + x]
  for (let r = 1; r < rows - 1; r++) for (let c = 1; c < cols - 1; c++) {
    let t = 0
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) t += sums[(r + j) * cols + c + i]
    if (t > top) { top = t; bx = (c + 0.5) * cell; by = (r + 0.5) * cell }
  }
  return centerOn({ data, width: w, height: h }, bx, by, cell * 4)
}

/** Moves to the center of the light near a point, so a rough click is enough */
export function centerOn({ data, width: w, height: h }: Plane, x: number, y: number, r: number): { x: number; y: number } {
  for (let k = 0; k < 6; k++) {
    const x0 = Math.max(0, Math.round(x - r)), x1 = Math.min(w - 1, Math.round(x + r)), y0 = Math.max(0, Math.round(y - r)), y1 = Math.min(h - 1, Math.round(y + r))
    const v: number[] = []
    let top = 0
    const step = Math.max(1, Math.floor(r / 20))
    for (let j = y0; j <= y1; j += step) for (let i = x0; i <= x1; i += step) v.push(data[j * w + i])
    const sky = median(v)
    for (const q of v) top = Math.max(top, q)
    const floor = sky + (top - sky) * 0.3
    let s = 0, sx = 0, sy = 0
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const q = data[j * w + i] - floor
      if (q > 0) { s += q; sx += q * i; sy += q * j }
    }
    if (!s) break
    const nx = sx / s, ny = sy / s
    const still = Math.hypot(nx - x, ny - y) < 0.3
    x = nx; y = ny
    if (still) break
  }
  return { x, y }
}
