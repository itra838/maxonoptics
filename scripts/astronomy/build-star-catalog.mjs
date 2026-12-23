// Builds data/astronomy/stars.json from the d3-celestial data files (BSD-3, Olaf Frohn):
//   node scripts/astronomy/build-star-catalog.mjs <dir with stars.6.json, constellations.lines.json, constellations.json>
// d3-celestial stores J2000 positions as [lon°, lat°] with lon in -180..180; we store RA in hours.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2]
if (!dir) throw new Error('usage: build-star-catalog.mjs <data dir>')
const load = (f) => JSON.parse(readFileSync(join(dir, f), 'utf8'))
const raH = (lon) => +((((lon % 360) + 360) % 360) / 15).toFixed(4)
const r2 = (v) => +v.toFixed(2)

const stars = load('stars.6.json')
  .features.map((f) => {
    const [lon, lat] = f.geometry.coordinates
    const bv = Number.parseFloat(f.properties.bv)
    return [raH(lon), +lat.toFixed(3), r2(f.properties.mag), Number.isFinite(bv) ? r2(bv) : 0.6, Number(f.id)]
  })
  .filter((s) => s[2] <= 6.5)
  .sort((a, b) => a[2] - b[2])

const names = new Map(load('constellations.json').features.map((f) => [f.id, f]))
const constellations = load('constellations.lines.json').features.map((f) => {
  const meta = names.get(f.id)
  const [lon, lat] = meta.geometry.coordinates
  return {
    id: f.id,
    name: meta.properties.name,
    rank: Number(meta.properties.rank),
    label: [raH(lon), r2(lat)],
    lines: f.geometry.coordinates.map((line) => line.map(([x, y]) => [raH(x), +y.toFixed(3)])),
  }
})

const out = {
  source: 'd3-celestial (github.com/ofrohn/d3-celestial), BSD-3-Clause, Olaf Frohn. See LICENSE-d3-celestial.txt',
  format: 'stars: [raHours, decDeg, vMag, B-V, HIP], sorted by magnitude; constellation lines: polylines of [raHours, decDeg]',
  stars,
  constellations,
}
writeFileSync('data/astronomy/stars.json', JSON.stringify(out))
console.log(`${stars.length} stars, ${constellations.length} constellations`)
