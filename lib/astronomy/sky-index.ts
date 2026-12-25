// Catalogue facts behind the clickable sky: star designations, constellation areas and the
// well-known star patterns (asterisms). Data: d3-celestial (BSD-3-Clause, © Olaf Frohn), built by
// scripts/astronomy/build-sky-index.mjs. Every number shown to users comes from here or is computed
// from it with a stated formula; nothing is filled in when the catalogue has no value.
import indexJson from '@/data/astronomy/sky-index.json'
import { DEEP_SKY } from './catalog'
import { loadedNgcTargets } from './openngc'
import type { DeepSkyObject } from './types'
import { CONSTELLATIONS, STARS, type CatalogStar, type Constellation } from './star-catalog'

type RawStar = [name: string, bayer: string, flamsteed: number, con: string, hd: number]
interface RawIndex {
  stars: Record<string, RawStar>
  constellations: Record<string, { gen: string; area: number; areaRank: number }>
  asterisms: { id: string; name: string; priority: number; label: [number, number]; lines: [number, number][][]; cons: string[] }[]
}
const raw = indexJson as unknown as RawIndex

export type Poly = readonly (readonly [ra: number, dec: number])[]

export interface StarFacts {
  hip: number
  star: CatalogStar
  /** Proper name (IAU or traditional), if it has one */
  properName: string | null
  /** e.g. "α Orionis" */
  bayer: string | null
  /** e.g. "58 Orionis" */
  flamsteed: string | null
  hd: number | null
  con: string | null
  /** Best display name: proper name, else Bayer, else Flamsteed, else HIP */
  display: string
  /** 1 = brightest of the stars on our map */
  brightnessRank: number
}

export interface ConstellationFacts {
  id: string
  name: string
  genitive: string
  /** square degrees, from the IAU boundaries */
  area: number
  /** 1–88 by area */
  areaRank: number
  lines: Constellation['lines']
  label: readonly [number, number]
}

export interface Asterism {
  id: string
  name: string
  lines: readonly Poly[]
  label: readonly [number, number]
  /** constellations its stars belong to, abbreviations */
  cons: readonly string[]
}

const GREEK: Record<string, string> = {
  α: 'Alpha', β: 'Beta', γ: 'Gamma', δ: 'Delta', ε: 'Epsilon', ζ: 'Zeta', η: 'Eta', θ: 'Theta', ι: 'Iota', κ: 'Kappa', λ: 'Lambda', μ: 'Mu',
  ν: 'Nu', ξ: 'Xi', ο: 'Omicron', π: 'Pi', ρ: 'Rho', σ: 'Sigma', τ: 'Tau', υ: 'Upsilon', φ: 'Phi', χ: 'Chi', ψ: 'Psi', ω: 'Omega',
}
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹'

/** "α1" → "α¹" for display. */
function bayerDisplay(b: string): string {
  return b.replace(/\d/g, (d) => SUP[Number(d)])
}

/** "α1" → "Alpha1" (the form Wikipedia uses for article redirects); null for Latin letters. */
export function bayerSpelled(b: string): string | null {
  const g = GREEK[b[0]]
  return g ? g + b.slice(1) : null
}

export const CONSTELLATION_FACTS: ReadonlyMap<string, ConstellationFacts> = new Map(
  CONSTELLATIONS.filter((c) => raw.constellations[c.id]).map((c) => {
    const f = raw.constellations[c.id]
    // Serpens is one constellation in two parts; the figures name only one of them.
    return [c.id, { id: c.id, name: c.id === 'Ser' ? 'Serpens' : c.name, genitive: f.gen, area: f.area, areaRank: f.areaRank, lines: c.lines, label: c.label }]
  }),
)

export const ASTERISMS: readonly Asterism[] = raw.asterisms.map((a) => ({ id: a.id, name: a.name, lines: a.lines, label: a.label, cons: [...new Set(a.cons)] }))

const starByHip = new Map<number, number>()
STARS.forEach((s, i) => s.hip && starByHip.set(s.hip, i))

export function starFacts(hip: number): StarFacts | null {
  const i = starByHip.get(hip)
  if (i == null) return null
  const star = STARS[i]
  const r = raw.stars[String(hip)]
  const con = r?.[3] || null
  const gen = con ? (CONSTELLATION_FACTS.get(con)?.genitive ?? null) : null
  const properName = r?.[0] || star.name || null
  const bayer = r?.[1] && gen ? `${bayerDisplay(r[1])} ${gen}` : null
  const flamsteed = r?.[2] && gen ? `${r[2]} ${gen}` : null
  return {
    hip,
    star,
    properName,
    bayer,
    flamsteed,
    hd: r?.[4] || null,
    con,
    display: properName ?? bayer ?? flamsteed ?? `HIP ${hip}`,
    brightnessRank: i + 1,
  }
}

/** Wikipedia titles to try for a star, best first (redirects resolve "Alpha Orionis" → Betelgeuse). */
export function starWikiTitles(hip: number): string[] {
  const f = starFacts(hip)
  const r = raw.stars[String(hip)]
  if (!f) return []
  const out: string[] = []
  const gen = f.con ? CONSTELLATION_FACTS.get(f.con)?.genitive : null
  const spelled = r?.[1] ? bayerSpelled(r[1]) : null
  if (spelled && gen) out.push(`${spelled} ${gen}`)
  if (f.properName) out.push(`${f.properName} (star)`, f.properName)
  if (!spelled && r?.[2] && gen) out.push(`${r[2]} ${gen}`)
  return out
}

// ── Colour ────────────────────────────────────────────────────────────────────────────────────

/**
 * Effective temperature from the B–V colour index, Ballesteros (2012, EPL 97, 34008):
 * T = 4600 K · (1/(0.92·BV + 1.7) + 1/(0.92·BV + 0.62)). A black-body approximation, good to a few
 * percent for ordinary stars; reddening by dust makes some distant stars look cooler than they are.
 */
export function temperatureFromBV(bv: number): number {
  return 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62))
}

export function colourName(bv: number): string {
  if (bv < -0.1) return 'Blue-white'
  if (bv < 0.15) return 'White'
  if (bv < 0.45) return 'Yellow-white'
  if (bv < 0.8) return 'Yellow'
  if (bv < 1.4) return 'Orange'
  return 'Red-orange'
}

// ── Geometry ─────────────────────────────────────────────────────────────────────────────────

const D = Math.PI / 180
function vec(ra: number, dec: number): [number, number, number] {
  const a = ra * 15 * D
  const d = dec * D
  return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)]
}

export interface Span {
  /** centre */
  ra: number
  dec: number
  /** east–west and north–south extent of the figure, degrees */
  w: number
  h: number
}

/** Angular size of a stick figure, measured as angles from its centre along RA and Dec directions. */
export function figureSpan(lines: readonly Poly[]): Span {
  const pts = lines.flat()
  const c = [0, 0, 0]
  for (const [ra, dec] of pts) {
    const v = vec(ra, dec)
    c[0] += v[0]
    c[1] += v[1]
    c[2] += v[2]
  }
  const n = Math.hypot(c[0], c[1], c[2]) || 1
  const cv = [c[0] / n, c[1] / n, c[2] / n]
  const cDec = Math.asin(cv[2]) / D
  let cRa = Math.atan2(cv[1], cv[0]) / D / 15
  if (cRa < 0) cRa += 24
  // Local east and north unit vectors at the centre.
  const e = [-Math.sin(cRa * 15 * D), Math.cos(cRa * 15 * D), 0]
  const nn = [-Math.sin(cDec * D) * Math.cos(cRa * 15 * D), -Math.sin(cDec * D) * Math.sin(cRa * 15 * D), Math.cos(cDec * D)]
  let x0 = Infinity
  let x1 = -Infinity
  let y0 = Infinity
  let y1 = -Infinity
  for (const [ra, dec] of pts) {
    const v = vec(ra, dec)
    const z = v[0] * cv[0] + v[1] * cv[1] + v[2] * cv[2]
    const x = Math.atan2(v[0] * e[0] + v[1] * e[1] + v[2] * e[2], z) / D
    const y = Math.atan2(v[0] * nn[0] + v[1] * nn[1] + v[2] * nn[2], z) / D
    x0 = Math.min(x0, x)
    x1 = Math.max(x1, x)
    y0 = Math.min(y0, y)
    y1 = Math.max(y1, y)
  }
  return { ra: cRa, dec: cDec, w: x1 - x0, h: y1 - y0 }
}

export interface LensFit {
  /** Longest rectilinear focal length (mm) that fits the figure with a 10% margin, either orientation */
  maxFocalMm: number | null
  /** true when the figure is too large for any ordinary rectilinear lens on this sensor */
  fisheye: boolean
}

/** Lens needed to fit a span on a sensor of the given size (mm). Rectilinear: FOV = 2·atan(s / 2f). */
export function lensFor(span: Pick<Span, 'w' | 'h'>, sensorWmm: number, sensorHmm: number): LensFit {
  const fit = (a: number, b: number) => {
    const need = (deg: number) => deg * 1.1
    if (need(a) >= 170 || need(b) >= 170) return 0
    return Math.min(sensorWmm / 2 / Math.tan((need(a) / 2) * D), sensorHmm / 2 / Math.tan((need(b) / 2) * D))
  }
  const f = Math.max(fit(span.w, span.h), fit(span.h, span.w))
  if (f < 8) return { maxFocalMm: null, fisheye: true }
  return { maxFocalMm: f, fisheye: false }
}

/** Mosaic panels (columns × rows) to cover a span with a field of fw × fh degrees and 15% overlap. */
export function mosaicFor(span: Pick<Span, 'w' | 'h'>, fw: number, fh: number): [number, number] {
  // Each extra panel adds 85% of a field; try the camera both ways round and keep the smaller grid.
  const count = (span: number, f: number) => (span <= f ? 1 : Math.ceil((span - f) / (f * 0.85)) + 1)
  const a: [number, number] = [count(span.w, fw), count(span.h, fh)]
  const b: [number, number] = [count(span.w, fh), count(span.h, fw)]
  return a[0] * a[1] <= b[0] * b[1] ? a : b
}

/**
 * Longest untracked exposure before stars trail visibly, by the simplified NPF rule
 * (F. Michaud, Société Astronomique de France): t = (35·N + 30·p) / f, divided by cos(dec) because
 * stars near the celestial pole move more slowly. N = f-ratio, p = pixel size (µm), f = focal length (mm).
 */
export function npfSeconds(fRatio: number, pixelUm: number, focalMm: number, decDeg: number): number {
  return (35 * fRatio + 30 * pixelUm) / focalMm / Math.max(0.05, Math.cos(decDeg * D))
}

// ── Membership ───────────────────────────────────────────────────────────────────────────────

/** Brightest stars of a constellation on our map, brightest first. */
export function brightestIn(con: string, n = 6): StarFacts[] {
  const out: StarFacts[] = []
  for (const s of STARS) {
    if (!s.hip || raw.stars[String(s.hip)]?.[3] !== con) continue
    const f = starFacts(s.hip)
    if (f) out.push(f)
    if (out.length >= n) break
  }
  return out
}

/** Stars of a constellation brighter than V = 6.5 (naked-eye under dark skies) in our catalogue. */
export function nakedEyeCount(con: string): number {
  let n = 0
  for (const r of Object.values(raw.stars)) if (r[3] === con) n++
  return n
}

/** Every deep-sky object in a constellation, curated and OpenNGC (once loaded), brightest first; uncatalogued magnitudes last. */
export function deepSkyIn(con: string): DeepSkyObject[] {
  const m = (d: DeepSkyObject) => (d.magKnown === false ? 99 : d.mag)
  return [...DEEP_SKY, ...loadedNgcTargets()].filter((d) => d.constellation === con).sort((a, b) => m(a) - m(b))
}

export function asterismsIn(con: string): Asterism[] {
  return ASTERISMS.filter((a) => a.cons.includes(con))
}

/** Deep-sky catalogue objects within `radius` degrees of a point, nearest first. */
export function deepSkyNear(ra: number, dec: number, radius: number) {
  const v = vec(ra, dec)
  // Curated targets plus catalogue objects bright enough to notice (mag 10 or brighter).
  const pool = [...DEEP_SKY, ...loadedNgcTargets().filter((d) => d.magKnown !== false && d.mag <= 10)]
  return pool.map((d) => {
    const w = vec(d.ra, d.dec)
    const sep = Math.acos(Math.min(1, v[0] * w[0] + v[1] * w[1] + v[2] * w[2])) / D
    return { d, sep }
  })
    .filter((x) => x.sep <= radius)
    .sort((a, b) => a.sep - b.sep)
}

/** Verified Wikipedia articles for asterisms (others redirect to unrelated pages, so none is shown). */
export const ASTERISM_WIKI: Record<string, string> = {
  'Big Dipper': 'Big Dipper',
  'Little Dipper': 'Ursa Minor',
  'Summer Triangle': 'Summer Triangle',
  'Winter Triangle': 'Winter Triangle',
  'Winter Hexagon': 'Winter Hexagon',
  'Northern Cross': 'Northern Cross (asterism)',
  "The Queen's W": 'Cassiopeia (constellation)',
}
