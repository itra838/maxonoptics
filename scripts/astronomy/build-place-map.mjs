// Builds public/data/place-map.json: coasts, borders and US state lines for the map that picks an observing place.
//   node scripts/astronomy/build-place-map.mjs <folder with land-50m.json, countries-50m.json, states-10m.json>
// Sources: npm world-atlas 2 and us-atlas 3 (ISC), made from Natural Earth and US Census Bureau maps (public domain).
// Lines are flat lists of longitude and latitude in hundredths of a degree, thinned to about 5 km (state lines to 2 km).
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2] ?? '.'
const load = (f) => JSON.parse(readFileSync(join(dir, f), 'utf8'))

/** Every arc of a TopoJSON file, with the objects that use it. */
function arcsOf(t, object) {
  const use = new Map()
  t.objects[object].geometries.forEach((g, gi) => {
    const walk = (a) => (Array.isArray(a) ? a.forEach(walk) : use.set(a < 0 ? ~a : a, (use.get(a < 0 ? ~a : a) ?? new Set()).add(gi)))
    walk(g.arcs ?? [])
  })
  const { scale: [sx, sy], translate: [tx, ty] } = t.transform
  return t.arcs.map((arc, i) => {
    let x = 0
    let y = 0
    return { shared: (use.get(i)?.size ?? 0) > 1, used: use.has(i), pts: arc.map(([dx, dy]) => [(x += dx) * sx + tx, (y += dy) * sy + ty]) }
  }).filter((a) => a.used)
}
/** Douglas-Peucker thinning. */
function thin(p, tol) {
  if (p.length < 3) return p
  const [a, b] = [p[0], p[p.length - 1]]
  const k = Math.cos((a[1] * Math.PI) / 180)
  const [bx, by] = [(b[0] - a[0]) * k, b[1] - a[1]]
  const len = Math.hypot(bx, by)
  let far = 0
  let at = 0
  for (let i = 1; i < p.length - 1; i++) {
    const [x, y] = [(p[i][0] - a[0]) * k, p[i][1] - a[1]]
    const d = len < 1e-9 ? Math.hypot(x, y) : Math.abs(x * by - y * bx) / len
    if (d > far) [far, at] = [d, i]
  }
  return far <= tol ? [a, b] : [...thin(p.slice(0, at + 1), tol).slice(0, -1), ...thin(p.slice(at), tol)]
}
const pack = (arcs, tol, least = 0) =>
  arcs.map((a) => thin(a.pts, tol)).filter((p) => p.length > 1 && Math.max(...p.map((q) => Math.hypot(q[0] - p[0][0], q[1] - p[0][1]))) > least)
    .map((p) => p.flatMap(([x, y]) => [Math.round(x * 100), Math.round(y * 100)]))

const world = load('countries-50m.json')
const lines = arcsOf(world, 'countries')
const states = arcsOf(load('states-10m.json'), 'states')
const out = {
  coast: pack(lines.filter((a) => !a.shared), 0.05, 0.15),
  borders: pack(lines.filter((a) => a.shared), 0.03),
  states: pack(states.filter((a) => a.shared), 0.02),
}
writeFileSync('public/data/place-map.json', JSON.stringify(out))
console.log(Object.entries(out).map(([k, v]) => `${k} ${v.length} lines, ${v.reduce((a, l) => a + l.length / 2, 0)} points`).join('; '), (JSON.stringify(out).length / 1024).toFixed(0), 'KB')
