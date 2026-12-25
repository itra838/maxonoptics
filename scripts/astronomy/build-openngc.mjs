// Builds public/data/openngc.json from the OpenNGC database (Mattia Verga, CC BY-SA 4.0,
// https://github.com/mattiaverga/OpenNGC): every NGC and IC object plus the addendum (Barnard,
// Caldwell and other well-known objects), minus duplicates, non-existent entries and single stars.
// Also adds each curated target's position angle (orientation of its long axis) to
// data/astronomy/dso-catalog.json, so frames and mosaics follow the object's real shape.
//
//   node scripts/astronomy/build-openngc.mjs <dir with NGC.csv and addendum.csv>
//
// The output is a derived database, so it stays under CC BY-SA 4.0 (see data/astronomy/OPENNGC-LICENSE.md).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2]
if (!dir) throw new Error('usage: build-openngc.mjs <dir>')

const TYPES = {
  G: 'galaxy',
  GPair: 'galaxy-pair',
  GTrpl: 'galaxy-trio',
  GGroup: 'galaxy-group',
  OCl: 'open-cluster',
  GCl: 'globular',
  PN: 'planetary',
  HII: 'emission',
  EmN: 'emission',
  'Cl+N': 'cluster-nebula',
  Neb: 'nebula',
  RfN: 'reflection',
  SNR: 'snr',
  '*Ass': 'association',
  '**': 'double-star',
  DrkN: 'dark',
}

function rows(file) {
  const lines = readFileSync(join(dir, file), 'utf8').split(/\r?\n/).filter(Boolean)
  const head = lines[0].split(';')
  return lines.slice(1).map((l) => Object.fromEntries(l.split(';').map((v, i) => [head[i], v])))
}

const sexa = (s) => {
  const neg = s.trim().startsWith('-')
  const [a, b = 0, c = 0] = s.replace(/^[+-]/, '').split(':').map(Number)
  const v = a + b / 60 + c / 3600
  return neg ? -v : v
}
const num = (s) => (s === '' || s == null ? null : Number(s))
const round = (v, d) => (v == null ? null : Math.round(v * 10 ** d) / 10 ** d)
/** "NGC0224" → "NGC 224", "IC0434" → "IC 434", "B033" → "B 33", "C009" → "C 9" (Caldwell) */
const display = (n) => (/^[A-Za-z]+\d/.test(n) ? n.replace(/^([A-Za-z]+?)0*(\d+)(.*)$/, (_, p, d, r) => `${p} ${d}${r}`) : n)

const out = []
for (const r of [...rows('NGC.csv'), ...rows('addendum.csv')]) {
  const type = TYPES[r.Type]
  if (!type || !r.RA || !r.Dec) continue
  const mag = num(r['V-Mag']) ?? num(r['B-Mag'])
  const common = r['Common names'] ? r['Common names'].split(',').map((s) => s.trim()).filter(Boolean) : []
  const cross = [r.M ? `M ${Number(r.M)}` : null, ...(r.NGC ? r.NGC.split(',').map((s) => `NGC ${Number(s.replace(/\D/g, '')) || s}`) : []), ...(r.IC ? r.IC.split(',').map((s) => `IC ${Number(s.replace(/\D/g, '')) || s}`) : [])].filter(Boolean)
  out.push([
    display(r.Name),
    type,
    round(sexa(r.RA), 5),
    round(sexa(r.Dec), 4),
    round(mag, 1),
    round(num(r.MajAx), 2),
    round(num(r.MinAx), 2),
    num(r.PosAng),
    r.Const || '',
    round(num(r.SurfBr), 1),
    common.join('|'),
    cross.join('|'),
  ])
}
// The database gives the Coalsack no size: it covers nearly 7° × 5° (en.wikipedia.org/wiki/Coalsack_Nebula).
const coalsack = out.find((o) => o[0] === 'C 99')
if (coalsack && coalsack[5] == null) [coalsack[5], coalsack[6]] = [400, 300]
out.sort((a, b) => (a[4] ?? 99) - (b[4] ?? 99))

mkdirSync('public/data', { recursive: true })
writeFileSync(
  'public/data/openngc.json',
  JSON.stringify({
    source: 'OpenNGC by Mattia Verga, https://github.com/mattiaverga/OpenNGC, CC BY-SA 4.0. Derived subset (duplicates, non-existent entries and single stars removed), same licence.',
    fields: ['name', 'type', 'raHours', 'decDeg', 'mag', 'majArcmin', 'minArcmin', 'paDeg', 'con', 'surfBr', 'commonNames', 'otherIds'],
    rows: out,
  }),
)

// Position angles for the curated targets, matched by Messier number or by NGC/IC designation.
const catPath = 'data/astronomy/dso-catalog.json'
const cat = JSON.parse(readFileSync(catPath, 'utf8'))
const byId = new Map()
for (const o of out) {
  byId.set(o[0], o)
  for (const x of o[11] ? o[11].split('|') : []) if (x.startsWith('M ')) byId.set(x.replace(' ', ''), o)
}
let matched = 0
for (const d of cat.deepSky) {
  const o = byId.get(d.id)
  if (o && o[7] != null && o[5] && o[6] && o[5] / o[6] > 1.15) {
    d.pa = o[7]
    matched++
  } else delete d.pa
}
writeFileSync(catPath, `${JSON.stringify(cat, null, 1)}\n`)
console.log(`${out.length} objects written; position angle for ${matched} of ${cat.deepSky.length} curated targets`)
