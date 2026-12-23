// Real star field and constellation figures from the d3-celestial data set (BSD-3-Clause,
// © Olaf Frohn; see data/astronomy/LICENSE-d3-celestial.txt). 5,044 stars to V ≈ 6.5 with
// B–V colour index, plus line figures and label anchors for all 88 IAU constellations.
// Rebuild with scripts/astronomy/build-star-catalog.mjs.
import starsJson from '@/data/astronomy/stars.json'
import { BRIGHT_STARS } from './bright-stars'

export interface CatalogStar {
  /** J2000 right ascension, hours */
  ra: number
  /** J2000 declination, degrees */
  dec: number
  mag: number
  /** B–V colour index (≈ -0.3 hot blue … 2.0 cool red) */
  bv: number
  name: string | null
  /** Hipparcos catalogue number (0 if unknown) */
  hip: number
}

export interface Constellation {
  id: string
  name: string
  /** 1 = prominent, 2 = medium, 3 = faint/obscure */
  rank: number
  label: readonly [ra: number, dec: number]
  lines: readonly (readonly (readonly [ra: number, dec: number])[])[]
}

interface RawCatalog {
  stars: number[][]
  constellations: { id: string; name: string; rank: number; label: number[]; lines: number[][][] }[]
}

const raw = starsJson as unknown as RawCatalog

function angSepDeg(ra1: number, d1: number, ra2: number, d2: number) {
  const r = Math.PI / 180
  const a = Math.sin(d1 * r) * Math.sin(d2 * r) + Math.cos(d1 * r) * Math.cos(d2 * r) * Math.cos((ra1 - ra2) * 15 * r)
  return Math.acos(Math.max(-1, Math.min(1, a))) / r
}

export const STARS: readonly CatalogStar[] = (() => {
  const stars: CatalogStar[] = raw.stars.map(([ra, dec, mag, bv, hip]) => ({ ra, dec, mag, bv, name: null, hip: hip ?? 0 }))
  // Attach proper names from the hand-checked bright-star list (nearest match within 0.2°).
  for (const [name, ra, dec] of BRIGHT_STARS) {
    let best: CatalogStar | null = null
    let bestD = 0.2
    for (const s of stars) {
      if (s.mag > 4.2 || Math.abs(s.dec - dec) > bestD) continue
      const d = angSepDeg(s.ra, s.dec, ra, dec)
      if (d < bestD) {
        bestD = d
        best = s
      }
    }
    if (best && !best.name) best.name = name
  }
  return stars
})()

export const CONSTELLATIONS: readonly Constellation[] = raw.constellations.map((c) => ({
  id: c.id,
  name: c.name,
  rank: c.rank,
  label: [c.label[0], c.label[1]] as const,
  lines: c.lines.map((l) => l.map(([ra, dec]) => [ra, dec] as const)),
}))
