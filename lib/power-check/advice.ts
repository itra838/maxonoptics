// Turns an evaluation into plain sentences. Rounding always leans toward the cautious side.
import { CHEMISTRIES } from './chemistry'
import { BUS_VOLTS, count, loadWatts } from './engine'
import { findGear, toLoad } from './gear'
import type { Evaluation, PowerState } from './state'

// The last step turns −0 into 0.
export const toF = (c: number) => Math.round((c * 9) / 5 + 32) || 0
/** Kept to 0.01, so a whole °F comes back as the same whole °F */
export const toC = (f: number) => Math.round(((f - 32) * 500) / 9) / 100
const minus = (x: number) => String(x).replace('-', '−')
export const temp = (c: number) => `${minus(toF(c))} °F (${minus(Math.round(c))} °C)`
export const one = (x: number) => x.toFixed(1)
/** Hours shown rounded down */
export const hoursText = (h: number) => (h >= 100 ? 'over 100' : (Math.floor(h * 10 + 1e-6) / 10).toFixed(1))
/** Energy to buy, rounded up */
export const roundNeed = (wh: number) => (wh > 1000 ? Math.ceil(wh / 50) * 50 : Math.ceil(wh / 10) * 10)
export const rigName = (item: string) => findGear(item)?.name ?? 'Other device'

/** Electrolyte freezing point at a state of charge, from Lifeline table 6-2 */
function freezeC(chargePct: number): number {
  const t: [number, number][] = [[0, -6], [25, -13], [50, -25], [75, -47], [100, -70]]
  const i = Math.max(1, t.findIndex(([p]) => chargePct <= p))
  const [[a, x], [b, y]] = [t[i - 1], t[i]]
  return x + ((y - x) * (chargePct - a)) / (b - a)
}

export interface Advice {
  code: 'cold-range' | 'output' | 'output-ask' | 'rate' | 'shutoff' | 'freeze' | 'biggest'
  severity: 'note' | 'warn'
  text: string
}

export function headline(s: PowerState, e: Evaluation): string {
  if (!e.outcome) return 'Enter the capacity printed on the battery.'
  if (e.outcome.capacityPct === null) return `Makers do not rate this battery below ${temp(CHEMISTRIES[s.chemistry].minDischargeC)}, so there is no honest runtime to give. Keep it warmer.`
  if (e.outcome.hours === null) return 'Add something that draws power.'
  const spare = e.outcome.hours - s.hours
  if (spare >= 0) return spare < s.hours * 0.1 ? 'It just covers the night. A colder spell would use up the margin.' : `It covers the night, with about ${hoursText(spare)} h to spare.`
  return `It stops ${one(Math.ceil(-spare * 10 - 1e-6) / 10)} h before the night ends.`
}

export function advise(s: PowerState, e: Evaluation): Advice[] {
  const out: Advice[] = []
  const { outcome: o, watts, peakA } = e
  if (peakA > 0) {
    const peak = one(Math.ceil(peakA * 10 - 1e-6) / 10)
    if (s.outputA === null) out.push({ code: 'output-ask', severity: 'note', text: `With everything at full power the rig takes up to ${peak} A. Check that the 12 V output can supply that.` })
    else if (peakA > s.outputA) out.push({ code: 'output', severity: 'warn', text: `The rig can take ${peak} A, more than the ${s.outputA} A output. The pack may shut off.` })
  }
  if (o && o.rateC > CHEMISTRIES[s.chemistry].maxRateC) out.push({ code: 'rate', severity: 'warn', text: 'The rig would empty this battery in under an hour. The capacity figures do not hold at that rate, and many packs cannot supply it.' })
  if (watts > 0 && watts < 5 && e.budget.delivery === 'converted') out.push({ code: 'shutoff', severity: 'note', text: 'Some packs switch themselves off under a small load. Celestron lists one that does so below 420 mA.' })
  if (s.chemistry === 'lead' && s.tempC <= freezeC(e.budget.reservePct)) out.push({ code: 'freeze', severity: 'warn', text: `Emptied to ${e.budget.reservePct}%, this battery can freeze at ${temp(freezeC(e.budget.reservePct))}. Keep more in reserve, or keep it warmer.` })
  const top = s.rig.map((r) => ({ r, w: loadWatts(toLoad(r)) })).sort((a, b) => b.w - a.w)[0]
  if (top && s.rig.length > 1 && watts > 0 && top.w / watts >= 0.35) {
    const dial = findGear(top.r.item)?.dial
    out.push({ code: 'biggest', severity: 'note', text: `${rigName(top.r.item)} takes ${Math.round((top.w / watts) * 100)}% of the energy.${dial && top.r.watts === undefined && top.r.dutyPct > 50 ? ` Lowering ${dial.toLowerCase()} helps most.` : ''}` })
  }
  return out
}

/** The required energy written the way packs of this kind are sold */
export function requiredLabel(s: PowerState, requiredWh: number): string {
  const rounded = roundNeed(requiredWh)
  const wh = count(rounded)
  const v = s.unit === 'Wh' ? null : s.volts
  if (v === null) return `${wh} Wh`
  const ah = rounded / v
  return v < 10 ? `${wh} Wh, or ${count(Math.ceil(ah) * 1000)} mAh at ${v} V` : `${wh} Wh, or ${count(Math.ceil(ah))} Ah at ${v} V`
}
export const at12 = (wh: number) => `${one(Math.floor((wh / BUS_VOLTS) * 10 + 1e-6) / 10)}`
