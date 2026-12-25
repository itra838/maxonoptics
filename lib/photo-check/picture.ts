// Turns the counts of a photo into something to look at. An unprocessed astronomy photo is almost black,
// so the background is lifted with a midtones curve, each color on its own. The measurements never use this.
import type { Photo, Plane, Samples } from './photo'
import { median, spread } from './stars'

export interface Curve { black: number; mid: number; white: number }
export interface Picture { width: number; height: number; rgba: Uint8ClampedArray<ArrayBuffer>; /** Photo pixels per picture pixel */ scale: number }
export interface Histogram { name: string; bins: number[] }
export interface ChannelStats { name: string; mean: number; median: number; deviation: number; min: number; max: number; clippedPercent: number }

const midtones = (m: number, x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : ((m - 1) * x) / ((2 * m - 1) * x - m))

function sampleOf(p: Samples, width: number, height: number, bayer: string | null, color: string): Float64Array {
  const at = bayer ? [0, 1, 2, 3].filter((i) => bayer[i] === color) : null
  const cell = at ? 2 : 1
  const cw = Math.floor(width / cell), ch = Math.floor(height / cell)
  const step = Math.max(1, Math.floor(Math.sqrt((cw * ch) / 60000)))
  const out: number[] = []
  for (let y = 0, k = 0; y < ch; y += step, k++) for (let x = k % step; x < cw; x += step) for (const i of at ?? [0]) out.push(p[(y * cell + (i >> 1)) * width + x * cell + (i & 1)])
  return Float64Array.from(out)
}

export const channelsOf = (p: Photo): string[] => (p.bayer || p.planes.length === 3 ? ['Red', 'Green', 'Blue'] : ['Gray'])
const planeFor = (p: Photo, c: number) => p.planes[p.planes.length === 3 ? c : 0]

/** A curve for each color. Finished photos are shown as they are. */
export function curvesOf(p: Photo, brighten: boolean): Curve[] {
  return channelsOf(p).map((name, c) => {
    if (!brighten) return { black: 0, mid: 0.5, white: p.white }
    const v = sampleOf(planeFor(p, c), p.width, p.height, p.bayer, name[0])
    const m = median(v), s = spread(v, m)
    const black = Math.max(0, m - 2.8 * s)
    const x = Math.max(1e-6, (m - black) / (p.white - black))
    // Chosen so the sky background lands at 18% gray.
    return { black, mid: Math.min(0.5, midtones(0.18, x)), white: p.white }
  })
}

const table = (c: Curve) => {
  const t = new Uint8ClampedArray(4097)
  for (let i = 0; i <= 4096; i++) t[i] = 255 * midtones(c.mid, i / 4096)
  return t
}
/** The curve is steep near black, so its table is read by square root to keep the shadows smooth. */
const rootTable = (c: Curve) => {
  const t = table(c)
  for (let i = 0; i <= 4096; i++) t[i] = 255 * midtones(c.mid, (i / 4096) ** 2)
  return t
}

/** A part of the photo at a given size. Color sensors are shown with each 2 by 2 block as one colored point. */
export function drawPart(p: Photo, curves: Curve[], x0: number, y0: number, w: number, h: number, outW: number): Picture {
  const scale = Math.max(p.bayer && outW < w ? 2 : 0, w / outW)
  const W = Math.max(1, Math.round(w / scale)), H = Math.max(1, Math.round(h / scale))
  const rgba = new Uint8ClampedArray(W * H * 4)
  const tables = curves.map(rootTable)
  const taps = Math.max(1, Math.min(4, Math.round(scale / (p.bayer ? 2 : 1))))
  const where = p.bayer ? ['R', 'G', 'B'].map((c) => p.bayer!.indexOf(c)) : null
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4
    rgba[o + 3] = 255
    for (let c = 0; c < curves.length; c++) {
      const src = planeFor(p, c)
      let t = 0, n = 0
      for (let j = 0; j < taps; j++) for (let i = 0; i < taps; i++) {
        let px = Math.floor(x0 + (x + (i + 0.5) / taps) * scale), py = Math.floor(y0 + (y + (j + 0.5) / taps) * scale)
        if (where) {
          px = (px & ~1) + (where[c] & 1)
          py = (py & ~1) + (where[c] >> 1)
        }
        if (px < 0 || py < 0 || px >= p.width || py >= p.height) continue
        t += src[py * p.width + px]
        n++
      }
      const k = curves[c]
      const v = n ? Math.min(1, Math.max(0, (t / n - k.black) / (k.white - k.black))) : 0
      rgba[o + c] = tables[c][Math.round(Math.sqrt(v) * 4096)]
    }
    if (curves.length === 1) rgba[o + 1] = rgba[o + 2] = rgba[o]
  }
  return { width: W, height: H, rgba, scale }
}

export const preview = (p: Photo, curves: Curve[], edge = 1600) => drawPart(p, curves, 0, 0, p.width, p.height, Math.min(p.width, Math.round(edge * Math.min(1, p.width / p.height))))

export const BINS = 128
/** Every pixel counted, with the numbers people compare between photos. */
export function numbersOf(p: Photo): { histogram: Histogram[]; stats: ChannelStats[] } {
  const histogram: Histogram[] = [], stats: ChannelStats[] = []
  channelsOf(p).forEach((name, c) => {
    const src = planeFor(p, c), letter = name[0]
    const take = p.bayer ? [0, 1, 2, 3].filter((i) => p.bayer![i] === letter) : null
    const step = take ? 2 : 1
    const bins = new Array<number>(BINS).fill(0)
    let n = 0, sum = 0, squares = 0, min = Infinity, max = -Infinity, clipped = 0
    for (const k of take ?? [0]) for (let y = k >> 1; y < p.height; y += step) for (let x = k & 1; x < p.width; x += step) {
      const v = src[y * p.width + x]
      n++
      sum += v
      squares += v * v
      if (v < min) min = v
      if (v > max) max = v
      if (v >= p.white * 0.999) clipped++
      bins[Math.min(BINS - 1, Math.max(0, Math.floor((v / p.white) * BINS)))]++
    }
    const mean = sum / n
    histogram.push({ name, bins })
    stats.push({ name, mean, median: median(sampleOf(src, p.width, p.height, p.bayer, letter)), deviation: Math.sqrt(Math.max(0, squares / n - mean * mean)), min, max, clippedPercent: (100 * clipped) / n })
  })
  return { histogram, stats }
}

/** A measured plane cut to a square around a point, for looking at one star */
export function cut(p: Plane, x: number, y: number, r: number): Plane | null {
  const X = Math.round(x) - r, Y = Math.round(y) - r, n = 2 * r + 1
  if (X < 0 || Y < 0 || X + n > p.width || Y + n > p.height) return null
  const data = new Float32Array(n * n)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) data[j * n + i] = p.data[(Y + j) * p.width + X + i]
  return { data, width: n, height: n }
}
