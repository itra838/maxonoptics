// The visitor's own horizon: how high trees, roofs and hills reach in each direction. A list of
// [azimuth, altitude] points in degrees, sorted by azimuth, with straight lines between them.
// Files use the plain text layout N.I.N.A. reads: "azimuth altitude" per line, "#" for remarks.

export type HorizonPoint = [number, number]
export type Horizon = readonly HorizonPoint[]

export const MAX_HORIZON_POINTS = 720

/** Sort, wrap to 0–360, clamp to 0–90 and keep one point per direction. Null when nothing usable is left. */
export function cleanHorizon(raw: unknown): HorizonPoint[] | null {
  if (!Array.isArray(raw)) return null
  const by = new Map<number, number>()
  for (const p of raw) {
    if (!Array.isArray(p) || typeof p[0] !== 'number' || typeof p[1] !== 'number' || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue
    const az = Math.round((((p[0] % 360) + 360) % 360) * 100) / 100
    by.set(az === 360 ? 0 : az, Math.round(Math.min(90, Math.max(0, p[1])) * 10) / 10)
    if (by.size >= MAX_HORIZON_POINTS) break
  }
  return by.size ? [...by].sort((a, b) => a[0] - b[0]) : null
}

/** Height of the horizon in a direction, degrees; 0 where none is set. */
export function horizonAltitude(h: Horizon | null | undefined, az: number): number {
  if (!h?.length) return 0
  if (h.length === 1) return h[0][1]
  const a = ((az % 360) + 360) % 360
  // First point past `a`; before the first and after the last the line wraps through north.
  let lo = 0
  let hi = h.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (h[mid][0] <= a) lo = mid + 1
    else hi = mid
  }
  const next = h[lo % h.length]
  const prev = h[(lo - 1 + h.length) % h.length]
  const span = (next[0] - prev[0] + 360) % 360 || 360
  const f = ((a - prev[0] + 360) % 360) / span
  return prev[1] + (next[1] - prev[1]) * f
}

/** The horizon as a table with ten steps per degree, for looking up thousands of directions. */
export const horizonTable = (h: Horizon | null | undefined): Float32Array | null => (h?.length ? Float32Array.from({ length: 3600 }, (_, i) => horizonAltitude(h, i / 10)) : null)

export type HorizonFile = { ok: true; points: HorizonPoint[] } | { ok: false; error: string }

/** Read a horizon file: spaces, tabs, commas or semicolons between the two numbers, any order of lines. */
export function parseHorizonFile(text: string): HorizonFile {
  const rows: HorizonPoint[] = []
  let bad = 0
  for (const line of text.replace(/^\ufeff/, '').split(/\r?\n/).slice(0, 20000)) {
    const s = line.replace(/[#;/]{1,2}\s*[a-z].*$/i, '').replace(/#.*$/, '').trim()
    if (!s) continue
    const n = s.split(/[\s,;]+/).filter(Boolean).map(Number)
    if (n.length < 2 || !Number.isFinite(n[0]) || !Number.isFinite(n[1]) || n[0] < -360 || n[0] > 360 || n[1] < -90 || n[1] > 90) bad++
    else rows.push([n[0], n[1]])
  }
  if (rows.length < 2) return { ok: false, error: 'No horizon found in this file. It needs a line for each direction: the direction in degrees, a space, and the height in degrees.' }
  if (bad > rows.length) return { ok: false, error: 'Most lines of this file are not a direction and a height, so it doesn’t look like a horizon file.' }
  // Keep the highest point of each part when the file is finer than needed.
  let list = rows
  if (rows.length > MAX_HORIZON_POINTS) {
    const bins = new Map<number, HorizonPoint>()
    for (const p of rows) {
      const k = Math.floor((((p[0] % 360) + 360) % 360) * 2)
      const cur = bins.get(k)
      if (!cur || p[1] > cur[1]) bins.set(k, p)
    }
    list = [...bins.values()]
  }
  return { ok: true, points: cleanHorizon(list)! }
}

/** The same horizon as a file N.I.N.A. can load, closed at 0° and 360°. */
export function horizonFile(h: Horizon): string {
  const north = Math.round(horizonAltitude(h, 0) * 10) / 10
  const rows = h.filter(([az]) => az > 0)
  return ['# Horizon from Maxon Sky Explorer: direction and height, degrees', `0 ${north}`, ...rows.map(([az, alt]) => `${az} ${alt}`), `360 ${north}`].join('\r\n') + '\r\n'
}

/** The horizon as `n` evenly spaced heights, for drawing on it. */
export const horizonBins = (h: Horizon | null | undefined, n: number): number[] => Array.from({ length: n }, (_, i) => Math.round(horizonAltitude(h, (i * 360) / n) * 10) / 10)
export const fromBins = (bins: readonly number[]): HorizonPoint[] | null => (bins.some((b) => b > 0) ? bins.map((b, i) => [(i * 360) / bins.length, b]) : null)
