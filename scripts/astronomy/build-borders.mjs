// Builds public/data/constellation-borders.json: the official constellation borders as J2000 lines.
//   node scripts/astronomy/build-borders.mjs <folder with constellations.borders.json>
// Source: d3-celestial (BSD 3-Clause), https://github.com/ofrohn/d3-celestial, data/constellations.borders.json
// The borders run along lines of constant right ascension and declination of the year 1875, so the
// long ones are filled in along those lines, not along the shortest way between their ends.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const D = Math.PI / 180
const src = JSON.parse(readFileSync(join(process.argv[2] ?? '.', 'constellations.borders.json'), 'utf8'))

// Precession J2000 → 1875 (IAU 1976 angles).
const T = -1.25
const as = D / 3600
const zeta = (2306.2181 * T + 0.30188 * T ** 2 + 0.017998 * T ** 3) * as
const z = (2306.2181 * T + 1.09468 * T ** 2 + 0.018203 * T ** 3) * as
const theta = (2004.3109 * T - 0.42665 * T ** 2 - 0.041833 * T ** 3) * as
function turn(ra, dec, z1, th, z2) {
  const a = ra * D + z1
  const d = dec * D
  const A = Math.cos(d) * Math.sin(a)
  const B = Math.cos(th) * Math.cos(d) * Math.cos(a) - Math.sin(th) * Math.sin(d)
  const C = Math.sin(th) * Math.cos(d) * Math.cos(a) + Math.cos(th) * Math.sin(d)
  return [(Math.atan2(A, B) + z2) / D, Math.asin(Math.max(-1, Math.min(1, C))) / D]
}
const to1875 = ([ra, dec]) => turn(ra, dec, zeta, theta, z)
const to2000 = ([ra, dec]) => turn(ra, dec, -z, -theta, -zeta)

let points = 0
let worst = 0
const lines = []
for (const f of src.features) {
  const parts = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates
  for (const part of parts) {
    const out = []
    part.forEach((p, i) => {
      if (i) {
        const [r0, d0] = to1875(part[i - 1])
        let [r1, d1] = to1875(p)
        let dr = ((((r1 - r0) % 360) + 540) % 360) - 180
        worst = Math.max(worst, Math.min(Math.abs(dr) * Math.cos(d0 * D), Math.abs(d1 - d0)))
        const n = Math.max(1, Math.ceil(Math.max(Math.abs(dr) * Math.cos(d0 * D), Math.abs(d1 - d0)) / 3))
        for (let k = 1; k < n; k++) out.push(to2000([r0 + (dr * k) / n, d0 + ((d1 - d0) * k) / n]))
      }
      out.push(p)
    })
    points += out.length
    // Flat [ra hours, dec, ra, dec, …]
    lines.push(out.flatMap(([ra, dec]) => [Math.round((((ra % 360) + 360) % 360) / 15 * 1e4) / 1e4, Math.round(dec * 100) / 100]))
  }
}
writeFileSync('public/data/constellation-borders.json', JSON.stringify({ source: 'd3-celestial, BSD 3-Clause, https://github.com/ofrohn/d3-celestial', lines }))
console.log(`${lines.length} lines, ${points} points; furthest from a 1875 grid line: ${worst.toFixed(3)}°`)
