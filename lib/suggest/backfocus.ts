// Backfocus tool: the store part that closes the gap the train has now. Each suggestion is tried in a
// copy of the train first, so the sentence reports what the tool will show, and "Try it" can apply it.
import { analyzeTrain, checkJoint, type Port, type ThreadName, type TrainAnalysis } from '@/lib/astronomy/backfocus'
import { CUSTOM, MAX_SLOTS, defaultHost, newUid, resolveTrain, type SlotKind, type SlotState, type TrainState } from '@/lib/backfocus/catalog'
import { LIMITS, cleanText } from '@/lib/backfocus/permalink'
import { fixed } from '@/lib/backfocus/records'
import type { StoreItem } from '@/lib/store/item'
import { offers, pickOf, type Offer, type Suggestion } from './core'

export interface TrainSuggestion extends Suggestion {
  /** The train with the part fitted */
  next?: TrainState
}

const REAL: ThreadName[] = ['M42', 'M48', 'M54', 'M63', 'M68', 'SCT']
const threadOf = (s: string): ThreadName | null => REAL.find((t) => s === t || new RegExp(`^${t}(x|$)`, 'i').test(s)) ?? null
const has = (i: StoreItem, t: ThreadName) => (i.o.thread_interface ?? []).some((x) => threadOf(x) === t)

const analyze = (s: TrainState) => analyzeTrain(resolveTrain(s))
const slot = (kind: SlotKind, title: string, specMm: number, front?: Port, rear?: Port): SlotState => ({
  uid: newUid('p'), kind, item: CUSTOM, name: cleanText(title, LIMITS.name), specMm, ...(front && rear ? { front, rear } : {}),
})
const insertBefore = (s: TrainState, uid: string, add: SlotState[]): TrainState | null => {
  const at = s.slots.findIndex((x) => x.uid === uid)
  return at < 0 || s.slots.length + add.length > MAX_SLOTS ? null : { ...s, slots: [...s.slots.slice(0, at), ...add, ...s.slots.slice(at)] }
}

/** "0.07 mm short", as the readout will put it */
function left(a: TrainAnalysis): string {
  if (a.deltaMm === null) return ''
  return Math.abs(a.deltaMm) < 0.05 ? 'on the calculated plane' : `${fixed(Math.abs(a.deltaMm))} mm too ${a.deltaMm < 0 ? 'short' : 'long'}`
}

function adapter(s: TrainState, a: TrainAnalysis, items: StoreItem[]): TrainSuggestion | null {
  for (const j of a.joints) {
    if (j.result !== 'thread-mismatch' || !REAL.includes(j.rear.thread!) || !REAL.includes(j.front.thread!)) continue
    // Which way round the adapter goes follows from the threads and genders on either side.
    const turn = (i: StoreItem): [Port, Port] | null => {
      const ends = i.x.ends?.map((e): Port => ({ thread: threadOf(e.thread), gender: e.gender }))
      if (!ends || ends.some((e) => e.thread === null)) return null
      const meets = (x: Port, y: Port) => x.thread === y.thread && checkJoint(x, y) !== 'gender-clash'
      for (const [front, rear] of [[ends[0], ends[1]], [ends[1], ends[0]]]) if (meets(j.rear, front) && meets(rear, j.front)) return [front, rear]
      return null
    }
    const offer = offers(items, (i) => i.kind === 'adapter' && i.o.optical_path_length_mm !== undefined && turn(i) !== null)[0]
    if (!offer) continue
    const mm = offer.item.o.optical_path_length_mm!
    const [front, rear] = turn(offer.item)!
    const next = insertBefore(s, j.toUid, [slot('adapter', offer.item.title, mm, front, rear)])
    if (!next) continue
    const then = left(analyze(next))
    return {
      id: 'train-adapter', kind: 'add', picks: [pickOf(offer)], next,
      title: `Join ${j.rear.thread} to ${j.front.thread}`,
      why: `${j.fromName} ends in ${j.rear.thread} and ${j.toName} starts with ${j.front.thread}. This adapter joins them and takes up ${fixed(mm)} mm${then && `, which puts the train ${then}`}.`,
      free: 'Look through the boxes your camera and corrector came in. Many include this adapter.',
    }
  }
  return null
}

interface Stack { offers: Offer[]; rings: { mm: number; title: string }[]; shimMm: number; left: number; price: number }

/** Subset of a set that comes closest to a length without passing it */
function subset(sizes: number[], needMm: number): number[] {
  let best: number[] = []
  let bestSum = 0
  const limit = Math.round(needMm * 100) + 5
  const walk = (k: number, taken: number[], sum: number) => {
    if (sum > bestSum || (sum === bestSum && taken.length < best.length)) [best, bestSum] = [taken, sum]
    for (let i = k; i < sizes.length; i++) {
      const next = sum + Math.round(sizes[i] * 100)
      if (next <= limit) walk(i + 1, [...taken, sizes[i]], next)
    }
  }
  walk(0, [], 0)
  return best
}

/** The cheapest store rings that reach a length in one thread. Two products at most, and shims for the last bit. */
function stackFor(needMm: number, thread: ThreadName, items: StoreItem[]): Stack | null {
  const rings = offers(items, (i) => i.kind === 'spacer' && !i.tags.includes('shim') && has(i, thread) && (i.o.optical_path_length_mm !== undefined || !!i.x.lengths))
  const shims = offers(items, (i) => i.tags.includes('shim') && has(i, thread) && !!i.x.lengths)[0]
  const mm = (o: Offer) => o.item.o.optical_path_length_mm!
  // Pairs grow with the square of the list, so a very large catalogue is cut to the best offers.
  const single = rings.filter((o) => mm(o) <= needMm + 0.05).slice(0, 80)
  const sets: Pick<Stack, 'offers' | 'rings'>[] = [{ offers: [], rings: [] }]
  const ring = (o: Offer) => ({ mm: mm(o), title: o.item.title })
  single.forEach((a, k) => {
    sets.push({ offers: [a], rings: [ring(a)] })
    for (const b of single.slice(k + 1)) sets.push({ offers: [a, b], rings: [ring(a), ring(b)] })
  })
  for (const o of rings) if (o.item.x.lengths) sets.push({ offers: [o], rings: subset(o.item.x.lengths, needMm).map((x) => ({ mm: x, title: `${o.item.title}, ${x} mm` })) })

  let best: Stack | null = null
  const score = (x: Stack) => [Math.max(0, Math.round(x.left * 10) - 1), x.offers.length, x.price]
  const better = (x: Stack, y: Stack) => {
    const [p, q] = [score(x), score(y)]
    const at = p.findIndex((v, k) => v !== q[k])
    return at >= 0 && p[at] < q[at]
  }
  for (const c of sets) {
    const rest = needMm - c.rings.reduce((t, r) => t + r.mm, 0)
    if (rest < -0.05) continue
    const tries = [{ ...c, shimMm: 0 }]
    if (shims && rest >= 0.1 && c.offers.length < 2) tries.push({ offers: [...c.offers, shims], rings: c.rings, shimMm: subset(shims.item.x.lengths!, rest).reduce((t, x) => t + x, 0) })
    for (const t of tries) {
      if (t.offers.length === 0 || (t.shimMm === 0 && t.rings.length === 0)) continue
      const made: Stack = { ...t, left: Math.abs(rest - t.shimMm), price: t.offers.reduce((p, o) => p + o.variant.price, 0) }
      if (!best || better(made, best)) best = made
    }
  }
  return best
}

function spacing(s: TrainState, a: TrainAnalysis, items: StoreItem[]): TrainSuggestion | null {
  const rebuild = a.correction.action === 'rebuild'
  const own = s.slots.filter((x) => x.kind === 'spacer' || x.kind === 'shim')
  const slots = s.slots.filter((x) => !own.includes(x))
  // Too long means the spacers in the train come out and shorter ones go in.
  const base: TrainState = rebuild ? { ...s, slots, glass: s.glass.map((g) => (own.some((o) => o.uid === g.host) ? { ...g, host: defaultHost(slots) } : g)) } : s
  const from = rebuild ? analyze(base) : a
  if (from.deltaMm === null || from.deltaMm > -0.1) return null
  const needMm = -from.deltaMm
  const found: { stack: Stack; next: TrainState; thread: ThreadName }[] = []
  for (const j of from.joints) {
    const t = j.rear.thread
    if (!t || t !== j.front.thread || !REAL.includes(t) || j.result === 'gender-clash' || found.some((f) => f.thread === t)) continue
    const stack = stackFor(needMm, t, items)
    // A stack that leaves half a millimetre is not a fix worth paying for.
    if (!stack || stack.left > Math.min(0.5, needMm * 0.2)) continue
    const shim = stack.offers.find((o) => o.item.tags.includes('shim'))
    const next = insertBefore(base, j.toUid, [
      ...stack.rings.map((r) => slot('spacer', r.title, r.mm, { thread: t, gender: 'female' }, { thread: t, gender: 'male' })),
      ...(shim ? [slot('shim', shim.item.title, Math.round(stack.shimMm * 100) / 100)] : []),
    ])
    if (next) found.push({ stack, next, thread: t })
  }
  if (!found.length) return null
  const { stack, next, thread } = found.sort((x, y) => x.stack.offers.length - y.stack.offers.length || x.stack.price - y.stack.price)[0]
  const rings = stack.rings.map((r) => r.mm).sort((x, y) => y - x).join(' + ')
  const list = [...(rings ? [`${rings} mm of ${thread} rings`] : []), ...(stack.shimMm ? [`${fixed(stack.shimMm)} mm of ${thread} shims`] : [])].join(' and ')
  return {
    id: 'train-spacing', kind: rebuild ? 'swap' : 'add', next,
    picks: stack.offers.map(pickOf),
    title: rebuild ? `Shorter ${thread} spacing` : `Fill the last ${fixed(needMm)} mm`,
    why: `${rebuild ? `Take out the ${fixed((a.correction as { spacersNowMm: number }).spacersNowMm)} mm you have and use` : 'Use'} ${list}. That leaves the train ${left(analyze(next))}.`,
    ...(needMm >= 5 ? { free: 'Check your camera’s box first. Many come with 16.5 and 21 mm rings.' }
      : needMm < 1.5 ? { free: 'Shoot a test frame. If the stars are round in all four corners, leave it as it is.' } : {}),
  }
}

/** Too long even with every spacer out: something has to leave the train or get thinner. */
function thinner(s: TrainState, a: TrainAnalysis, items: StoreItem[]): TrainSuggestion | null {
  if (a.correction.action !== 'impossible') return null
  const over = a.correction.overrunMm
  const train = resolveTrain(s)
  const mm = (uid: string) => { const p = train.parts.find((x) => x.uid === uid); return (s.basis === 'measured' ? p?.measuredMm : null) ?? p?.specMm ?? 0 }
  const spare = s.slots.find((x) => (x.kind === 'rotator' || x.kind === 'tilt') && mm(x.uid) >= over)
  if (spare) {
    return {
      id: 'train-remove', kind: 'tip', picks: [], title: 'Take one part out',
      why: `${train.parts.find((p) => p.uid === spare.uid)!.name} takes up ${fixed(mm(spare.uid))} mm and the picture does not depend on it. Without it the train can reach focus.`,
    }
  }
  for (const [k, x] of s.slots.entries()) {
    if (x.kind !== 'wheel' && x.kind !== 'drawer' && x.kind !== 'oag') continue
    const before = k === 0 ? train.corrector.rear.thread : train.parts[k - 1].rear.thread
    const after = train.parts[k + 1]?.front.thread
    if (!before || !after || !REAL.includes(before) || !REAL.includes(after)) continue
    const offer = offers(items, (i) => i.kind === x.kind && has(i, before) && has(i, after) && (i.o.optical_path_length_mm ?? Infinity) <= mm(x.uid) - over)[0]
    if (!offer) continue
    const length = offer.item.o.optical_path_length_mm!
    const part = { ...slot(x.kind, offer.item.title, length, { thread: before, gender: null }, { thread: after, gender: null }), uid: x.uid }
    const next = { ...s, slots: s.slots.map((y) => (y === x ? part : y)) }
    return {
      id: 'train-thinner', kind: 'swap', picks: [pickOf(offer)], next, title: 'A thinner part here',
      why: `This one takes up ${fixed(length)} mm instead of ${fixed(mm(x.uid))} mm, with the same threads. Spacers can then set the exact distance.`,
    }
  }
  return null
}

/** True when the train has a problem a part could solve. Until then nothing is loaded or shown. */
export const trainHasGap = (a: TrainAnalysis): boolean =>
  a.joints.some((j) => j.result === 'thread-mismatch') || (!a.withinTolerance && a.correction.action !== 'none' && a.correction.action !== 'unknown')

export function suggestTrain(s: TrainState, a: TrainAnalysis, items: StoreItem[]): TrainSuggestion[] {
  if (!trainHasGap(a)) return []
  // One step at a time: an adapter changes the length, so spacing waits until the threads meet.
  const join = adapter(s, a, items)
  if (join) return [join]
  if (a.withinTolerance) return []
  const fix = a.correction.action === 'impossible' ? thinner(s, a, items) : spacing(s, a, items)
  return fix ? [fix] : []
}
