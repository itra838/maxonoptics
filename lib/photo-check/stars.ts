// Finds the stars of a photo and measures their size and shape.
// Size: half-flux radius (the circle that holds half of a star's light) and FWHM (width at half height).
// Shape: from Gaussian-weighted second moments, repeated until the weight matches the star, so noise
// and neighbors far from the core count little.
import type { Plane } from './photo'

export interface Star {
  x: number
  y: number
  /** Brightest pixel above the background */
  peak: number
  flux: number
  /** Half-flux radius, pixels */
  hfr: number
  /** Full width at half maximum, pixels, averaged over the long and short side */
  fwhm: number
  /** 0 is round; 0.6 means the short side is 80% of the long side */
  ecc: number
  /** Direction of the long side: radians from the x axis towards the y axis (down), 0 to pi */
  angle: number
}
export interface Background { level: Float32Array; noise: Float32Array; cols: number; rows: number; cell: number; median: number; sigma: number }
export interface StarField {
  /** Stars good enough to measure, brightest first */
  stars: Star[]
  /** All stars found, with the burnt-out ones */
  count: number
  saturated: number
  background: Background
}

const FWHM_PER_SIGMA = 2 * Math.sqrt(2 * Math.log(2))
const MAX_MEASURED = 1500

/** The k-th smallest value. Reorders the array. */
function select(a: Float64Array, k: number): number {
  let lo = 0, hi = a.length - 1
  while (hi > lo) {
    const p = a[(lo + hi) >> 1]
    let i = lo, j = hi
    while (i <= j) {
      while (a[i] < p) i++
      while (a[j] > p) j--
      if (i <= j) {
        const t = a[i]
        a[i++] = a[j]
        a[j--] = t
      }
    }
    if (k <= j) hi = j
    else if (k >= i) lo = i
    else break
  }
  return a[k]
}
export function median(values: ArrayLike<number>): number {
  const n = values.length
  if (!n) return NaN
  const a = Float64Array.from(values), k = n >> 1
  const high = select(a, k)
  if (n % 2) return high
  let low = -Infinity
  for (let i = 0; i < k; i++) if (a[i] > low) low = a[i]
  return (low + high) / 2
}
/** Spread that a few odd values cannot move; equals the standard deviation for normal noise */
export function spread(values: ArrayLike<number>, mid = median(values)): number {
  const off = new Float64Array(values.length)
  for (let i = 0; i < off.length; i++) off[i] = Math.abs(values[i] - mid)
  return 1.4826 * median(off)
}

function clipped(v: Float64Array): [number, number] {
  let mid = median(v), sd = spread(v, mid), keep = v
  for (let k = 0; k < 3 && sd > 0; k++) {
    const next = keep.filter((x) => Math.abs(x - mid) < 3 * sd)
    if (next.length === keep.length || next.length < 16) break
    keep = next
    mid = median(keep)
    sd = spread(keep, mid)
  }
  // Whole-number files can have a spread of zero in a quiet cell.
  if (sd === 0) {
    let t = 0
    for (const x of keep) t += (x - mid) ** 2
    sd = Math.sqrt(t / keep.length)
  }
  return [mid, sd]
}

export function backgroundOf({ data, width, height }: Plane, cell = 64): Background {
  const cols = Math.max(1, Math.round(width / cell)), rows = Math.max(1, Math.round(height / cell))
  const level = new Float32Array(cols * rows), noise = new Float32Array(cols * rows)
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x0 = Math.floor((c * width) / cols), x1 = Math.floor(((c + 1) * width) / cols)
      const y0 = Math.floor((r * height) / rows), y1 = Math.floor(((r + 1) * height) / rows)
      const step = Math.max(1, Math.floor(Math.sqrt(((x1 - x0) * (y1 - y0)) / 450)))
      const v: number[] = []
      // Rows are shifted against each other so a color pattern cannot line up with the grid.
      for (let y = y0, k = 0; y < y1; y += step, k++) for (let x = x0 + (k % step); x < x1; x += step) v.push(data[y * width + x])
      ;[level[r * cols + c], noise[r * cols + c]] = clipped(Float64Array.from(v))
    }
  }
  // A bright star or galaxy can fill a cell, so each takes the median of its neighborhood.
  const smooth = (src: Float32Array) => src.map((_, i) => {
    const r = Math.floor(i / cols), c = i % cols, near: number[] = []
    for (let y = Math.max(0, r - 1); y <= Math.min(rows - 1, r + 1); y++) for (let x = Math.max(0, c - 1); x <= Math.min(cols - 1, c + 1); x++) near.push(src[y * cols + x])
    return median(near)
  })
  const l = smooth(level), n = smooth(noise)
  return { level: l, noise: n, cols, rows, cell, median: median(l), sigma: median(n) }
}

/** Reads the mesh between its cell centers. */
function sampler(b: Background, width: number, height: number) {
  const { cols, rows } = b
  return (mesh: Float32Array, x: number, y: number) => {
    const u = Math.min(cols - 1, Math.max(0, ((x + 0.5) * cols) / width - 0.5)), v = Math.min(rows - 1, Math.max(0, ((y + 0.5) * rows) / height - 0.5))
    const c = Math.min(cols - 1, Math.floor(u)), r = Math.min(rows - 1, Math.floor(v))
    const c1 = Math.min(cols - 1, c + 1), r1 = Math.min(rows - 1, r + 1), fu = u - c, fv = v - r
    return (mesh[r * cols + c] * (1 - fu) + mesh[r * cols + c1] * fu) * (1 - fv) + (mesh[r1 * cols + c] * (1 - fu) + mesh[r1 * cols + c1] * fu) * fv
  }
}

/** Where the camera stops counting. Many cameras stop below the file's own limit. */
export function saturationOf({ data }: Plane, white: number): number {
  let top = 0, at = 0
  for (let i = 0; i < data.length; i++) {
    if (data[i] > top) { top = data[i]; at = 1 } else if (data[i] === top) at++
  }
  return at >= 12 && top > white * 0.05 ? Math.min(top, white) * 0.985 : white * 0.985
}

export function findStars(plane: Plane, white: number, threshold = 5.6): StarField {
  const { data, width: w, height: h } = plane
  const b = backgroundOf(plane)
  const at = sampler(b, w, h)
  const limit = saturationOf(plane, white)

  // A light 1-2-1 blur lifts faint stars out of the noise.
  const diff = Float32Array.from(data)
  for (let y = 1; y < h - 1; y++) for (let i = y * w + 1; i < y * w + w - 1; i++) {
    diff[i] = (4 * data[i] + 2 * (data[i - 1] + data[i + 1] + data[i - w] + data[i + w]) + data[i - w - 1] + data[i - w + 1] + data[i + w - 1] + data[i + w + 1]) / 16
  }
  // How much noise is left is measured, not assumed: filled-in color pixels and processed photos blur less.
  const left = backgroundOf({ data: diff, width: w, height: h }).noise
  for (let y = 0; y < h; y++) diff[y * w] = diff[y * w + w - 1] = 0
  diff.fill(0, 0, w)
  diff.fill(0, (h - 1) * w)
  for (let y = 1; y < h - 1; y++) {
    // The mesh is smooth, so it is read every 16 pixels and drawn straight in between.
    for (let x = 1; x < w - 1; x += 16) {
      const end = Math.min(w - 1, x + 16)
      const l0 = at(b.level, x, y), l1 = at(b.level, end, y), n0 = at(left, x, y), n1 = at(left, end, y)
      for (let q = x; q < end; q++) {
        const i = y * w + q, f = (q - x) / (end - x)
        diff[i] -= l0 + (l1 - l0) * f + threshold * (n0 + (n1 - n0) * f)
      }
    }
  }

  const seen = new Uint8Array(w * h)
  const stack: number[] = []
  const found: { x: number; y: number; peak: number; area: number; burnt: boolean }[] = []
  let saturated = 0, count = 0
  for (let start = 0; start < diff.length; start++) {
    if (diff[start] <= 0 || seen[start]) continue
    seen[start] = 1
    stack.push(start)
    let area = 0, sx = 0, sy = 0, sw = 0, top = 0, topAt = start, burnt = 0, edge = false
    while (stack.length) {
      const i = stack.pop()!
      const x = i % w, y = (i - x) / w
      area++
      const v = diff[i]
      sx += v * x; sy += v * y; sw += v
      if (data[i] > top) { top = data[i]; topAt = i }
      if (data[i] >= limit) burnt++
      if (x <= 2 || y <= 2 || x >= w - 3 || y >= h - 3) edge = true
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const j = i + dy * w + dx
        if (j >= 0 && j < diff.length && diff[j] > 0 && !seen[j]) {
          seen[j] = 1
          stack.push(j)
        }
      }
    }
    if (area < 4 || edge) continue
    const tx = topAt % w, ty = (topAt - tx) / w
    const level = at(b.level, tx, ty), peak = top - level
    // A hot pixel stands alone. The light of a star always spills into the pixels around it.
    const ring = (data[topAt - 1] + data[topAt + 1] + data[topAt - w] + data[topAt + w]) / 4 - level
    if (ring < 0.12 * peak) continue
    count++
    if (burnt > 1) saturated++
    found.push({ x: sx / sw, y: sy / sw, peak, area, burnt: burnt > 1 })
  }

  found.sort((p, q) => q.peak * Math.sqrt(q.area) - p.peak * Math.sqrt(p.area))
  const stars: Star[] = []
  const grid = new Map<number, typeof found>()
  const key = (x: number, y: number) => Math.floor(y / 64) * 4096 + Math.floor(x / 64)
  for (const f of found) grid.set(key(f.x, f.y), [...(grid.get(key(f.x, f.y)) ?? []), f])
  for (const f of found) {
    if (stars.length >= MAX_MEASURED) break
    if (f.burnt || f.peak < 8 * at(b.noise, f.x, f.y)) continue
    const s = measure(plane, f.x, f.y, at(b.level, f.x, f.y), Math.sqrt(f.area / Math.PI))
    if (!s) continue
    // Two stars that touch would read as one long star.
    let crowded = false
    for (let dy = -64; dy <= 64 && !crowded; dy += 64) for (let dx = -64; dx <= 64; dx += 64) {
      if (grid.get(key(f.x + dx, f.y + dy))?.some((o) => o !== f && o.peak > 0.1 * f.peak && Math.hypot(o.x - f.x, o.y - f.y) < Math.max(4, 2.5 * s.fwhm))) crowded = true
    }
    if (!crowded) stars.push({ ...s, peak: f.peak })
  }
  return { stars, count, saturated, background: b }
}

/** Size and shape of the star near a point, or null when there is nothing star-like there. */
export function measure({ data, width: w, height: h }: Plane, x0: number, y0: number, level: number, radius: number): Omit<Star, 'peak'> | null {
  let x = x0, y = y0
  let a = Math.max(0.8, (radius * radius) / 3), d = a, c = 0
  for (let k = 0; k < 40; k++) {
    const R = Math.min(60, Math.ceil(3.5 * Math.sqrt(Math.max(a, d))) + 1)
    const X = Math.round(x), Y = Math.round(y)
    if (X - R < 0 || Y - R < 0 || X + R >= w || Y + R >= h) return null
    const det = a * d - c * c
    if (!(det > 0.01)) return null
    let s = 0, mx = 0, my = 0, xx = 0, yy = 0, xy = 0
    for (let j = Y - R; j <= Y + R; j++) for (let i = X - R; i <= X + R; i++) {
      const u = i - x, v = j - y
      const q = (d * u * u - 2 * c * u * v + a * v * v) / det
      if (q > 14) continue
      const g = Math.exp(-0.5 * q) * (data[j * w + i] - level)
      s += g; mx += g * u; my += g * v; xx += g * u * u; yy += g * v * v; xy += g * u * v
    }
    if (!(s > 0)) return null
    mx /= s; my /= s
    // Under a weight of the star's own shape a Gaussian measures half its true spread.
    const na = 2 * (xx / s - mx * mx), nd = 2 * (yy / s - my * my), nc = 2 * (xy / s - mx * my)
    x += mx * 1.5; y += my * 1.5
    if (Math.hypot(x - x0, y - y0) > Math.max(3, radius * 1.5) || !(na > 0.1 && nd > 0.1) || na + nd > 1200) return null
    const still = Math.abs(na - a) + Math.abs(nd - d) + Math.abs(nc - c) < 0.002 * (a + d)
    a = na; d = nd; c = nc
    if (still) break
    if (k === 39) return null
  }
  const mid = (a + d) / 2, half = Math.hypot((a - d) / 2, c)
  // The pixels themselves blur a star by 1/12 of a square pixel.
  const big = mid + half - 1 / 12, small = mid - half - 1 / 12
  if (!(small > 0.05)) return null
  const fwhm = FWHM_PER_SIGMA * Math.sqrt(Math.sqrt(big * small))
  const size = halfFlux({ data, width: w, height: h }, x, y, level, Math.min(60, Math.max(4, 2.2 * fwhm)))
  if (!size) return null
  let angle = 0.5 * Math.atan2(2 * c, a - d)
  if (angle < 0) angle += Math.PI
  return { x, y, fwhm, ecc: Math.sqrt(Math.max(0, 1 - small / big)), angle, ...size }
}

/** Half-flux radius inside a circle. The background is read from a ring just outside it. */
export function halfFlux({ data, width: w, height: h }: Plane, x: number, y: number, fallback: number, R: number): { hfr: number; flux: number } | null {
  const out = Math.ceil(R + 4)
  const X = Math.round(x), Y = Math.round(y)
  if (X - out < 0 || Y - out < 0 || X + out >= w || Y + out >= h) return null
  const ring: number[] = []
  const bins = new Float64Array(Math.ceil(R * 4) + 1)
  for (let j = Y - out; j <= Y + out; j++) for (let i = X - out; i <= X + out; i++) {
    const r = Math.hypot(i - x, j - y)
    if (r > R && r <= R + 4) ring.push(data[j * w + i])
  }
  const level = ring.length > 20 ? median(ring) : fallback
  // Each pixel is split into 5 by 5 parts, or small stars would jump between steps.
  for (let j = Y - out; j <= Y + out; j++) for (let i = X - out; i <= X + out; i++) {
    if (Math.hypot(i - x, j - y) > R + 1) continue
    const part = (data[j * w + i] - level) / 25
    for (let p = -2; p <= 2; p++) for (let q = -2; q <= 2; q++) {
      const r = Math.hypot(i + q / 5 - x, j + p / 5 - y)
      if (r <= R) bins[Math.floor(r * 4)] += part
    }
  }
  let flux = 0
  for (const v of bins) flux += v
  if (!(flux > 0)) return null
  let sum = 0
  for (let k = 0; k < bins.length; k++) {
    if (sum + bins[k] >= flux / 2) return { hfr: (k + (bins[k] > 0 ? (flux / 2 - sum) / bins[k] : 0)) / 4, flux }
    sum += bins[k]
  }
  return null
}
