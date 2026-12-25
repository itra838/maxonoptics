// Counts satellites by height and tilt of orbit, for the chance of a trail in Sky Explorer.
// Input: CelesTrak CSV files saved beforehand (one download per group, no more than once per 2 hours):
//   https://celestrak.org/NORAD/elements/gp.php?GROUP=starlink&FORMAT=csv   (and oneweb, kuiper, ...)
// Usage: node scripts/astronomy/build-satellite-shells.mjs <file.csv> [...]
// Orbit counts change slowly, so redoing this every few months is plenty.
import { readFileSync, writeFileSync } from 'node:fs'

const MU = 398600.8
const seen = new Set()
const shells = new Map()
let newest = ''
for (const file of process.argv.slice(2)) {
  const [head, ...lines] = readFileSync(file, 'utf8').trim().split(/\r?\n/)
  const cols = head.split(',')
  const col = (v, name) => v[cols.indexOf(name)]
  if (!cols.includes('MEAN_MOTION')) throw new Error(`${file}: not a CelesTrak CSV`)
  for (const l of lines) {
    const v = l.split(',')
    const id = col(v, 'NORAD_CAT_ID')
    if (seen.has(id)) continue
    seen.add(id)
    const n = (Number(col(v, 'MEAN_MOTION')) * 2 * Math.PI) / 86400
    const height = Math.cbrt(MU / (n * n)) - 6378
    // Low, nearly circular orbits only: the rest are few, faint and slow.
    if (height > 2500 || Number(col(v, 'ECCENTRICITY')) > 0.05) continue
    const key = `${Math.round(height / 20) * 20},${Math.round(Number(col(v, 'INCLINATION')))}`
    shells.set(key, (shells.get(key) ?? 0) + 1)
    if (col(v, 'EPOCH') > newest) newest = col(v, 'EPOCH')
  }
}
const list = [...shells].map(([k, c]) => [...k.split(',').map(Number), c]).sort((a, b) => a[0] - b[0] || a[1] - b[1])
const count = list.reduce((a, s) => a + s[2], 0)
const out = `{\n  "source": "CelesTrak, https://celestrak.org",\n  "date": "${newest.slice(0, 10)}",\n  "count": ${count},\n  "shells": [\n${list.map((s) => `    [${s.join(', ')}]`).join(',\n')}\n  ]\n}\n`
writeFileSync(new URL('../../data/astronomy/satellite-shells.json', import.meta.url), out)
console.log(`${count} satellites in ${list.length} shells, as of ${newest.slice(0, 10)}`)
