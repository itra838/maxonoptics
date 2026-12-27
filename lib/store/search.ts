// Product search. It reads a query the way a shopper means it: spelling mistakes, budgets ("under 300"), everyday
// words ("solar glasses") and products we don't carry, which lead to the closest ones we do.
import { goodFor } from './browse'
import { kindRank, sortItems } from './facets'
import { n, threads, usd, type Kind, type StoreItem } from './item'
import { kindPlural } from './sheet'

/** Words people type that say nothing about the product. */
const FILLER = new Set(['a', 'an', 'and', 'the', 'for', 'of', 'to', 'with', 'my', 'best', 'good', 'buy', 'cheap', 'cheapest', 'affordable', 'budget', 'low', 'cost', 'low-cost', 'top', 'new', 'some', 'dollar', 'dollars', 'usd'])

/** Everyday phrases for things the store calls something else. Applied before the query is split into words. */
const PHRASES: [RegExp, string][] = [
  [/\b(?:solar|eclipse|sun) ?glasses\b/g, 'eclipse viewers'], [/\bgo[ -]to\b/g, 'goto'], [/\bred (?:flash ?light|torch|light)\b/g, 'headlamp'],
  [/\bpower ?(?:bank|tank)\b/g, 'power'], [/\bdeep[ -]sky\b/g, 'galaxies'], [/\bsolar system\b/g, 'planets'], [/\bstar tracker\b/g, 'tracker'], [/\borion nebula\b/g, 'nebula'],
]
/** Other names for a word. A product matches when its text has any of them. */
const SYNONYMS: Record<string, string[]> = {
  reflector: ['newtonian', 'dobsonian'], sct: ['schmidt'], cassegrain: ['cassegrain', 'maksutov'], tracker: ['tracker'],
  ...same(['kid', 'kids', 'child', 'children', 'son', 'daughter', 'family', 'grandson', 'granddaughter', 'toy'], 'kids and families'),
  ...same(['beginner', 'beginners', 'starter', 'first', 'gift', 'present', 'easy'], 'beginners'),
  ...same(['planet', 'planets', 'planetary', 'saturn', 'jupiter', 'mars', 'venus', 'lunar'], 'moon and planets'),
  ...same(['nebula', 'nebulae', 'galaxy', 'galaxies', 'andromeda'], 'galaxies and nebulae'),
  ...same(['photo', 'photos', 'photography', 'imaging', 'pictures'], 'photography'),
  ...same(['sun', 'sunspots', 'eclipse'], 'watching the sun'),
  ...same(['flashlight', 'torch', 'lamp'], 'headlamp'), ...same(['battery', 'batteries', 'powerbank'], 'power'),
  autoguider: ['guide'], guiding: ['guide'], portable: ['travel'], bag: ['case'],
}
function same(words: string[], means: string): Record<string, string[]> { return Object.fromEntries(words.map((w) => [w, [means]])) }

/** A word that names the product itself. "Telescope" should open on telescopes, not on telescope cases. */
const NAMES_KIND: Record<string, Kind[]> = {
  telescope: ['scope', 'smart', 'solar-scope'], scope: ['scope', 'smart', 'solar-scope'], mount: ['mount'], camera: ['camera'], eyepiece: ['eyepiece'], filter: ['filter'],
}

interface Rival { re: RegExp; is: (i: StoreItem) => boolean }
const kind = (...k: Kind[]) => (i: StoreItem) => k.includes(i.kind)
const tag = (...t: string[]) => (i: StoreItem) => t.some((x) => i.tags.includes(x))
const design = (...d: string[]) => (i: StoreItem) => i.kind === 'scope' && d.includes(i.x.design ?? '')
/** Well-known products by other makers, and what is closest to each. Only used when nothing in the store has the name. */
const RIVALS: Rival[] = [
  { re: /\b(?:zwo )?(?:seestar|dwarf(?:lab)?|vespera|unistellar|evscope|vaonis|celestron origin)(?: ?(?:s30|s50|pro|mini|ii|iii|2|3))*\b/, is: kind('smart') },
  { re: /\b(?:zwo )?(?:asi ?air|stellarmate)(?: (?:plus|mini|pro))?\b/, is: kind('controller') },
  { re: /\b(?:zwo )?eaf\b/, is: kind('focuser') },
  { re: /\b(?:zwo )?(?:am3|am5n?)\b|\bumi ?1[47]\b|\brst ?1[35]5\b|\bnyx\b|\bhem ?\d+\b/, is: (i) => i.kind === 'mount' && /harmonic|strain/i.test(i.o.mount_drive ?? '') },
  { re: /\b(?:star adventurer|sky ?guider|polarie|sky ?tracker)(?: (?:pro|gti|2i))*\b/, is: (i) => i.kind === 'mount' && /tracker/i.test(i.o.mount_drive ?? '') },
  { re: /\b(?:h?eq[3568]-?r?|cgem|cgx|avx|advanced vx|cem ?\d+|gem ?\d+)(?: pro| ii)*\b/, is: (i) => i.kind === 'mount' && !i.x.manual && !/alt.?az|harmonic|strain|tracker/i.test(i.o.mount_drive ?? '') },
  { re: /\b(?:nexstar|edge ?hd|lx ?(?:65|85|90|200)|c(?:5|6|8|9\.25|11|14))(?: ?\d+(?:\.\d+)?)?(?: ?se| ?slt| ?evo\w*| ?hd)?\b/, is: design('sct', 'flat-sct') },
  { re: /\b(?:skymax|etx)(?: ?\d+)?\b/, is: design('maksutov') },
  { re: /\b(?:starsense|heritage|skyquest|xt ?\d+|ad ?(?:8|10|12)|z ?(?:8|10|12)|flextube|dobstuff)(?: ?\d+p?)?\b/, is: design('dobsonian') },
  { re: /\b(?:red ?cat|space ?cat|cat ?51|askar|esprit|evostar|zenith ?star|gran turismo|sharpstar)(?: ?\d+\w*)?\b/, is: (i) => i.kind === 'scope' && /refract|petzval|triplet|doublet/i.test(`${i.title} ${i.o.optical_design ?? ''}`) },
  { re: /\bl-?(?:extreme|enhance|ultimate|pro)\b|\balp-?t\b|\boptolong\b|\bantlia\b|\bidas\b|\bnbz\b/, is: (i) => i.kind === 'filter' && tag('nebula-filter', 'narrowband-filter', 'lrgb')(i) },
  { re: /\b(?:tele ?vue|nagler|delos|ethos|morpheus|hyperion)\b/, is: kind('eyepiece') },
  { re: /\b(?:lunt|coronado|solarmax|daystar|pst)(?: ?\d+\w*)?\b/, is: kind('solar-scope') },
  { re: /\b(?:jackery|bluetti|ecoflow)\b/, is: kind('power') },
]
/** Camera model numbers and the sensor inside. A number that names the sensor itself needs no line here. */
const SENSOR: Record<string, string> = { 2600: '571', 6200: '455', 2400: '410', 268: '571', 600: '455', 120: '290', 462: '662', 485: '585' }
const CAMERA = /\b(?:zwo )?(?:asi|qhy|poseidon|ares|uranus|neptune|toup\w*|atr)[ -]?(\d{3,4})?(?:m[cm]|[cm])?(?: ?(?:pro|air|duo|mini))*\b/
/** Makers we don't carry. The rest of the query still counts, so "celestron eyepiece" finds eyepieces. */
const BRANDS: [RegExp, Kind[]][] = [
  [/\b(?:celestron|sky-? ?watcher|meade|orion|bresser|gskyer|vevor|apertura|national geographic|explore scientific|william optics|vixen|takahashi|stellarvue|astro-? ?tech)\b/, ['scope', 'smart']],
  [/\b(?:zwo|player one|touptek|svbony)\b/, ['camera']], [/\b(?:ioptron|losmandy|rainbow astro)\b/, ['mount']], [/\b(?:baader|astronomik|chroma)\b/, ['filter']],
]
const RIVAL_WORDS = ['seestar', 'celestron', 'skywatcher', 'nexstar', 'vespera', 'unistellar', 'redcat', 'coronado', 'ioptron', 'baader', 'optolong']

const tidy = (q: string) => PHRASES.reduce((s, [re, to]) => s.replace(re, to), q.toLowerCase().replace(/[“”″]/g, '"').replace(/(\d) ?-?(?:inch(?:es)?\b|in\b|")/g, '$1in'))
const split = (q: string) => q.split(/[^a-z0-9./]+/).map((w) => w.replace(/^\.+|\.+$/g, '')).filter((w) => w && !FILLER.has(w))
const single = (w: string) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w)

interface Budget { min: number; max: number; text: string }
const MONEY = String.raw`(\$ ?)?(\d[\d,]*(?:\.\d+)?)(k)?(?![\d.,]*\d)(?! ?-?(?:mm|cm|in|nm|um|lbs?|pounds?|kg|x|wh|v|amps?|mah|degrees?)\b)`
const num = (d: string, k?: string) => Number(d.replace(/,/g, '')) * (k ? 1000 : 1)

/** Takes the price out of a query. A bare number is not a price: it is far more often a size or a model. */
export function readBudget(q: string): { rest: string; budget: Budget | null } {
  const cut = (m: RegExpExecArray) => `${q.slice(0, m.index)} ${q.slice(m.index + m[0].length)}`
  const ok = (sign: string | undefined, v: number) => Boolean(sign) || v >= 20
  let m = new RegExp(String.raw`(?:between |from )?${MONEY} ?(?:-|to|and) ?${MONEY}`).exec(q)
  if (m && (m[1] || m[4] || /^between/.test(m[0]))) {
    const [min, max] = [num(m[2], m[3]), num(m[5], m[6])]
    if (min < max) return { rest: cut(m), budget: { min, max, text: `from ${usd(min)} to ${usd(max)}` } }
  }
  m = new RegExp(String.raw`(?:under|below|less than|up to|max(?:imum)?|within|cheaper than|no more than|<) ?${MONEY}`).exec(q)
  if (m && ok(m[1], num(m[2], m[3]))) { const max = num(m[2], m[3]); return { rest: cut(m), budget: { min: 0, max, text: `up to ${usd(max)}` } } }
  m = new RegExp(String.raw`(?:over|above|more than|at least|>) ?${MONEY}`).exec(q)
  if (m && ok(m[1], num(m[2], m[3]))) { const min = num(m[2], m[3]); return { rest: cut(m), budget: { min, max: Infinity, text: `from ${usd(min)}` } } }
  m = new RegExp(String.raw`(?:around |about )?\$ ?(\d[\d,]*(?:\.\d+)?)(k)?`).exec(q) ?? /(?:around |about )?\b(\d[\d,]*)(k)? ?(?:dollars?|usd|bucks)\b/.exec(q)
  if (m) { const v = num(m[1], m[2]); return { rest: cut(m), budget: { min: v * 0.6, max: v * 1.1, text: `around ${usd(v)}` } } }
  return { rest: q, budget: null }
}

interface Doc { title: string; words: string[]; more: string }
const docs = new WeakMap<StoreItem, Doc>()
function doc(i: StoreItem): Doc {
  const had = docs.get(i)
  if (had) return had
  const title = i.title.toLowerCase().replace(/["″]/g, 'in')
  const more = [i.type, goodFor(i).join(' '), kindPlural(i.kind), i.tags.join(' ').replace(/-/g, ' '), i.o.sensor_model, i.o.optical_design, i.o.mount_drive, threads(i).join(' '), i.x.filterSizes?.join(' '), i.variants.map((v) => `${v.sku ?? ''} ${v.title}`).join(' '),
    i.o.focal_ratio && `f/${n(i.o.focal_ratio)}`, i.o.aperture_mm && `${i.o.aperture_mm}mm`].join(' ').toLowerCase()
  const made = { title, words: title.split(/[\s-]+/), more }
  docs.set(i, made)
  return made
}

function wordScore({ title, words, more }: Doc, word: string): number {
  for (const w of new Set([word, single(word)])) {
    if (words.some((t) => t.startsWith(w))) return 5
    if (title.includes(w)) return 3
    if (more.includes(w)) return 1
  }
  return SYNONYMS[word]?.some((s) => title.includes(s) || more.includes(s)) ? 1 : 0
}

/** The kind of product the query names, going by its last such word: a "telescope mount" is a mount. */
function wanted(words: string[]): { word?: string; kinds: Kind[] } {
  const word = words.filter((w) => NAMES_KIND[single(w)]).at(-1)
  return { word, kinds: word ? NAMES_KIND[single(word)] : [] }
}

/** Ranks by how well the words match. Every word that means something has to appear somewhere. */
function rank(items: StoreItem[], words: string[]): StoreItem[] {
  if (!words.length) return []
  const { word: noun, kinds } = wanted(words)
  return sortItems(items, 'featured').flatMap((i) => {
    const d = doc(i)
    const named = kinds.includes(i.kind)
    let score = named ? 6 : 0
    for (const w of words) {
      const s = named && w === noun ? 5 : wordScore(d, w)
      if (!s) return []
      score += s
    }
    return [{ i, score: score - Number(i.stock.mode === 'sold_out') - kindRank(i) / 200 }]
  }).sort((a, b) => b.score - a.score).map((s) => s.i)
}

/** Edits between two words, counting a swap of neighbours as one. Stops caring past `max`. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let two: number[] = [], one = Array.from({ length: b.length + 1 }, (_, k) => k)
  for (let y = 1; y <= a.length; y++) {
    const row = [y]
    for (let x = 1; x <= b.length; x++) {
      const same = a[y - 1] === b[x - 1]
      row[x] = Math.min(one[x] + 1, row[x - 1] + 1, one[x - 1] + Number(!same))
      if (x > 1 && y > 1 && a[y - 1] === b[x - 2] && a[y - 2] === b[x - 1]) row[x] = Math.min(row[x], two[x - 2] + 1)
    }
    ;[two, one] = [one, row]
  }
  return one[b.length]
}

const vocabularies = new WeakMap<StoreItem[], Map<string, number>>()
/** Every plain word the store uses, with how often. */
function vocabulary(items: StoreItem[]): Map<string, number> {
  const had = vocabularies.get(items)
  if (had) return had
  const out = new Map<string, number>()
  const add = (text: string) => { for (const w of text.toLowerCase().split(/[^a-z]+/)) if (w.length > 3) out.set(w, (out.get(w) ?? 0) + 1) }
  for (const i of items) add([i.title, i.type, kindPlural(i.kind), i.tags.join(' '), goodFor(i).join(' '), i.o.optical_design].join(' '))
  Object.keys(SYNONYMS).forEach(add)
  vocabularies.set(items, out)
  return out
}

/** The word the shopper most likely meant, or null. Model numbers are never guessed. */
function correct(word: string, known: Map<string, number>): string | null {
  if (word.length < 4 || /[^a-z]/.test(word)) return null
  const max = word.length < 7 ? 1 : 2
  let best: { w: string; d: number; count: number } | null = null
  for (const [w, count] of known) {
    if (w[0] !== word[0] && w[1] !== word[0]) continue
    const d = distance(word, w, max)
    if (d <= max && (!best || d < best.d || (d === best.d && count > best.count))) best = { w, d, count }
  }
  return best?.w ?? null
}

function rival(items: StoreItem[], q: string): { items: StoreItem[]; name: string } | null {
  const camera = CAMERA.exec(q)
  if (camera && !/\basi ?air\b/.test(q)) {
    const id = camera[1] && (SENSOR[camera[1]] ?? camera[1])
    const all = items.filter((i) => ['camera', 'guide-camera'].includes(i.kind))
    const exact = id ? all.filter((i) => i.o.sensor_model?.includes(id)) : []
    const found = exact.length ? exact : sortItems(all, 'featured')
    return found.length ? { items: found, name: camera[0].trim() } : null
  }
  for (const r of RIVALS) {
    const m = r.re.exec(q)
    const found = m && sortItems(items.filter(r.is), 'featured')
    if (m && found?.length) return { items: found, name: m[0].trim() }
  }
  for (const [re, kinds] of BRANDS) {
    const m = re.exec(q)
    if (!m) continue
    const rest = split(q.replace(re, ' ')).filter((w) => !/^\d+$/.test(w))
    const found = rest.length ? rank(items, rest) : []
    const near = found.length ? found : sortItems(items.filter((i) => kinds.includes(i.kind)), 'featured')
    if (near.length) return { items: near, name: m[0].trim() }
  }
  return null
}

export interface Found { items: StoreItem[]; /** What the search assumed, in one line, or null when it took the words as typed */ note: string | null }

export function search(items: StoreItem[], q: string, { others = true }: { /** Answer the names of products we don't carry with the closest ones */ others?: boolean } = {}): Found {
  const { rest, budget } = readBudget(tidy(q))
  const words = split(rest)
  const cheap = /\b(?:cheap(?:est)?|affordable|budget|low[ -]?cost)\b/.test(rest)
  const note: string[] = []
  let hits = words.length ? rank(items, words) : budget ? sortItems(items, 'featured') : []
  if (!hits.length && words.length) {
    const known = vocabulary(items)
    const brands = new Map(RIVAL_WORDS.map((w) => [w, 1]))
    const missing = (w: string) => !items.some((i) => wordScore(doc(i), w))
    const fixed = words.map((w) => (!missing(w) || (others && brands.has(w)) ? w : (others ? correct(w, brands) : null) ?? correct(w, known) ?? w))
    const near = others ? rival(items, rest) ?? rival(items, fixed.join(' ')) : null
    if (near) {
      hits = near.items
      note.push(`We don't carry “${near.name}”. These are the closest products in our store.`)
    } else if (fixed.some((w, k) => w !== words[k])) {
      hits = rank(items, fixed)
      if (hits.length) note.push(`Showing results for “${fixed.join(' ')}”.`)
    }
  }
  if (budget && hits.length) {
    const within = hits.filter((i) => i.price >= budget.min && i.price <= budget.max)
    if (within.length) { hits = within; note.push(`Showing prices ${budget.text}.`) }
    else {
      const off = (i: StoreItem) => (i.price > budget.max ? i.price - budget.max : budget.min - i.price)
      hits = [...hits].sort((a, b) => off(a) - off(b)).slice(0, 8)
      note.push(`Nothing we have is ${budget.text}. These come closest.`)
    }
  }
  if (cheap && hits.length > 1) {
    const { kinds } = wanted(words)
    const first = hits.filter((i) => kinds.includes(i.kind))
    hits = sortItems(first.length ? first : hits, 'price-asc')
    note.push('The lowest price comes first.')
  }
  return { items: hits, note: note.join(' ') || null }
}

/** Only products that match by name, for places where the shopper is pointing at something we list. */
export const searchItems = (items: StoreItem[], q: string, max = Infinity) => search(items, q, { others: false }).items.slice(0, max)
