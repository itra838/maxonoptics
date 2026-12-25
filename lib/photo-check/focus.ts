// Reads the three spikes a Bahtinov mask draws on a bright star. In focus, the middle spike runs through
// the point where the outer two cross. Out of focus it moves to one side.
import type { Plane } from './photo'
import { median, spread } from './stars'

/** x cos(angle) + y sin(angle) = offset, measured from the middle of the cut-out */
export interface Spike { angle: number; offset: number; /** Uncertainty of the offset, pixels */ error: number }
export interface MaskReading {
  /** Middle spike in second place */
  spikes: [Spike, Spike, Spike]
  crossing: { x: number; y: number }
  /** Distance of the middle spike from the crossing, pixels. The sign says which side. */
  offset: number
  error: number
}

const RAD = Math.PI / 180

/** Evens out the round glow of the star, so only the spikes are left. */
function flatten({ data, width: n }: Plane): Float32Array {
  const c = (n - 1) / 2
  const rings: number[][] = Array.from({ length: Math.ceil(c * 1.5) + 1 }, () => [])
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) rings[Math.round(Math.hypot(x - c, y - c))].push(data[y * n + x])
  const mid = rings.map((r) => (r.length ? median(r) : 0)), dev = rings.map((r, i) => (r.length ? spread(r, mid[i]) : 0))
  const floor = median(dev.slice(Math.floor(c * 0.7), Math.floor(c))) || 1
  const out = new Float32Array(n * n)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const r = Math.round(Math.hypot(x - c, y - c))
    // The root keeps the bright core from drowning the faint ends of the spikes.
    out[y * n + x] = Math.sqrt(Math.max(0, data[y * n + x] - mid[r]) / floor)
  }
  return out
}

export function readMask(plane: Plane): MaskReading | null {
  const n = plane.width, c = (n - 1) / 2
  const img = flatten(plane)
  const at = (x: number, y: number) => {
    const i = Math.floor(x), j = Math.floor(y)
    if (i < 0 || j < 0 || i >= n - 1 || j >= n - 1) return 0
    const u = x - i, v = y - j, k = j * n + i
    return (img[k] * (1 - u) + img[k + 1] * u) * (1 - v) + (img[k + n] * (1 - u) + img[k + n + 1] * u) * v
  }
  const near = c * 0.12, far = c * 0.95, reach = Math.round(c * 0.2)
  const sum = (deg: number, off: number) => {
    const ca = Math.cos(deg * RAD), sa = Math.sin(deg * RAD)
    let t = 0
    for (let s = near; s < far; s++) t += Math.min(4, at(c + off * ca - s * sa, c + off * sa + s * ca)) + Math.min(4, at(c + off * ca + s * sa, c + off * sa - s * ca))
    return t / (2 * (far - near))
  }
  const best = Array.from({ length: 180 }, (_, deg) => {
    let top = 0, where = 0
    for (let o = -reach; o <= reach; o++) {
      const v = sum(deg, o)
      if (v > top) { top = v; where = o }
    }
    return { deg, top, where }
  })
  const level = median(best.map((b) => b.top)), noise = spread(best.map((b) => b.top), level) || 1e-6
  const peaks: typeof best = []
  for (const b of [...best].sort((p, q) => q.top - p.top)) {
    if (peaks.length === 3 || b.top < level + 3 * noise || b.top < level * 1.25) break
    if (peaks.every((p) => Math.min(Math.abs(p.deg - b.deg), 180 - Math.abs(p.deg - b.deg)) >= 8)) peaks.push(b)
  }
  if (peaks.length < 3) return null

  // Each spike is then followed from end to end, and a line is drawn through its middle.
  const spikes = peaks.map((p) => {
    let deg = p.deg, off = p.where, error = 1
    for (let round = 0; round < 6; round++) {
      const ca = Math.cos(deg * RAD), sa = Math.sin(deg * RAD), half = round < 2 ? 6 : 4
      let S = 0, Ss = 0, Sss = 0, So = 0, Sso = 0
      const pts: [number, number, number][] = []
      for (let s = -far; s <= far; s++) {
        if (Math.abs(s) < near) continue
        let w = 0, m = 0
        for (let d = -half; d <= half; d += 0.5) {
          const v = at(c + (off + d) * ca - s * sa, c + (off + d) * sa + s * ca)
          w += v; m += v * d
        }
        if (w <= 0) continue
        const d = m / w
        pts.push([s, d, w])
        S += w; Ss += w * s; Sss += w * s * s; So += w * d; Sso += w * s * d
      }
      const det = S * Sss - Ss * Ss
      if (!(det > 0)) break
      const slope = (S * Sso - Ss * So) / det, shift = (So - slope * Ss) / S
      let e = 0
      for (const [s, d, w] of pts) e += w * (d - shift - slope * s) ** 2
      error = Math.sqrt(e / S / Math.max(1, pts.length - 2))
      deg -= Math.atan(slope) / RAD
      off += shift
    }
    return { angle: ((deg % 180) + 180) % 180, offset: ((deg % 360) + 360) % 360 >= 180 ? -off : off, error }
  }).sort((a, b) => a.angle - b.angle)

  // The widest gap between directions lies outside the fan, so the spike opposite it is the middle one.
  const gaps = [spikes[1].angle - spikes[0].angle, spikes[2].angle - spikes[1].angle, spikes[0].angle + 180 - spikes[2].angle]
  const k = gaps.indexOf(Math.max(...gaps))
  const [a, m, b] = [spikes[(k + 1) % 3], spikes[(k + 2) % 3], spikes[k]]
  const between = (p: Spike, q: Spike) => { const d = Math.abs(p.angle - q.angle); return Math.min(d, 180 - d) }
  if (between(a, m) > 50 || between(m, b) > 50 || Math.abs(between(a, m) - between(m, b)) > 12) return null
  const [ca, sa, cb, sb] = [Math.cos(a.angle * RAD), Math.sin(a.angle * RAD), Math.cos(b.angle * RAD), Math.sin(b.angle * RAD)]
  const det = ca * sb - sa * cb
  const x = (a.offset * sb - b.offset * sa) / det, y = (ca * b.offset - cb * a.offset) / det
  const offset = m.offset - (x * Math.cos(m.angle * RAD) + y * Math.sin(m.angle * RAD))
  return { spikes: [a, m, b], crossing: { x, y }, offset, error: Math.hypot(m.error, a.error, b.error) }
}

/**
 * Focuser travel behind an offset, in microns. The factor comes from computed star images of a round mask with
 * slats 20 degrees apart, at f/5, f/6 and f/10: it returned 30 to 150 microns of travel to within 10%. Masks
 * with other angles differ, and far from focus the true travel is larger.
 */
export const travelUm = (offsetPx: number, pixelUm: number, fRatio: number) => 1.57 * Math.abs(offsetPx) * pixelUm * fRatio
/** Depth of focus either way in green light: a quarter wave of error at the edge of the lens or mirror */
export const depthUm = (fRatio: number) => 2 * 0.55 * fRatio * fRatio
