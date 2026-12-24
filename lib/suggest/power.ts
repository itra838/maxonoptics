// 12V tool: what would close the gap on a night the battery does not cover.
import { hoursText, one, temp } from '@/lib/power-check/advice'
import { count, loadWatts } from '@/lib/power-check/engine'
import { toLoad, type RigItem } from '@/lib/power-check/gear'
import { evaluate, withLabel, type Evaluation, type PowerState } from '@/lib/power-check/state'
import { labelOf, type StorePack } from '@/lib/power-check/store-packs'
import { n, type StoreItem } from '@/lib/store/item'
import { offers, pickOf, toPick, type Suggestion } from './core'

/** Smaller gains than this are not worth anyone's money. */
const WORTH_HOURS = 0.5
/** A free step is worth a mention sooner. */
const WORTH_FREE = 0.2
const BOX_C = 10

const hoursOf = (s: PowerState) => evaluate(s).outcome?.hours ?? null
const up = (a: number) => one(Math.ceil(a * 10 - 1e-6) / 10)

/** True when the night falls short or the output is too weak. Until then there is nothing to load or say. */
export const powerHasGap = (s: PowerState, e: Evaluation): boolean =>
  e.watts > 0 && e.outcome?.hours != null && (e.outcome.covers === false || (s.outputA !== null && e.peakA > s.outputA))

export function suggestPower(s: PowerState, e: Evaluation, items: StoreItem[], packs: StorePack[]): Suggestion[] {
  if (!powerHasGap(s, e)) return []
  const now = e.outcome!.hours!
  const short = e.outcome!.covers === false
  const out: Suggestion[] = []
  const peak = up(e.peakA)
  const gives = (h: number) => `${hoursText(h)} h instead of ${hoursText(now)} h${h >= s.hours ? ', enough for the night' : ''}`

  const warm = short && s.tempC < BOX_C ? hoursOf({ ...s, tempC: BOX_C }) : null
  const free = warm !== null && warm - now >= WORTH_FREE ? `An insulated box. If it holds the battery at ${temp(BOX_C)}, you get ${gives(warm)}.` : undefined

  const amps = new Map(items.map((i) => [i.handle, i]))
  const enough = packs.flatMap((p) => {
    const item = amps.get(p.handle)
    const o = evaluate(withLabel(s, labelOf(p))).outcome
    const supply = item?.x.supplyAmps
    // An unlisted output limit is not a match: it is the very thing that may be wrong now.
    return item && o?.covers && o.hours !== null && supply !== undefined && supply >= e.peakA ? [{ item, wh: p.wh, hours: o.hours, supply }] : []
  })
  const pack = offers(enough.map((x) => x.item), () => true).map((o) => enough.find((x) => x.item === o.item)!)[0]
  if (pack) {
    out.push({
      id: 'power-pack', kind: 'swap', picks: [toPick(pack.item)], free,
      title: short ? 'A pack that lasts the night' : 'A 12 V output that keeps up',
      why: `${count(pack.wh)} Wh runs this gear for ${hoursText(pack.hours)} h with the cold and the losses counted, and you need ${s.hours}. Its output gives ${n(pack.supply)} A and your gear peaks at ${peak} A.`,
    })
  } else {
    const mains = offers(items, (i, v) => i.tags.includes('power-supply') && Number(/([\d.]+)\s*A\b/.exec(v.title)?.[1] ?? i.x.supplyAmps ?? 0) >= e.peakA)[0]
    if (mains) {
      out.push({
        id: 'power-mains', kind: 'swap', picks: [pickOf(mains)], free,
        title: 'If there is an outlet nearby',
        why: `No pack in the store ${short ? 'lasts this night on one charge' : 'is listed with enough output'}. A mains supply runs as long as you like, and this one covers your ${peak} A peak. Outdoors, use a GFCI outlet and keep the supply dry.`,
      })
    } else if (free) out.push({ id: 'power-warm', kind: 'tip', title: 'Keep the battery warm', why: free, picks: [] })
  }
  if (!short) return out

  const change = (match: (r: RigItem) => boolean, to: Partial<RigItem>) => {
    const h = hoursOf({ ...s, rig: s.rig.map((r) => (match(r) ? { ...r, ...to } : r)) })
    return h !== null && h - now >= WORTH_HOURS ? h : null
  }
  const saved = (match: (r: RigItem) => boolean, to: Partial<RigItem>) =>
    s.rig.filter(match).reduce((w, r) => w + loadWatts(toLoad(r)) - loadWatts(toLoad({ ...r, ...to })), 0) * s.hours

  const laptop = (r: RigItem) => r.item === 'computer-laptop'
  const small = { item: 'computer-small', watts: undefined }
  const withSmall = change(laptop, small)
  const controller = offers(items, (i) => i.kind === 'controller')[0]
  if (withSmall !== null && controller) {
    out.push({
      id: 'power-laptop', kind: 'swap', picks: [pickOf(controller)],
      title: 'A small controller instead of the laptop',
      why: `Handing the laptop’s job to one saves about ${count(saved(laptop, small))} Wh tonight and gives ${gives(withSmall)}. Check first that it supports your camera and mount.`,
      free: 'Dim the screen, turn on battery saver, or run the laptop from its own battery.',
    })
  }

  const strap = (r: RigItem) => r.item.startsWith('dew-') && r.dutyPct === 100 && r.watts === undefined
  const half = change(strap, { dutyPct: 50 })
  const dew = offers(items, (i) => i.tags.includes('dew-controller'))[0]
  if (half !== null && dew) {
    out.push({
      id: 'power-dew', kind: 'add', picks: [pickOf(dew)],
      title: 'Turn the dew straps down',
      why: `Without a controller, straps run at full power. At half power you save ${count(saved(strap, { dutyPct: 50 }))} Wh and get ${gives(half)}.`,
      free: 'If you already have a controller, lower the heater slider above to match it.',
    })
  }
  return out.slice(0, 2)
}
