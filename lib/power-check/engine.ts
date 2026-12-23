// Label arithmetic and the energy budget. Pure functions: no browser, no store.
import { CHEMISTRIES, capacityPct, type ChemistryId } from './chemistry'

export type CapacityUnit = 'mAh' | 'Ah' | 'Wh'
/** A battery that is 12 V itself, or a pack that converts its cells' voltage to 12 V */
export type Delivery = 'direct' | 'converted'

/** Everything in this tool that says "at 12 V" means exactly this */
export const BUS_VOLTS = 12
/** Direct: this tool's own allowance for cable and plug loss. Converted: the low end of Anker's 80 to 85%. */
export const DELIVERY_PCT: Record<Delivery, number> = { direct: 95, converted: 80 }

export interface Label {
  capacity: number | null
  unit: CapacityUnit
  /** Voltage printed beside the capacity. Null when none is printed. Ignored for Wh. */
  volts: number | null
  chemistry: ChemistryId
  /** Wh also printed on the pack, if any */
  printedWh: number | null
}

export type LabelFindingCode = 'volts-assumed' | 'wh-mismatch' | 'wrong-voltage' | 'wh-wins' | 'usb-rating' | 'maybe-cell'
export interface LabelFinding {
  code: LabelFindingCode
  severity: 'note' | 'warn'
  text: string
}
export interface LabelReading {
  /** Energy the label stands for. Null until there is a capacity. */
  wh: number | null
  volts: number | null
  ampHours: number | null
  /** The same energy counted at 12 V */
  ahAt12: number | null
  /** What a reader expects who takes the printed amp-hours as 12 V amp-hours */
  mythWh: number | null
  /** mythWh / wh, when the label invites that mistake */
  overstated: number | null
  flight: 'cabin' | 'approval' | 'forbidden' | 'not-lithium' | null
  findings: LabelFinding[]
}

const num = (x: number, digits = 1) => String(Number(x.toFixed(digits)))
export const count = (x: number) => Math.round(x).toLocaleString('en-US')

export function readLabel(l: Label): LabelReading {
  const chem = CHEMISTRIES[l.chemistry]
  const findings: LabelFinding[] = []
  const none: LabelReading = { wh: null, volts: null, ampHours: null, ahAt12: null, mythWh: null, overstated: null, flight: null, findings }
  if (l.capacity === null || !(l.capacity > 0)) return none

  let wh: number
  let volts: number | null = null
  let ampHours: number | null = null
  if (l.unit === 'Wh') wh = l.capacity
  else {
    ampHours = l.unit === 'mAh' ? l.capacity / 1000 : l.capacity
    // With no voltage printed: mAh is a per-cell figure, Ah on a battery is a pack figure.
    volts = l.volts ?? (l.chemistry === 'lead' ? BUS_VOLTS : l.unit === 'mAh' ? chem.cellVolts : chem.packVolts)
    wh = ampHours * volts
    if (l.volts === null) {
      findings.push({ code: 'volts-assumed', severity: 'note', text: `No voltage given, so this assumes ${num(volts)} V, the usual one for ${chem.short} quoted in ${l.unit}. Look for a Wh figure on the case; it settles the question.` })
    }
    if (l.volts === 5) findings.push({ code: 'usb-rating', severity: 'note', text: 'A 5 V rating already has one conversion loss taken off. The tool takes off the 12 V conversion as well, so the result leans low.' })
    if (l.volts !== null && l.volts < 5 && chem.labelVolts.length > 0 && !chem.labelVolts.includes(l.volts)) {
      const ratio = l.volts / chem.cellVolts
      findings.push({
        code: 'wrong-voltage', severity: 'warn',
        text: `${chem.name} cells are ${num(chem.cellVolts)} V nominal, not ${num(l.volts, 2)} V. ${ratio > 1 ? `Unless the chemistry is different, this label claims ${Math.round((ratio - 1) * 100)}% too much energy.` : 'Check the chemistry: 3.2 V belongs to LiFePO4.'}`,
      })
      // Never credit a pack with a voltage its chemistry does not have.
      if (ratio > 1) wh = ampHours * chem.cellVolts
    }
    if (l.volts !== null && l.volts >= 10 && l.unit === 'mAh' && l.capacity >= 40000 && l.chemistry !== 'lead') {
      findings.push({ code: 'maybe-cell', severity: 'warn', text: `${count(l.capacity)} mAh at ${num(l.volts)} V would be ${count(wh)} Wh. Many labels this large count at the cell voltage instead. Check the Wh figure.` })
    }
  }

  if (l.printedWh !== null && l.printedWh > 0 && l.unit !== 'Wh' && ampHours !== null) {
    const labelWh = ampHours * volts!
    if (Math.abs(l.printedWh / labelWh - 1) > 0.05) {
      findings.push({ code: 'wh-mismatch', severity: 'warn', text: `The two figures disagree. ${num(ampHours)} Ah and ${num(l.printedWh)} Wh only fit together at ${num(l.printedWh / ampHours, 2)} V, not ${num(volts!, 2)} V. The tool uses the smaller energy.` })
    } else if (!findings.some((f) => f.code === 'wrong-voltage')) findings.push({ code: 'wh-wins', severity: 'note', text: 'The Wh and the amp-hours on the label agree.' })
    wh = Math.min(wh, l.printedWh)
  }

  const cellCount = volts !== null && volts < 10
  const mythWh = cellCount && ampHours !== null ? ampHours * BUS_VOLTS : null
  return {
    wh, volts, ampHours, ahAt12: wh / BUS_VOLTS, mythWh, overstated: mythWh === null ? null : mythWh / wh,
    flight: l.chemistry === 'lead' ? 'not-lithium' : wh <= 100 ? 'cabin' : wh <= 160 ? 'approval' : 'forbidden', findings,
  }
}

export interface Load {
  /** Draw that never stops, in W at 12 V */
  baseW: number
  /** Draw at full power */
  maxW: number
  /** How hard the variable part works, 0 to 100 */
  dutyPct: number
  qty: number
}
export const loadWatts = (l: Load) => l.qty * (l.baseW + ((l.maxW - l.baseW) * l.dutyPct) / 100)
export const averageWatts = (loads: Load[]) => loads.reduce((s, l) => s + loadWatts(l), 0)
export const peakWatts = (loads: (Load & { peakW?: number })[]) => loads.reduce((s, l) => s + l.qty * Math.max(l.maxW, l.peakW ?? 0), 0)

export interface Budget {
  chemistry: ChemistryId
  tempC: number
  /** Capacity left after aging, in percent of new */
  healthPct: number
  reservePct: number
  delivery: Delivery
  hours: number
}
export interface Stage {
  id: 'label' | 'age' | 'cold' | 'reserve' | 'delivery'
  wh: number
  lostWh: number
}
export interface Outcome {
  stages: Stage[]
  capacityPct: number | null
  usableWh: number | null
  /** Null when nothing is drawing power, or when the battery is below its rated range */
  hours: number | null
  needWh: number
  covers: boolean | null
  /** Discharge rate as a multiple of capacity */
  rateC: number
}

const share = (b: Budget, wh: number, watts: number) => {
  const rateC = wh > 0 ? watts / wh : 0
  const pct = capacityPct(b.chemistry, b.tempC, rateC)
  return { rateC, pct, all: pct === null ? null : (b.healthPct / 100) * (pct / 100) * (1 - b.reservePct / 100) * (DELIVERY_PCT[b.delivery] / 100) }
}

export function runBudget(wh: number, watts: number, b: Budget): Outcome {
  const { rateC, pct, all } = share(b, wh, watts)
  const needWh = watts * b.hours
  const stages: Stage[] = [{ id: 'label', wh, lostWh: 0 }]
  const step = (id: Stage['id'], keepPct: number) => {
    const from = stages[stages.length - 1].wh
    const to = (from * keepPct) / 100
    if (from - to > 1e-9) stages.push({ id, wh: to, lostWh: from - to })
  }
  if (pct === null || all === null) return { stages, capacityPct: null, usableWh: null, hours: null, needWh, covers: null, rateC }
  step('age', b.healthPct)
  step('cold', pct)
  step('reserve', 100 - b.reservePct)
  step('delivery', DELIVERY_PCT[b.delivery])
  const usableWh = wh * all
  return { stages, capacityPct: pct, usableWh, hours: watts > 0 ? usableWh / watts : null, needWh, covers: watts > 0 ? usableWh >= needWh : null, rateC }
}

/** Smallest honest label energy that covers the night. A bigger lead-acid battery is also loaded more gently, so search. */
export function requiredWh(watts: number, b: Budget): number | null {
  if (watts <= 0 || share(b, 1, 0).all === null) return null
  const need = watts * b.hours
  let lo = need
  let hi = need * 40
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2
    if (mid * share(b, mid, watts).all! >= need) hi = mid
    else lo = mid
  }
  return hi
}
