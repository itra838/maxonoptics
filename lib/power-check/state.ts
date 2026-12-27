// The page's state, its examples, and its address: every setting survives a reload or a shared link.
import { CHEMISTRIES, CHEMISTRY_IDS, type ChemistryId } from './chemistry'
import { averageWatts, peakWatts, readLabel, requiredWh, runBudget, type Budget, type CapacityUnit, type Delivery } from './engine'
import { CUSTOM_GEAR, findGear, toLoad, type RigItem } from './gear'

export interface PowerState {
  chemistry: ChemistryId
  capacity: number | null
  unit: CapacityUnit
  volts: number | null
  printedWh: number | null
  tempC: number
  hours: number
  healthPct: number
  /** Null follows the chemistry */
  reservePct: number | null
  /** Null follows the label */
  delivery: Delivery | null
  /** Most the 12 V output can supply, in A */
  outputA: number | null
  rig: RigItem[]
  /** Battery temperature when charging. Null follows the night. */
  chargeC: number | null
  manualMinC: number | null
}

export const VOLTS = [3.2, 3.6, 3.65, 3.7, 5, 12, 12.8]
export const UNITS: CapacityUnit[] = ['mAh', 'Ah', 'Wh']
export const HEALTH = [100, 90, 80]
export const MAX_RIG = 12
export const LIMITS = { capacity: 5_000_000, printedWh: 20_000, tempMin: -30, tempMax: 45, chargeMax: 60, hoursMax: 72, watts: 500, outputA: 100 }

let next = 0
export const newUid = () => `n${++next}`

const RIG: RigItem[] = ['mount-harmonic', 'camera-cooled', 'dew-4', 'computer-small', 'usb'].map((item, i) => ({ uid: `s${i}`, item, dutyPct: 100 }))

export type StarterId = 'station' | 'bank' | 'lfp12' | 'agm'
type LabelPart = Pick<PowerState, 'chemistry' | 'capacity' | 'unit' | 'volts' | 'printedWh'>
export const STARTERS: { id: StarterId; label: string; part: LabelPart }[] = [
  { id: 'station', label: 'Power station: 80,000 mAh, 3.2 V', part: { chemistry: 'lfp', capacity: 80000, unit: 'mAh', volts: 3.2, printedWh: null } },
  { id: 'bank', label: 'Power bank: 26,800 mAh, 3.7 V', part: { chemistry: 'liion', capacity: 26800, unit: 'mAh', volts: 3.7, printedWh: null } },
  { id: 'lfp12', label: '12.8 V LiFePO4 battery: 50 Ah', part: { chemistry: 'lfp', capacity: 50, unit: 'Ah', volts: 12.8, printedWh: null } },
  { id: 'agm', label: '12 V AGM battery: 35 Ah', part: { chemistry: 'lead', capacity: 35, unit: 'Ah', volts: 12, printedWh: null } },
]
export const DEFAULT_STATE: PowerState = {
  ...STARTERS[0].part, tempC: -5, hours: 8, healthPct: 100, reservePct: null, delivery: null, outputA: null, rig: RIG, chargeC: null, manualMinC: null,
}
/** A new battery drops the old one's own settings, and keeps the night and the gear. */
export const withLabel = (s: PowerState, part: LabelPart): PowerState => ({ ...s, ...part, reservePct: null, delivery: null, outputA: null, manualMinC: null })
export const matchStarter = (s: PowerState): StarterId | null =>
  STARTERS.find(({ part: p }) => p.chemistry === s.chemistry && p.capacity === s.capacity && p.unit === s.unit && p.volts === s.volts && s.printedWh === null)?.id ?? null

/** Only a label in amp-hours at battery voltage is surely a plain 12 V battery. Anything else converts. */
export const autoDelivery = (s: PowerState): Delivery => (s.unit !== 'Wh' && (s.volts ?? (s.unit === 'Ah' ? 12 : 0)) >= 10 ? 'direct' : 'converted')

export function budgetOf(s: PowerState): Budget {
  return {
    chemistry: s.chemistry, tempC: s.tempC, healthPct: s.healthPct, reservePct: s.reservePct ?? CHEMISTRIES[s.chemistry].reservePct,
    delivery: s.delivery ?? autoDelivery(s), hours: s.hours,
  }
}

export function evaluate(s: PowerState) {
  const label = readLabel(s)
  const loads = s.rig.map(toLoad)
  const watts = averageWatts(loads)
  const budget = budgetOf(s)
  return {
    label, budget, watts, peakA: peakWatts(loads) / 12,
    outcome: label.wh === null ? null : runBudget(label.wh, watts, budget),
    required: requiredWh(watts, budget),
  }
}
export type Evaluation = ReturnType<typeof evaluate>

const VERSION = '1'
/** Nothing filled in yet: one of the ready-made labels with the ready-made night and gear. */
export const isExample = (s: PowerState) => {
  const now = encodeState(s)
  return STARTERS.some((x) => encodeState(withLabel(DEFAULT_STATE, x.part)) === now)
}

export function encodeState(s: PowerState): string {
  const q = new URLSearchParams({ v: VERSION, c: s.chemistry, u: s.unit })
  const put = (k: string, x: number | string | null) => x !== null && q.set(k, String(x))
  put('q', s.capacity); put('cv', s.volts); put('wh', s.printedWh); put('t', s.tempC); put('h', s.hours)
  if (s.healthPct !== 100) put('a', s.healthPct)
  put('r', s.reservePct); put('d', s.delivery); put('o', s.outputA); put('ct', s.chargeC); put('m', s.manualMinC)
  for (const g of s.rig) q.append('g', [g.item, g.dutyPct, ...(g.watts === undefined ? [] : [g.watts])].join('_'))
  return q.toString()
}

/** Anyone can write a link, so everything is checked and clamped. Null when the address holds no state. */
export function decodeState(search: string): PowerState | null {
  const q = new URLSearchParams(search)
  if (q.get('v') !== VERSION) return null
  const number = (raw: string | null | undefined, min: number, max: number): number | null => {
    if (raw === null || raw === undefined || raw.trim() === '') return null
    const x = Number(raw)
    return Number.isFinite(x) && x >= min && x <= max ? x : null
  }
  const pick = <T,>(raw: string | null, list: readonly T[], fallback: T): T => list.find((x) => String(x) === raw) ?? fallback
  const chemistry = pick(q.get('c'), CHEMISTRY_IDS, 'lfp')
  const rig: RigItem[] = []
  for (const raw of q.getAll('g').slice(0, MAX_RIG)) {
    const [item, duty, watts] = raw.split('_')
    if (item !== CUSTOM_GEAR && !findGear(item)) continue
    const w = number(watts, 0, LIMITS.watts)
    rig.push({ uid: newUid(), item, dutyPct: number(duty, 0, 100) ?? 100, ...(w === null ? {} : { watts: w }) })
  }
  return {
    chemistry, unit: pick(q.get('u'), UNITS, 'mAh'), capacity: number(q.get('q'), 0, LIMITS.capacity), volts: pick<number | null>(q.get('cv'), VOLTS, null),
    printedWh: number(q.get('wh'), 0, LIMITS.printedWh), tempC: number(q.get('t'), LIMITS.tempMin, LIMITS.tempMax) ?? DEFAULT_STATE.tempC,
    hours: number(q.get('h'), 0.5, LIMITS.hoursMax) ?? DEFAULT_STATE.hours, healthPct: pick(q.get('a'), HEALTH, 100), reservePct: number(q.get('r'), 0, 90),
    delivery: pick<Delivery | null>(q.get('d'), ['direct', 'converted'], null), outputA: number(q.get('o'), 0.1, LIMITS.outputA), rig,
    chargeC: number(q.get('ct'), LIMITS.tempMin, LIMITS.chargeMax), manualMinC: number(q.get('m'), LIMITS.tempMin, LIMITS.tempMax),
  }
}
