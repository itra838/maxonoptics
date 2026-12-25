// Builds public/data/nebulae.json: the nebula lists OpenNGC doesn't have, as extra rows in the same
// layout, plus the extra designations ("Sh2-281", "C 14") of objects OpenNGC already lists.
//   Sharpless 1959, H II regions (VizieR VII/20)      van den Bergh 1966, reflection nebulae (VII/21)
//   Barnard 1927, dark nebulae (VII/220A)             Lynds 1962, dark nebulae (VII/7A)
// Position and size decide whether two lists mean the same object: Sharpless and Lynds measured by eye
// on photographic plates, so an entry counts as the same only when the centre and the size both agree.
//
//   node scripts/astronomy/build-nebulae.mjs <folder with the four VizieR .tsv files: VII_20 VII_21 VII_220A VII_7A>
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import * as Astronomy from 'astronomy-engine'

const dir = process.argv[2]
if (!dir) throw new Error('usage: build-nebulae.mjs <dir>')
const D = Math.PI / 180
const round = (v, d) => (v == null ? null : Math.round(v * 10 ** d) / 10 ** d)

/** First table of a VizieR file: rows as {column: text}. */
function table(file) {
  const lines = readFileSync(join(dir, file), 'utf8').split(/\r?\n/)
  const at = lines.findIndex((l) => /^-+\t/.test(l))
  const head = lines[at - 2].split('\t').map((s) => s.trim())
  const out = []
  for (let i = at + 1; i < lines.length && lines[i] && !lines[i].startsWith('#'); i++) out.push(Object.fromEntries(lines[i].split('\t').map((v, k) => [head[k], v.trim()])))
  return out
}
const sexa = (s) => {
  const [a, b = 0, c = 0] = s.replace(/^[+-]/, '').split(/[\s:]+/).map(Number)
  return (s.startsWith('-') ? -1 : 1) * (a + b / 60 + c / 3600)
}

/** Mean position of 1900 to J2000 (IAU 1976 precession, run backwards). */
function from1900(raH, dec) {
  const T = (2415020.3135 - 2451545) / 36525
  const as = D / 3600
  const zeta = (2306.2181 * T + 0.30188 * T * T + 0.017998 * T ** 3) * as
  const z = (2306.2181 * T + 1.09468 * T * T + 0.018203 * T ** 3) * as
  const th = (2004.3109 * T - 0.42665 * T * T - 0.041833 * T ** 3) * as
  const a = raH * 15 * D - z
  const d = dec * D
  const A = Math.cos(d) * Math.sin(a)
  const B = Math.cos(th) * Math.cos(d) * Math.cos(a) + Math.sin(th) * Math.sin(d)
  const C = -Math.sin(th) * Math.cos(d) * Math.cos(a) + Math.cos(th) * Math.sin(d)
  return [((((Math.atan2(A, B) - zeta) / D / 15) % 24) + 24) % 24, Math.asin(C) / D]
}
const sepArcmin = (a, b) => (Math.acos(Math.min(1, Math.sin(a[3] * D) * Math.sin(b[3] * D) + Math.cos(a[3] * D) * Math.cos(b[3] * D) * Math.cos((a[2] - b[2]) * 15 * D))) / D) * 60
const con = (ra, dec) => Astronomy.Constellation(ra, dec).symbol

// Well-known names of objects without an NGC or IC number.
const NAMES = {
  'Sh2-1': 'Pi Scorpii Nebula', 'Sh2-27': 'Zeta Ophiuchi Nebula', 'Sh2-54': 'Statue of Liberty Region', 'Sh2-101': 'Tulip Nebula', 'Sh2-106': 'Celestial Snow Angel', 'Sh2-129': 'Flying Bat Nebula', 'Sh2-132': 'Lion Nebula',
  'Sh2-136': 'Ghost Nebula', 'Sh2-157': 'Lobster Claw Nebula', 'Sh2-188': 'Shrimp Nebula', 'Sh2-240': 'Spaghetti Nebula', 'Sh2-261': 'Lower’s Nebula', 'Sh2-264': 'Lambda Orionis Ring', 'Sh2-274': 'Medusa Nebula',
  'Sh2-276': 'Barnard’s Loop', 'Sh2-308': 'Dolphin Head Nebula', 'B 72': 'Snake Nebula', 'B 78': 'Pipe Nebula (bowl)', 'B 59': 'Pipe Nebula (stem)', 'B 150': 'Seahorse Nebula', 'B 143': 'Barnard’s E', 'LDN 1235': 'Shark Nebula', 'LDN 1622': 'Boogeyman Nebula', 'vdB 152': 'Wolf’s Cave Nebula',
}
// Row: name, type, raHours, decDeg, mag, maj, min, pa, con, surfBr, common, other
const row = (name, kind, ra, dec, maj, extra = []) => [name, kind, round(ra, 5), round(dec, 4), null, maj ? round(maj, 1) : null, maj ? round(maj, 1) : null, null, con(ra, dec), null, NAMES[name] ?? '', extra.join('|')]

// The same nebula measured very differently (the bright core against the whole glow), checked by hand.
const SAME = {
  'Sh2-8': 'NGC 6334', 'Sh2-25': 'NGC 6523', 'Sh2-11': 'NGC 6357', 'Sh2-45': 'NGC 6618', 'Sh2-86': 'NGC 6820', 'Sh2-100': 'NGC 6857', 'Sh2-131': 'IC 1396', 'Sh2-158': 'NGC 7538', 'Sh2-162': 'NGC 7635', 'Sh2-171': 'NGC 7822',
  'Sh2-199': 'IC 1848', 'Sh2-206': 'NGC 1491', 'Sh2-238': 'NGC 1555', 'Sh2-244': 'NGC 1952', 'Sh2-273': 'NGC 2264', 'Sh2-292': 'IC 2177', 'Sh2-311': 'NGC 2467',
  'vdB 21': 'NGC 1432', 'vdB 22': 'IC 349', 'vdB 23': 'Mel 22', 'vdB 28': 'NGC 1555', 'vdB 85': 'NGC 2282', 'vdB 93': 'IC 2177', 'vdB 100': 'IC 4592', 'vdB 103': 'IC 4601', 'vdB 105': 'IC 4603', 'vdB 106': 'IC 4604', 'vdB 108': 'IC 4605', 'vdB 124': 'IC 1287', 'vdB 137': 'IC 5076', 'vdB 141': 'Sh2-136',
}
const ngc = JSON.parse(readFileSync('public/data/openngc.json', 'utf8')).rows
const also = {}
const add = (name, id) => (also[name] ??= []).push(id)
// Messier's 102nd is most likely NGC 5866, which OpenNGC doesn't say.
add('NGC 5866', 'M 102')
const stats = {}
const out = []
/** The object of `pool` that `r` repeats, when position and size both say so. */
function twin(r, pool, kinds) {
  let best = null
  for (const o of pool) {
    if (!kinds.includes(o[1]) || Math.abs(o[3] - r[3]) > 2) continue
    const a = r[5] ?? 5
    const b = o[5] ?? a
    const s = sepArcmin(r, o)
    if (s > Math.max(3, 0.3 * Math.min(a, b)) || Math.max(a, b) / Math.min(a, b) > 2.5) continue
    if (!best || s < best.s) best = { o, s }
  }
  return best?.o ?? null
}
function merge(rows, kinds, label) {
  let same = 0
  const fresh = []
  for (const r of rows) {
    const t = (SAME[r[0]] && [...ngc, ...out].find((o) => o[0] === SAME[r[0]])) ?? twin(r, ngc, kinds) ?? twin(r, out, kinds)
    if (t) {
      add(t[0], r[0])
      if (NAMES[r[0]] && !t[10]) t[10] = NAMES[r[0]]
      same++
    } else fresh.push(r)
  }
  out.push(...fresh)
  stats[label] = `${rows.length} entries, ${same} already listed`
}

/** Sharpless's brightness class by number, also for the nebulae OpenNGC lists under its own names. */
const glow = {}
// OpenNGC names a few of these itself.
const listed = new Set(ngc.map((r) => r[0]))
merge(
  table('VII_20').map((r) => {
    const [ra, dec] = from1900(sexa(r.RA1900), sexa(r.DE1900))
    // Form 1 is circular, 2 elliptical, 3 irregular; brightness 1 to 3 is kept as a hint for ranking.
    const x = row(`Sh2-${Number(r.Sh2)}`, 'emission', ra, dec, Number(r.Diam))
    x.bright = Number(r.Bright)
    if (x.bright) glow[Number(r.Sh2)] = x.bright
    return x
  }).filter((r) => r[0] !== 'Sh2-155'),
  ['emission', 'cluster-nebula', 'nebula', 'snr', 'planetary'],
  'Sharpless',
)
add('C 9', 'Sh2-155')
merge(
  table('VII_220A').filter((r) => /^\d+[a-z]?$/.test(r.Barn)).map((r) => row(`B ${r.Barn}`, 'dark', sexa(r['_RA.icrs']), sexa(r['_DE.icrs']), Number(r.Diam) || null)).filter((r) => !listed.has(r[0])),
  ['dark'],
  'Barnard',
)
const seen = new Set()
merge(
  table('VII_7A')
    .filter((r) => Number(r.LDN) > 0 && !seen.has(r.LDN) && seen.add(r.LDN))
    .map((r) => row(`LDN ${Number(r.LDN)}`, 'dark', sexa(r['_RA.icrs']), sexa(r['_DE.icrs']), Number(r.Area) > 0 ? 120 * Math.sqrt(Number(r.Area) / Math.PI) : null)),
  ['dark'],
  'Lynds',
)
merge(table('VII_21').filter((r) => r._RA).map((r) => row(`vdB ${Number(r.VdB)}`, 'reflection', Number(r._RA) / 15, Number(r._DE), null)), ['reflection', 'cluster-nebula', 'nebula'], 'van den Bergh')

// The Caldwell list (Patrick Moore, 1995), by its NGC/IC numbers. 9, 14, 41 and 99 have their own entries.
const CALDWELL = `1 N188 2 N40 3 N4236 4 N7023 5 I342 6 N6543 7 N2403 8 N559 10 N663 11 N7635 12 N6946 13 N457 15 N6826 16 N7243 17 N147 18 N185 19 I5146 20 N7000 21 N4449 22 N7662 23 N891 24 N1275 25 N2419 26 N4244 27 N6888 28 N752 29 N5005 30 N7331 31 I405 32 N4631 33 N6992 34 N6960 35 N4889 36 N4559 37 N6885 38 N4565 39 N2392 40 N3626 42 N7006 43 N7814 44 N7479 45 N5248 46 N2261 47 N6934 48 N2775 49 N2237 50 N2244 51 I1613 52 N4697 53 N3115 54 N2506 55 N7009 56 N246 57 N6822 58 N2360 59 N3242 60 N4038 61 N4039 62 N247 63 N7293 64 N2362 65 N253 66 N5694 67 N1097 68 N6729 69 N6302 70 N300 71 N2477 72 N55 73 N1851 74 N3132 75 N6124 76 N6231 77 N5128 78 N6541 79 N3201 80 N5139 81 N6352 82 N6193 83 N4945 84 N5286 85 I2391 86 N6397 87 N1261 88 N5823 89 N6087 90 N2867 91 N3532 92 N3372 93 N6752 94 N4755 95 N6025 96 N2516 97 N3766 98 N4609 100 I2944 101 N6744 102 I2602 103 N2070 104 N362 105 N4833 106 N104 107 N6101 108 N4372 109 N3195`.split(' ')
for (let i = 0; i < CALDWELL.length; i += 2) {
  const name = CALDWELL[i + 1].replace(/^N/, 'NGC ').replace(/^I/, 'IC ')
  const o = ngc.find((r) => r[0] === name) ?? ngc.find((r) => r[11].split('|').includes(name))
  if (!o) throw new Error(`Caldwell ${CALDWELL[i]}: ${name} not found`)
  add(o[0], `C ${CALDWELL[i]}`)
}
for (const n of ['NGC 869', 'NGC 884']) add(n, 'C 14')

// Messier's 73rd, four stars that only look like a group; OpenNGC leaves it out.
out.push(['NGC 6994', 'asterism', 20.98167, -12.6333, 9, 2.8, 2.8, null, 'Aqr', null, '', 'M 73'])

writeFileSync(
  'public/data/nebulae.json',
  JSON.stringify({
    source: 'Sharpless 1959 (ApJS 4, 257), Barnard 1927, Lynds 1962 (ApJS 7, 1) and van den Bergh 1966 (AJ 71, 990), digital versions by CDS/ADC via VizieR VII/20, VII/220A, VII/7A, VII/21.',
    fields: ['name', 'type', 'raHours', 'decDeg', 'mag', 'majArcmin', 'minArcmin', 'paDeg', 'con', 'surfBr', 'commonNames', 'otherIds', 'brightness'],
    rows: out.map((r) => [...r, r.bright ?? null]),
    also,
    glow,
  }),
)
console.log(stats, out.length, 'new rows,', Object.keys(also).length, 'objects with extra names')
for (const n of ['NGC 1976', 'NGC 7000', 'NGC 1499', 'IC 434', 'B 33', 'NGC 6960', 'NGC 2237', 'NGC 2244', 'IC 1805', 'IC 1848', 'NGC 281', 'NGC 7023', 'IC 1396', 'C 9', 'NGC 7380', 'IC 5146', 'NGC 6611', 'NGC 6618']) console.log(n, also[n])
