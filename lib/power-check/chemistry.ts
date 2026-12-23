// Battery chemistries: every figure here comes from a named source, and where sources disagree the more
// cautious one is used. Change a number only together with its source.

export type ChemistryId = 'lfp' | 'liion' | 'lead'

export interface Source {
  id: string
  title: string
  url: string
  /** What this tool takes from it */
  used: string
}

export const SOURCES: Source[] = [
  { id: 'victron-lfp', title: 'Victron Energy, Lithium Battery Smart: technical data', url: 'https://www.victronenergy.com/media/pg/Lithium_Battery_Smart/en/technical-data.html', used: 'LiFePO4 capacity at 25, 0 and −20 °C (100, 80 and 50 Ah for the 100 Ah model). Charging only from +5 to +50 °C, discharging from −20 to +50 °C.' },
  { id: 'practical-sailor', title: 'Practical Sailor, LFP Battery Temperature Limits', url: 'https://www.practical-sailor.com/systems-propulsion/electrical/lfp-battery-temperature-limits/', used: 'LiFePO4 at −10 °C: 50 to 70% of nameplate. The tool uses the middle, 60%, which is below a straight line through Victron’s figures.' },
  { id: 'bu-410', title: 'Battery University, BU-410: Charging at High and Low Temperatures', url: 'https://batteryuniversity.com/article/bu-410-charging-at-high-and-low-temperatures', used: 'No lithium charging below freezing, because metallic lithium plates onto the anode and stays there. Lithium charge ceiling of 45 °C. Lead-acid charging from −20 to 50 °C, slowly below freezing.' },
  { id: 'dmegc', title: 'DMEGC INR18650-26E cell specification', url: 'https://robu.in/wp-content/uploads/2024/03/3-INR18650-26E-Specification-DMEGC.pdf', used: 'Lithium-ion capacity at 1C: 80% at 0 °C, 75% at −10 °C, 70% at −20 °C. Charging faster than 0.2C is discouraged below 15 °C.' },
  { id: 'eve', title: 'EVE ICR18650/26V cell specification', url: 'https://cdn.shopify.com/s/files/1/0556/5054/9871/files/EVE_ICR18650-26V.pdf', used: 'A second lithium-ion maker with the same 70% at −20 °C, and a 0.2C charging limit from 0 to 15 °C.' },
  { id: 'panasonic', title: 'Panasonic NCR18650B datasheet', url: 'https://e2e.ti.com/cfs-file/__key/communityserver-discussions-components-files/196/Panasonic-NCR18650B-datasheet.pdf', used: 'Lithium-ion nominal voltage of 3.6 V. Charging from 0 to 45 °C, discharging from −20 to 60 °C.' },
  { id: 'victron-agm', title: 'Victron Energy, Gel and AGM Batteries datasheet', url: 'https://www.victronenergy.com/upload/documents/Datasheet-GEL-and-AGM-Batteries-EN.pdf', used: 'AGM capacity against temperature and load, read from figure 1 by eye, so within about 2 points. Charging at no more than 0.2C, which is stricter than the 0.3C Battery University gives for the cold.' },
  { id: 'lifeline', title: 'Concorde, Lifeline Batteries Technical Manual', url: 'https://www.lifelinebatteries.com/wp-content/uploads/2015/12/6-0101F-Lifeline-Technical-Manual-Final-5-06-19.pdf', used: 'About 60% of AGM capacity at −18 °C, used to lower the Victron figures at −20 °C. Sizing for 50% depth of discharge. Freezing points of a discharged battery.' },
  { id: 'anker', title: 'Anker, Why Is the Rated Capacity of Power Banks Lower Than Expected?', url: 'https://service.anker.com/article-description/Why-is-the-Rated-Capacity-of-Power-Banks-Lower-Than-Expected', used: 'mAh on a power bank counts at the 3.7 V cell. Conversion keeps 80 to 85% of the energy; the tool uses 80%.' },
  { id: 'faa', title: 'FAA PackSafe, Airline Passengers and Batteries', url: 'https://www.faa.gov/hazmat/packsafe/airline-passengers-and-batteries', used: 'Watt-hours are volts times amp-hours. Up to 100 Wh is allowed in the cabin, 101 to 160 Wh needs airline approval, more is forbidden.' },
]

export interface Chemistry {
  id: ChemistryId
  name: string
  /** Name inside a sentence */
  short: string
  cellVolts: number
  packVolts: number
  /** Cell voltages an honest label may use for its mAh figure */
  labelVolts: number[]
  /** Share of rated capacity left out by default */
  reservePct: number
  reserveWhy: string
  minDischargeC: number
  /** [°C, percent of rated capacity], cold to warm */
  curve: [number, number][]
  curveNote: string
  /** Fastest discharge, in C, that the cold figures were measured at */
  maxRateC: number
  sources: string[]
}

export const CHEMISTRIES: Record<ChemistryId, Chemistry> = {
  lfp: {
    id: 'lfp', name: 'LiFePO4', short: 'LiFePO4', cellVolts: 3.2, packVolts: 12.8, labelVolts: [3.2], reservePct: 20,
    reserveWhy: 'Stopping at 20% leaves room for a colder night or an aging pack.',
    minDischargeC: -20, curve: [[-20, 50], [-10, 60], [0, 80], [25, 100]],
    curveNote: 'Measured at 1C. A gentle load may keep a little more.', maxRateC: 1,
    sources: ['victron-lfp', 'practical-sailor', 'bu-410'],
  },
  liion: {
    id: 'liion', name: 'Lithium-ion (NMC)', short: 'lithium-ion', cellVolts: 3.6, packVolts: 10.8, labelVolts: [3.6, 3.7], reservePct: 20,
    reserveWhy: 'Stopping at 20% leaves room for a colder night or an aging pack.',
    minDischargeC: -20, curve: [[-20, 70], [-10, 75], [0, 80], [25, 100]],
    curveNote: 'Maker’s guaranteed minimums at 1C. A good cell under a gentle load does better.', maxRateC: 1,
    sources: ['dmegc', 'eve', 'panasonic', 'bu-410', 'anker'],
  },
  lead: {
    id: 'lead', name: 'Lead-acid (AGM)', short: 'AGM lead-acid', cellVolts: 2, packVolts: 12, labelVolts: [], reservePct: 50,
    reserveWhy: 'Concorde advises sizing for half the rated capacity, to protect battery life.',
    minDischargeC: -20, curve: [[-20, 55], [-10, 77], [0, 87], [10, 95], [20, 100]],
    curveNote: 'At the 20-hour rate. A heavier load takes more away, and the tool counts that.', maxRateC: 1,
    sources: ['victron-agm', 'lifeline', 'bu-410'],
  },
}
export const CHEMISTRY_IDS = Object.keys(CHEMISTRIES) as ChemistryId[]

/** AGM rows by discharge rate in C. Victron figure 1, with the slow rows at −20 °C lowered to agree with Lifeline. */
const LEAD_TEMPS = [-20, -10, 0, 10, 20]
const LEAD_ROWS: [number, number[]][] = [
  [0.05, [55, 77, 87, 95, 100]],
  [0.1, [55, 69, 78, 86, 92]],
  [0.25, [40, 55, 64, 71, 76]],
  [1, [25, 37, 46, 53, 57]],
]

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
/** Straight line between points, flat past either end */
function along(points: [number, number][], x: number): number {
  if (x <= points[0][0]) return points[0][1]
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i]
    if (x <= x1) return lerp(points[i - 1][1], y1, (x - points[i - 1][0]) / (x1 - points[i - 1][0]))
  }
  return points[points.length - 1][1]
}

/**
 * Percent of rated capacity available at a battery temperature and discharge rate (in C).
 * Null below the coldest temperature the makers rate, because there is nothing honest to extrapolate.
 */
export function capacityPct(id: ChemistryId, tempC: number, rateC = 0.05): number | null {
  const c = CHEMISTRIES[id]
  if (tempC < c.minDischargeC) return null
  if (id !== 'lead') return along(c.curve, tempC)
  // Rates are spaced by ratio, so interpolate on their logarithm.
  return along(LEAD_ROWS.map(([rate, row]) => [Math.log(rate), along(LEAD_TEMPS.map((t, i) => [t, row[i]]), tempC)]), Math.log(Math.max(rateC, 0.001)))
}

export type ChargeLevel = 'stop' | 'wait' | 'slow' | 'ok' | 'manual'
export interface ChargeVerdict {
  level: ChargeLevel
  title: string
  text: string
  /** Most charging power to use, in C */
  maxRateC: number | null
}
export interface ChargeZone {
  /** Up to, not including, this battery temperature */
  below: number
  level: ChargeLevel
  title: string
  text: string
  maxRateC: number | null
}

const HOT: ChargeZone = { below: Infinity, level: 'stop', title: 'Too hot to charge', text: 'Move it into the shade and let it cool first. Heat ages a battery quickly.', maxRateC: null }
const lithium = (id: 'lfp' | 'liion'): ChargeZone[] => [
  { below: 0, level: 'stop', title: 'Do not charge', text: 'Below freezing, charging plates metallic lithium inside the cell. The pack can look normal while it permanently loses capacity and becomes less safe.', maxRateC: null },
  { below: 5, level: 'wait', title: 'Warm it first', text: id === 'lfp' ? 'Some makers allow charging from 0 °C, but Victron sets its limit at 5 °C. The tool follows the stricter one.' : 'Cell makers allow charging from 0 °C, but this close to freezing the middle of a pack can be colder than its case.', maxRateC: null },
  { below: 15, level: 'slow', title: 'Charge gently', text: id === 'lfp' ? 'Inside the usual limits, but cold cells take charge slowly. The gentle limit here is borrowed from lithium-ion cell sheets, as a caution.' : 'Two cell makers limit charging to 0.2C until the cells reach 15 °C.', maxRateC: 0.2 },
  { below: 45.01, level: 'ok', title: 'Fine to charge', text: 'Inside the usual range for this chemistry. Use the charger made for the battery.', maxRateC: null },
  HOT,
]
export const CHARGE_ZONES: Record<ChemistryId, ChargeZone[]> = {
  lfp: lithium('lfp'),
  liion: lithium('liion'),
  lead: [
    { below: -20, level: 'stop', title: 'Do not charge', text: 'Colder than the range for charging lead-acid.', maxRateC: null },
    { below: 0, level: 'slow', title: 'Charge gently, if it is not frozen', text: 'Lead-acid accepts a slow charge below freezing. A discharged one can freeze: an empty battery near 21 °F (−6 °C), a quarter-full one near 9 °F (−13 °C). Never charge a frozen battery, and never use one with a cracked case.', maxRateC: 0.2 },
    { below: 50.01, level: 'ok', title: 'Fine to charge', text: 'Inside the usual range. Use a charger with an AGM setting and temperature compensation.', maxRateC: null },
    HOT,
  ],
}

/** The maker's own minimum always wins: it can forbid more, and it can allow what the general rule does not. */
export function chargeVerdict(id: ChemistryId, tempC: number, manualMinC: number | null = null): ChargeVerdict {
  const { level, title, text, maxRateC } = CHARGE_ZONES[id].find((z) => tempC < z.below)!
  const general: ChargeVerdict = { level, title, text, maxRateC }
  if (manualMinC === null) return general
  if (tempC < manualMinC) return { level: 'stop', title: 'Do not charge', text: 'This is colder than the minimum in your battery’s manual.', maxRateC: null }
  if ((level === 'stop' || level === 'wait') && tempC < 40) {
    return { level: 'manual', title: 'Only as your manual says', text: 'The general rule for this chemistry is not to charge at this temperature. Your maker allows it, so follow the current limit and any pre-heating step in the manual exactly.', maxRateC: null }
  }
  return general
}
