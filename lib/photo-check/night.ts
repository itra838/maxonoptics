// Compares the photos of one night and names the ones that would spoil a stack.
import type { Facts } from './photo'
import { median, spread } from './stars'

export interface Frame {
  name: string
  width: number
  height: number
  facts: Pick<Facts, 'kind' | 'filter' | 'start' | 'startText' | 'exposureSec' | 'sensorC' | 'target'>
  /** All stars found */
  stars: number
  measured: number
  fwhm: number | null
  hfr: number | null
  ecc: number | null
  /** Median of the sky background, percent of the way from black to white */
  sky: number
}
export type Fault = 'soft' | 'long' | 'few' | 'bright' | 'none'
export interface Rated extends Frame { faults: Fault[]; /** Which photos it is compared with */ group: string }
export interface Night {
  frames: Rated[]
  good: number
  exposureSec: number
  goodSec: number
  /** Star size in the last quarter against the first, percent, when it grew steadily */
  drift: number | null
  /** Groups with too few photos to judge */
  thin: string[]
}

export const FAULTS: Record<Fault, { label: string; why: string }> = {
  soft: { label: 'Soft stars', why: 'Focus moved, dew formed, or the air was unsteady.' },
  long: { label: 'Long stars', why: 'Wind, a cable that pulled, or a guiding slip.' },
  few: { label: 'Fewer stars', why: 'Thin cloud, dew, or the target was low.' },
  bright: { label: 'Bright sky', why: 'Moonlight, dawn, cloud lit from below, or a passing light.' },
  none: { label: 'No stars', why: 'Thick cloud, a closed cap, or very poor focus.' },
}
/** Fewer than this cannot show what is normal for the night */
export const MIN_GROUP = 5

const groupOf = (f: Frame) => [f.facts.target, f.facts.filter ?? 'No filter named', f.facts.exposureSec ? `${Number(f.facts.exposureSec.toFixed(2))} s` : null, `${f.width}×${f.height}`].filter(Boolean).join(', ')

/** The usual value, taken from the better half, because on a poor night the middle photo can be a poor one too. */
const usual = (v: number[], low: boolean) => {
  const s = [...v].sort((a, b) => (low ? a - b : b - a))
  return median(s.slice(0, Math.max(3, Math.ceil(s.length * 0.6))))
}

export function compareNight(input: Frame[]): Night {
  const lights = input.filter((f) => f.facts.kind === null || f.facts.kind === 'light')
  const order = new Map(lights.map((f, i) => [f, i]))
  lights.sort((a, b) => (a.facts.start ?? 0) - (b.facts.start ?? 0) || order.get(a)! - order.get(b)!)
  const groups = new Map<string, Frame[]>()
  for (const f of lights) groups.set(groupOf(f), [...(groups.get(groupOf(f)) ?? []), f])

  const faults = new Map<Frame, Fault[]>()
  const thin: string[] = []
  for (const [name, all] of groups) {
    const seen = all.filter((f) => f.fwhm !== null)
    if (all.length < MIN_GROUP || seen.length < 3) {
      thin.push(name)
      for (const f of all) faults.set(f, f.stars === 0 ? ['none'] : [])
      continue
    }
    const size = usual(seen.map((f) => f.fwhm!), true), sizeDev = spread(seen.map((f) => f.fwhm!))
    const round = usual(seen.map((f) => f.ecc!), true)
    const count = usual(all.map((f) => f.stars), false), sky = usual(all.map((f) => f.sky), true), skyDev = spread(all.map((f) => f.sky))
    for (const f of all) {
      const out: Fault[] = []
      if (f.stars < 3 || f.fwhm === null) out.push(f.stars < 0.3 * count ? 'none' : 'few')
      else {
        if (f.fwhm > 1.25 * size && f.fwhm - size > 1.5 * sizeDev) out.push('soft')
        // Eccentricity 0.6 is a star a quarter longer than it is wide, which begins to show.
        if (f.ecc! > 0.6 && f.ecc! > round + 0.12) out.push('long')
        if (f.stars < 0.6 * count) out.push('few')
      }
      if (f.sky > 1.5 * sky && f.sky - sky > 1.5 * skyDev) out.push('bright')
      faults.set(f, out)
    }
  }
  const frames = lights.map((f) => ({ ...f, faults: faults.get(f)!, group: groupOf(f) }))
  const kept = frames.filter((f) => !f.faults.length)
  const sec = (l: Rated[]) => l.reduce((t, f) => t + (f.facts.exposureSec ?? 0), 0)
  return { frames, good: kept.length, exposureSec: sec(frames), goodSec: sec(kept), drift: driftOf([...groups.values()].sort((a, b) => b.length - a.length)[0] ?? []), thin }
}

/** Focus creep: size that climbs through the night, not one bad patch. Needs known times or file order. */
function driftOf(group: Frame[]): number | null {
  const v = group.flatMap((f) => (f.fwhm === null ? [] : [f.fwhm]))
  if (v.length < 8) return null
  const q = Math.floor(v.length / 4)
  const grown = median(v.slice(-q)) / median(v.slice(0, q)) - 1
  // Rank correlation with time (Kendall): how many pairs grew against how many shrank.
  let up = 0, all = 0
  for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) { up += Math.sign(v[j] - v[i]); all++ }
  return grown > 0.2 && up / all > 0.45 ? 100 * grown : null
}

/** A leading =, +, - or @ would run as a formula in a spreadsheet, so it is defused. */
const cell = (v: string | number | null) => {
  const s = v === null ? '' : typeof v === 'number' ? String(Number(v.toFixed(3))) : /^[=+\-@\t]/.test(v) ? `'${v}` : v
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
export const nightCsv = (n: Night) => [
  'File,Start,Filter,Exposure (s),Stars,Star width FWHM (px),Half-flux radius (px),Elongation (eccentricity),Sky (% of full),Verdict',
  ...n.frames.map((f) => [f.name, f.facts.startText, f.facts.filter, f.facts.exposureSec, f.stars, f.fwhm, f.hfr, f.ecc, f.sky, f.faults.map((x) => FAULTS[x].label).join('; ') || 'Keep'].map(cell).join(',')),
].join('\r\n')

/** The evening a photo belongs to: before noon still counts as the night before. In the file's own clock. */
export function eveningOf(start: number): string {
  return new Date(start - 12 * 3600000).toISOString().slice(0, 10)
}
