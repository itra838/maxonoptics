// Builds data/astronomy/sky-index.json from the d3-celestial data files (BSD-3, Olaf Frohn):
//   node scripts/astronomy/build-sky-index.mjs <dir with stars.6.json, starnames.json,
//                                                 constellations.json, constellations.bounds.json, asterisms.json>
// Holds catalogue facts for clickable stars, constellations and asterisms:
//  - stars: HIP number → [proper name, Bayer letter, Flamsteed number, constellation, HD number]
//  - constellations: abbreviation → genitive and area (square degrees, from the IAU boundaries)
//  - asterisms: well-known star patterns (d3-celestial priority 1–3, plus a few famous ones) with line figures
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2]
if (!dir) throw new Error('usage: build-sky-index.mjs <data dir>')
const load = (f) => JSON.parse(readFileSync(join(dir, f), 'utf8'))
const raH = (lon) => +((((lon % 360) + 360) % 360) / 15).toFixed(4)
const R = Math.PI / 180

// Stars we draw (V ≤ 6.5) and their catalogue designations.
const shownStars = load('stars.6.json').features.filter((f) => f.properties.mag <= 6.5)
const names = load('starnames.json')

// Constellation of any point from the IAU boundaries. The boundaries run along lines of constant RA
// and Dec, so the test works in RA/Dec: cast a ray north along the point's meridian and count the
// boundary edges it crosses (odd = inside), flipping the answer for the polygon around the north pole.
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180
const bounds = load('constellations.bounds.json').features.flatMap((f) =>
  (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map((p) => {
    const ring = p[0]
    let turn = 0
    let lat = 0
    for (let i = 1; i < ring.length; i++) turn += wrap(ring[i][0] - ring[i - 1][0])
    for (const v of ring) lat += v[1]
    return { id: f.id, ring, northPole: Math.abs(turn) > 300 && lat > 0 }
  }),
)
function constellationAt(lon, lat) {
  for (const { id, ring, northPole } of bounds) {
    let inside = northPole
    for (let i = 1; i < ring.length; i++) {
      const [l1, b1] = ring[i - 1]
      const [l2, b2] = ring[i]
      const dl = wrap(l2 - l1)
      if (dl === 0) continue
      const t = wrap(lon - l1) / dl
      if (t < 0 || t >= 1) continue
      if (b1 + t * (b2 - b1) > lat) inside = !inside
    }
    if (inside) return id
  }
  return ''
}

const validCon = new Set(bounds.map((b) => b.id))
const stars = {}
// Names in the source that belong to a different object. HIP 26221 (HD 37022) is θ¹ Orionis C, the
// brightest Trapezium star; Becklin's Star is an infrared source nearby that is invisible to the eye.
const WRONG_NAMES = new Set(['26221'])

let agree = 0
let checked = 0
for (const f of shownStars) {
  const hip = String(f.id)
  const s = names[hip] ?? {}
  const [lon, lat] = f.geometry.coordinates
  const byBounds = constellationAt(lon, lat)
  if (s.c && validCon.has(s.c)) {
    checked++
    if (s.c === byBounds) agree++
  }
  const flam = s.flam ? Number(s.flam) : 0
  stars[hip] = [WRONG_NAMES.has(hip) ? '' : s.name || '', s.bayer || '', flam, validCon.has(s.c) ? s.c : byBounds, s.hd ? Number(String(s.hd).replace(/\D/g, '')) : 0]
}
console.log(`boundary test agrees with the catalogue constellation for ${agree}/${checked} stars`)

// Areas from the IAU boundaries: A = |∮ sin(dec) dRA|; boundary edges run along constant RA or Dec,
// so the trapezoid sum is exact. A ring that winds round a pole covers 2π minus that integral.
const area = {}
for (const f of load('constellations.bounds.json').features) {
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
  for (const poly of polys) {
    const ring = poly[0]
    let s = 0
    let w = 0
    for (let i = 0; i < ring.length - 1; i++) {
      const [l1, p1] = ring[i]
      const [l2, p2] = ring[i + 1]
      let d = l2 - l1
      if (d > 180) d -= 360
      if (d < -180) d += 360
      s += (d * R * (Math.sin(p1 * R) + Math.sin(p2 * R))) / 2
      w += d
    }
    let a = Math.abs(s)
    if (Math.abs(Math.abs(w) - 360) < 1) a = 2 * Math.PI - a
    area[f.id] = (area[f.id] ?? 0) + a / (R * R)
  }
}
const byArea = Object.entries(area).sort((a, b) => b[1] - a[1]).map(([id]) => id)
const constellations = {}
for (const f of load('constellations.json').features) {
  constellations[f.id] = { gen: f.properties.gen, area: Math.round(area[f.id] ?? 0), areaRank: byArea.indexOf(f.id) + 1 }
}

// Best-known priority-4 patterns, kept alongside priorities 1–3.
const WELL_KNOWN = new Set(['Little Dipper', 'Sword', 'Teaspoon', "Medusa's Head", "Job's Coffin"])

// Clearer names for patterns usually called after their constellation.
const RENAME = { Belt: "Orion's Belt", Sword: "Orion's Sword", 'Pegasus Square': 'Great Square of Pegasus', Sail: 'Sail of Corvus' }

// Asterisms: merge entries that share a name (some are drawn in two parts).
const ast = new Map()
for (const f of load('asterisms.json').features) {
  const p = Number(f.properties.p)
  // "'The Leash'" → "The Leash", "The Queen's 'W'" → "The Queen's W"
  const raw = f.properties.n.replace(/^'(.*)'$/, '$1').replace(/ '(\w)'$/, ' $1')
  if (!(p >= 1 && p <= 3) && !(p === 4 && WELL_KNOWN.has(raw))) continue
  const name = RENAME[raw] ?? raw
  const lines = f.geometry.coordinates.map((l) => l.map(([x, y]) => [raH(x), +y.toFixed(3)]))
  const prev = ast.get(name)
  if (prev) prev.lines.push(...lines)
  else ast.set(name, { id: f.id, name, priority: p, label: [raH(f.properties.loc[0]), +f.properties.loc[1].toFixed(2)], lines })
}
// Which constellations an asterism's stars belong to: match each vertex to the catalogue star there.
for (const a of ast.values()) {
  const cons = []
  for (const line of a.lines) {
    for (const [ra, dec] of line) {
      let best = null
      let bestD = 0.15
      for (const f of shownStars) {
        const [lon, lat] = f.geometry.coordinates
        if (Math.abs(lat - dec) > bestD) continue
        let dra = Math.abs(raH(lon) - ra) * 15
        if (dra > 180) dra = 360 - dra
        const d = Math.hypot(dra * Math.cos(dec * R), lat - dec)
        if (d < bestD) {
          bestD = d
          best = f
        }
      }
      const c = best && names[best.id]?.c
      if (c && !cons.includes(c)) cons.push(c)
    }
  }
  a.cons = cons
}

const out = {
  source: 'd3-celestial (github.com/ofrohn/d3-celestial), BSD-3-Clause, Olaf Frohn. Areas computed from the IAU constellation boundaries in the same data set.',
  stars,
  constellations,
  asterisms: [...ast.values()].sort((a, b) => a.priority - b.priority || a.name.localeCompare(b.name)),
}
writeFileSync('data/astronomy/sky-index.json', JSON.stringify(out))
console.log(`${Object.keys(stars).length} star designations, ${Object.keys(constellations).length} constellations, ${out.asterisms.length} asterisms`)
