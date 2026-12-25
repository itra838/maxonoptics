// The list behind Sky Explorer's search: planets, the Moon, every curated target plus about 15,000
// catalogue objects, named and Bayer stars, constellations and star patterns, and how they are ranked.
import { DEEP_SKY, TYPE_LABEL } from './catalog'
import { NGC_LABEL, ngcDisplay, ngcId, type NgcObject } from './openngc'
import { ASTERISMS, CONSTELLATION_FACTS, bayerSpelled, figureSpan, starFacts } from './sky-index'
import { STARS } from './star-catalog'

export type Kind = 'solar' | 'visitor' | 'deep' | 'star' | 'con' | 'ast' | 'coord'
export interface Entry {
  id: string
  name: string
  detail: string
  kind: Kind
  ra: number
  dec: number
  /** brightness, lower first, for ordering */
  mag: number
  /** normalised search text */
  text: string
  /** designations and names that mean exactly this object, without spaces: "m1", "ngc1952" */
  keys?: string[]
}

const GREEK_RE = /[αβγδεζηθικλμνξοπρστυφχψω]/g
export function normalise(s: string): string {
  return s
    .replace(GREEK_RE, (g) => ` ${bayerSpelled(g)?.toLowerCase() ?? g} `)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[¹²³⁴⁵⁶⁷⁸⁹⁰]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

export function buildStatic(): Entry[] {
  const out: Entry[] = []
  for (const c of CONSTELLATION_FACTS.values()) {
    const span = figureSpan(c.lines)
    out.push({ id: `con:${c.id}`, name: c.name, detail: `Constellation · ${c.id}`, kind: 'con', ra: span.ra, dec: span.dec, mag: 0, text: normalise(`${c.name} ${c.id} ${c.genitive}`) })
  }
  for (const a of ASTERISMS) {
    const span = figureSpan(a.lines)
    const cons = a.cons.map((c) => CONSTELLATION_FACTS.get(c)?.name ?? c)
    out.push({ id: `ast:${a.id}`, name: a.name, detail: `Star pattern · ${cons.slice(0, 3).join(', ')}`, kind: 'ast', ra: span.ra, dec: span.dec, mag: 0, text: normalise(`${a.name} asterism ${cons.join(' ')}`) })
  }
  for (const d of DEEP_SKY) {
    const con = CONSTELLATION_FACTS.get(d.constellation)?.name ?? d.constellation
    out.push({
      id: d.id,
      name: d.name !== d.id ? d.name : d.id,
      detail: `${TYPE_LABEL[d.type] ?? 'Deep sky'}${d.name !== d.id ? ` · ${d.id}` : ''} · ${con}`,
      kind: 'deep',
      ra: d.ra,
      dec: d.dec,
      mag: d.mag,
      text: normalise(`${d.name} ${d.id} ${d.id.replace(/^M(\d+)$/, 'messier $1')} ${TYPE_LABEL[d.type] ?? ''} ${con}`),
      keys: [d.id, d.id.replace(/^M(\d+)$/, 'messier $1'), d.name].map(squash),
    })
  }
  for (const s of STARS) {
    if (!s.hip) continue
    const f = starFacts(s.hip)
    if (!f || (!f.properName && !f.bayer && !f.flamsteed)) continue
    const abbr = f.con ?? ''
    const bayerShort = f.bayer ? `${f.bayer.split(' ')[0]} ${abbr}` : ''
    out.push({
      id: `star:${s.hip}`,
      name: f.display,
      detail: `Star · mag ${s.mag.toFixed(1)}${f.properName && f.bayer ? ` · ${f.bayer}` : ''}`,
      kind: 'star',
      ra: s.ra,
      dec: s.dec,
      mag: s.mag,
      text: normalise(`${f.properName ?? ''} ${f.bayer ?? ''} ${bayerShort} ${f.flamsteed ?? ''} ${f.flamsteed ? `${f.flamsteed.split(' ')[0]} ${abbr}` : ''} hip ${s.hip} ${f.hd ? `hd ${f.hd}` : ''}`),
    })
  }
  return out
}

/** "NGC 1952", "ngc1952" and "NGC-1952" all mean the same object. */
const squash = (s: string) => normalise(s).replace(/ /g, '')

/** The spelled-out forms of catalogue numbers: "Sh2-101" is also "Sharpless 101" and "Sharpless 2-101". */
function spelled(name: string): string[] {
  const m = /^(Sh2-|C |B |M |LDN |vdB )(\d+\w*)$/.exec(name)
  if (!m) return [name]
  const [, cat, n] = m
  const full: Record<string, string[]> = { 'Sh2-': [`Sharpless ${n}`, `Sharpless 2-${n}`, `Sh2 ${n}`], 'C ': [`Caldwell ${n}`], 'B ': [`Barnard ${n}`], 'M ': [`Messier ${n}`], 'LDN ': [`Lynds ${n}`], 'vdB ': [`van den Bergh ${n}`] }
  return [name, ...full[cat]]
}

/**
 * OpenNGC objects that aren't already curated targets (matched by designation or Messier number), and
 * for those that are, the other names they go by, so "NGC 1952" finds the Crab Nebula.
 */
export function buildNgc(list: readonly NgcObject[]): { entries: Entry[]; also: Map<string, string[]> } {
  const key = (x: string) => x.replace(/\s+/g, '')
  const curated = new Map(DEEP_SKY.map((d) => [key(d.id), d.id]))
  const entries: Entry[] = []
  const also = new Map<string, string[]>()
  for (const o of list) {
    const names = [o.name, ...o.other, ...o.common].flatMap(spelled)
    const known = [o.name, ...o.other].map((x) => curated.get(key(x))).find(Boolean)
    if (known) {
      also.set(known, [...(also.get(known) ?? []), ...names])
      continue
    }
    const con = CONSTELLATION_FACTS.get(o.con)?.name ?? o.con
    const display = ngcDisplay(o)
    entries.push({
      id: ngcId(o),
      name: display,
      detail: `${NGC_LABEL[o.kind]}${display !== o.name ? ` · ${o.name}` : ''}${o.mag != null ? ` · mag ${o.mag.toFixed(1)}` : ''} · ${con}`,
      kind: 'deep',
      ra: o.ra,
      dec: o.dec,
      mag: o.mag ?? 99,
      text: normalise(`${names.join(' ')} ${[o.name, ...o.other].map(key).join(' ')} ${NGC_LABEL[o.kind]} ${con}`),
      keys: names.map(squash),
    })
  }
  return { entries, also }
}

/** The curated entries with the other names the catalogue has for them. */
export function withNames(entries: readonly Entry[], also: ReadonlyMap<string, string[]>): Entry[] {
  return entries.map((e) => {
    const names = also.get(e.id)
    return names ? { ...e, text: `${e.text} ${names.map((n) => `${normalise(n)} ${squash(n)}`).join(' ')}`, keys: [...(e.keys ?? []), ...names.map(squash)] } : e
  })
}

/** Everything that matches what was typed, best first. */
export function searchSky(all: readonly Entry[], query: string): Entry[] {
  const q = normalise(query)
  const tokens = q.split(' ')
  const joined = q.replace(/ /g, '')
  return all
    .map((e) => ({ e, s: score(e, q, joined, tokens) }))
    .filter((x) => x.s < Infinity)
    .sort((a, b) => a.s - b.s || a.e.mag - b.e.mag)
    .map((x) => x.e)
}

function score(e: Entry, q: string, joined: string, tokens: string[]): number {
  const name = normalise(e.name)
  if (name === q) return 0
  // "M1" is the Crab Nebula, not the first of M10 to M19.
  if (e.keys?.includes(joined)) return 0.5
  if (name.startsWith(q)) return 1
  // Every word typed must match: a whole word scores best, then the start of a word, then (for 3+
  // letters) anywhere inside one, so "alpha ori" finds α Orionis before α Canis Majoris.
  const words = e.text.split(' ')
  let total = 2
  for (const t of tokens) {
    if (words.includes(t)) continue
    if (words.some((w) => w.startsWith(t))) total += 0.4
    else if (t.length >= 3 && e.text.includes(t)) total += 1.2
    else return Infinity
  }
  return total + (e.kind === 'star' ? 0.1 : 0)
}
