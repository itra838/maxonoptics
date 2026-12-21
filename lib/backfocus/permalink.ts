// Train state to URL query and back. Links stay readable:
//   ?v=1&r=2026-12-21&c=askar-103apo-08x&p=zwo-fd-m42_m.20.96&p=zwo-asi2600&f=antlia-2in-mounted_h.1&g=exact&b=measured
// Each part is an item id followed by "_key.value" fields. Everything read back is validated and
// clamped, because anyone can write a link.
import type { Gender, PartKind, Port, ThreadName } from '@/lib/astronomy/backfocus'
import {
  CATALOG, CUSTOM, MAX_GLASS, MAX_SLOTS, MIDDLE_KINDS, STARTERS, defaultHost, findCorrector, findFilter, findPart, newUid, starterState,
  type GlassState, type SlotState, type StarterId, type TrainState,
} from './catalog'

const VERSION = '1'
export const THREADS: ThreadName[] = ['M42', 'M48', 'M54', 'M63', 'M68', 'SCT', 'BOLT', 'OTHER']
const GENDERS: Gender[] = ['male', 'female']
export const LIMITS = { name: 80, notes: 200, lengthMm: 500, seatMm: 20, glassMm: 30, indexMin: 1, indexMax: 3 }

/** Percent-encode everything that could end a link early in Markdown or a forum's link detector. */
const urlSafe = (s: string) => encodeURIComponent(s).replace(/[!'()*~]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
/** "_" separates fields, so escape it inside text before the URL encoding. */
const text = (s: string) => s.replace(/[%_]/g, (c) => (c === '_' ? '%5F' : '%25'))
const untext = (s: string) => s.replace(/%5F/g, '_').replace(/%25/g, '%')

/** Trim, collapse line breaks and control characters, and cap length. */
export function cleanText(s: string, max: number): string {
  return s.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').trim().slice(0, max)
}

type Fields = [string, string | number | undefined][]
const join = (item: string, fields: Fields) =>
  urlSafe([item, ...fields.filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => `${k}.${typeof v === 'string' ? text(v) : v}`)].join('_'))
const portText = (p: Port | undefined) => (p ? `${p.thread ?? 'x'}-${p.gender ?? 'x'}` : undefined)

function slotText(s: SlotState): string {
  return join(s.item, [
    ['k', s.item === CUSTOM && s.kind !== 'corrector' ? s.kind : undefined], ['n', s.name], ['l', s.specMm], ['m', s.measuredMm],
    ['s', s.seatOffsetMm], ['t', portText(s.front)], ['r', portText(s.rear)], ['o', s.notes],
  ])
}

export function encodeTrain(s: TrainState): string {
  const at = new Map(s.slots.map((x, i) => [x.uid, i]))
  return [
    `v=${VERSION}`, `r=${CATALOG.revision}`, `c=${slotText(s.corrector)}`,
    ...s.slots.map((x) => `p=${slotText(x)}`),
    ...s.glass.map((g) => `f=${join(g.item, [
      ['h', g.host === 'ahead' ? 'ahead' : at.get(g.host)], ['n', g.name], ['t', g.thicknessMm], ['i', g.index], ['x', g.on ? undefined : 'off'],
    ])}`),
    `g=${s.method}`, `b=${s.basis}`,
  ].join('&')
}

/** The example this train still equals, or null once anything has been changed. */
export function matchStarter(s: TrainState): StarterId | null {
  const now = encodeTrain(s)
  return STARTERS.find((x) => encodeTrain(starterState(x.id)) === now)?.id ?? null
}

function split(value: string): { item: string; fields: Map<string, string> } {
  const [item, ...rest] = value.split('_')
  const fields = new Map<string, string>()
  for (const f of rest) {
    const dot = f.indexOf('.')
    if (dot > 0) fields.set(f.slice(0, dot), untext(f.slice(dot + 1)))
  }
  return { item, fields }
}

export interface DecodedTrain {
  state: TrainState
  /** Plain sentences about anything that could not be restored */
  issues: string[]
}

/** Returns null when the address carries no train at all. */
export function decodeTrain(search: string): DecodedTrain | null {
  const q = new URLSearchParams(search)
  if (!q.has('v') || !q.has('c')) return null
  const issues: string[] = []
  const drop = (what: string) => {
    if (!issues.includes(what)) issues.push(what)
  }

  if (q.get('v') !== VERSION) drop('This link uses a different format version. Check every value.')
  const revision = q.get('r')
  if (revision && revision !== CATALOG.revision) {
    drop(`This link was saved against catalog revision ${cleanText(revision, 12)}. Published figures may have changed since.`)
  }

  const num = (raw: string | undefined, min: number, max: number): number | undefined => {
    if (raw === undefined) return undefined
    const n = Number(raw)
    if (raw.trim() === '' || !Number.isFinite(n) || n < min || n > max) {
      drop('A number in this link was out of range and was left out.')
      return undefined
    }
    return n
  }
  const str = (raw: string | undefined, max: number) => (raw ? cleanText(raw, max) || undefined : undefined)
  const port = (raw: string | undefined): Port | undefined => {
    if (raw === undefined) return undefined
    const [t, g] = raw.split('-')
    const thread = THREADS.find((x) => x === t) ?? null
    const gender = GENDERS.find((x) => x === g) ?? null
    if ((t !== 'x' && !thread) || (g !== 'x' && !gender)) drop('A thread in this link was not recognised and is marked unknown.')
    return { thread, gender }
  }
  const compact = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T
  const common = (f: Map<string, string>) => ({
    name: str(f.get('n'), LIMITS.name), specMm: num(f.get('l'), 0, LIMITS.lengthMm), measuredMm: num(f.get('m'), 0, LIMITS.lengthMm),
    front: port(f.get('t')), rear: port(f.get('r')), notes: str(f.get('o'), LIMITS.notes),
  })
  const knownItem = (item: string, found: unknown) => {
    if (item === CUSTOM || found) return item
    drop(`“${cleanText(item, 40)}” is not in this catalog. It was restored as a custom entry; enter its figures.`)
    return CUSTOM
  }

  const c = split(q.get('c') ?? '')
  const corrector: SlotState = compact({
    uid: 'corrector', kind: 'corrector' as const, item: knownItem(c.item, findCorrector(c.item)), ...common(c.fields),
    seatOffsetMm: num(c.fields.get('s'), -LIMITS.seatMm, LIMITS.seatMm),
  })

  const rawParts = q.getAll('p')
  if (rawParts.length > MAX_SLOTS) drop(`This link lists more than ${MAX_SLOTS} parts. The rest were left out.`)
  let slots = rawParts.slice(0, MAX_SLOTS).map((value): SlotState => {
    const { item, fields } = split(value)
    const found = findPart(item)
    const k = fields.get('k') as PartKind | undefined
    const kind = found?.kind ?? (k === 'camera' || (k && MIDDLE_KINDS.includes(k)) ? k : 'spacer')
    return compact({ uid: newUid('p'), kind, item: knownItem(item, found), ...common(fields) })
  })
  // Exactly one camera, at the end.
  const lastCamera = slots.findLast((s) => s.kind === 'camera')
  if (!lastCamera || slots[slots.length - 1] !== lastCamera || slots.filter((s) => s.kind === 'camera').length !== 1) {
    drop('This link did not end in exactly one camera. Check the last part.')
    slots = [...slots.filter((s) => s.kind !== 'camera').slice(0, MAX_SLOTS - 1), lastCamera ?? { uid: newUid('p'), kind: 'camera', item: CUSTOM }]
  }

  const glass = q.getAll('f').slice(0, MAX_GLASS).map((value): GlassState => {
    const { item, fields } = split(value)
    const h = fields.get('h')
    const host = h === 'ahead' ? 'ahead' : slots[/^\d+$/.test(h ?? '') ? Number(h) : -1]?.uid
    if (!host) drop('A filter in this link had no valid position. Check where it sits.')
    return compact({
      uid: newUid('g'), item: knownItem(item, findFilter(item)), name: str(fields.get('n'), LIMITS.name),
      thicknessMm: num(fields.get('t'), 0, LIMITS.glassMm), index: num(fields.get('i'), LIMITS.indexMin, LIMITS.indexMax),
      host: host ?? defaultHost(slots), on: fields.get('x') !== 'off',
    })
  })

  return {
    state: { corrector, slots, glass, method: q.get('g') === 'third' ? 'third' : 'exact', basis: q.get('b') === 'spec' ? 'spec' : 'measured' },
    issues,
  }
}
