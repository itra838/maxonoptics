// A star far out of focus shows the telescope's opening as a ring. The dark middle is the shadow of the
// secondary mirror. When the mirrors are lined up, both circles share one center.
import type { Plane } from './photo'
import { median, spread } from './stars'

export interface Circle { x: number; y: number; r: number }
export interface RingReading {
  outer: Circle
  inner: Circle
  /** Distance between the centers, percent of the outer radius */
  offPercent: number
  /** How far that could be off, percent */
  error: number
  /** Where the dark middle sits, degrees from the right, counting down the picture */
  towardsDeg: number
}
export type RingProblem = 'small' | 'no-hole' | 'cut' | 'no-ring'

function circle(pts: [number, number][]): { c: Circle; rms: number; n: number } | null {
  let keep = pts
  for (let round = 0; ; round++) {
    let sx = 0, sy = 0
    for (const [x, y] of keep) { sx += x; sy += y }
    const n = keep.length
    if (n < 24) return null
    const mx = sx / n, my = sy / n
    let uu = 0, vv = 0, uv = 0, up = 0, vp = 0, p = 0
    for (const [x, y] of keep) {
      const u = x - mx, v = y - my, q = u * u + v * v
      uu += u * u; vv += v * v; uv += u * v; up += u * q; vp += v * q; p += q
    }
    const det = 2 * (uu * vv - uv * uv)
    if (!(det > 0)) return null
    const a = (up * vv - vp * uv) / det, b = (vp * uu - up * uv) / det
    const c = { x: mx + a, y: my + b, r: Math.sqrt(a * a + b * b + p / n) }
    const off = keep.map(([x, y]) => Math.hypot(x - c.x, y - c.y) - c.r)
    const rms = Math.sqrt(off.reduce((t, d) => t + d * d, 0) / n)
    if (round === 4) return { c, rms, n }
    const limit = Math.max(0.5, 2.5 * spread(off))
    keep = keep.filter((_, i) => Math.abs(off[i]) < limit)
  }
}

export function readRing(plane: Plane): RingReading | RingProblem {
  const n = plane.width
  const edge: number[] = []
  for (let i = 0; i < n; i++) edge.push(plane.data[i], plane.data[(n - 1) * n + i], plane.data[i * n], plane.data[i * n + n - 1])
  const sky = median(edge), noise = spread(edge, sky) || 1
  const lit = Float64Array.from(plane.data).filter((v) => v > sky + 5 * noise)
  if (lit.length < 60) return 'no-ring'
  // The level of the ring itself, without the faint light around it.
  const bright = lit.sort()[Math.floor(lit.length * 0.9)]
  const half = sky + (median(lit.filter((v) => v > sky + 0.5 * (bright - sky))) - sky) / 2
  let area = 0, cx = 0, cy = 0
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (plane.data[y * n + x] > half) { area++; cx += x; cy += y }
  cx /= area; cy /= area
  const guess = Math.sqrt(area / Math.PI)
  if (guess < 9) return 'small'

  // Air makes the ring boil, so it is smoothed a little before its edges are read.
  const k = Math.max(1, Math.round(guess / 25))
  const smooth = (x: number, y: number) => {
    let t = 0, m = 0
    for (let j = -k; j <= k; j++) for (let i = -k; i <= k; i++) {
      const X = Math.round(x) + i, Y = Math.round(y) + j
      if (X >= 0 && Y >= 0 && X < n && Y < n) { t += plane.data[Y * n + X]; m++ }
    }
    return m ? t / m : sky
  }
  const outer: [number, number][] = [], inner: [number, number][] = []
  const far = Math.min(cx, cy, n - 1 - cx, n - 1 - cy)
  if (far < guess * 1.1) return 'cut'
  // The darkest place near the middle. The very center can hold a bright dot, made by the edge of the shadow.
  let hx = cx, hy = cy, low = Infinity
  for (let y = -0.35 * guess; y <= 0.35 * guess; y++) for (let x = -0.35 * guess; x <= 0.35 * guess; x++) {
    const v = smooth(cx + x, cy + y)
    if (v < low) { low = v; hx = cx + x; hy = cy + y }
  }
  const hollow = low < half
  for (let d = 0; d < 360; d += 2) {
    const u = Math.cos((d * Math.PI) / 180), v = Math.sin((d * Math.PI) / 180)
    let last = smooth(cx + far * u, cy + far * v)
    for (let r = far - 0.5; r > 0; r -= 0.5) {
      const now = smooth(cx + r * u, cy + r * v)
      if (now > half && last <= half) {
        const q = r + 0.5 * (1 - (half - last) / (now - last))
        outer.push([cx + q * u, cy + q * v])
        break
      }
      last = now
    }
    if (!hollow) continue
    last = low
    for (let r = 0.5; r < far; r += 0.5) {
      const now = smooth(hx + r * u, hy + r * v)
      if (now > half && last <= half) {
        const q = r - 0.5 * (1 - (half - last) / (now - last))
        inner.push([hx + q * u, hy + q * v])
        break
      }
      last = now
    }
  }
  const o = circle(outer)
  if (!o || o.rms > 0.15 * o.c.r) return 'no-ring'
  if (!hollow) return 'no-hole'
  const i = circle(inner)
  if (!i || i.c.r < 2 || i.c.r > 0.75 * o.c.r) return 'no-hole'
  const dx = i.c.x - o.c.x, dy = i.c.y - o.c.y
  return {
    outer: o.c, inner: i.c,
    offPercent: (100 * Math.hypot(dx, dy)) / o.c.r,
    error: (100 * Math.hypot(o.rms * Math.sqrt(2 / o.n), i.rms * Math.sqrt(2 / i.n))) / o.c.r,
    towardsDeg: (Math.atan2(dy, dx) * 180) / Math.PI,
  }
}
