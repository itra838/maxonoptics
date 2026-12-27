// Turns the measurements into sentences. One answer first, then what to do about it.
import type { CameraProblem } from './camera'
import type { Corners } from './corners'
import { depthUm, travelUm, type MaskReading } from './focus'
import type { RingProblem, RingReading } from './mirrors'
import type { Report } from './report'
import type { PhotoGap } from '@/lib/suggest/photo'
import { SOFT_ARCSEC } from '@/lib/suggest/photo'

export interface Advice { text: string; warn?: boolean; href?: string; link?: string }
export interface Verdict { headline: string; list: Advice[] }

const pct = (v: number) => `${Math.round(v)}%`
/** Short side as a share of the long side */
export const roundness = (ecc: number) => 100 * Math.sqrt(1 - ecc * ecc)
/** Where stars begin to look long to the eye */
const LONG = 0.6

export function cornerText(c: Corners): string {
  const size = c.tiltPercent === null ? '' : `Stars at the ${c.softest} are ${pct(c.tiltPercent)} wider than at the ${c.sharpest}.`
  switch (c.cause) {
    case 'even': return 'Star size is much the same across the picture.'
    case 'tilt': return `${size} One side being softer points to a tilted camera, or to weight pulling on the focuser.`
    case 'spacing': return `Stars in the corners are ${pct(c.edgePercent!)} wider than in the middle, on all sides. That points to spacing, or to a telescope without a flattener.`
    case 'both': return `${size} The corners are also ${pct(c.edgePercent!)} wider than the middle. That can be tilt and spacing together. Set the spacing first, then look at tilt again.`
    case 'trailing': return 'Stars are long in the same direction everywhere, so this is movement and not the optics.'
    case 'few': return 'There are too few stars in the corners to compare them. A photo of the Milky Way or an open cluster works best.'
  }
}

export function readPhoto(r: Report): Verdict {
  const { stars: s, corners: c } = r
  const list: Advice[] = []
  if (s.count === 0) return { headline: 'No stars found', list: [{ text: 'Is this a night photo with stars in focus? Flats, darks and photos of planets have nothing to measure here.' }] }
  if (s.fwhm === null || s.ecc === null) return { headline: 'Too few stars to judge', list: [{ text: `Only ${s.measured} of the stars found are clean enough to measure. Try a photo with more stars.` }] }
  const long = s.ecc > LONG, moved = c.cause === 'trailing' || (long && c.sameWay > 0.6)
  // Moved stars are wide for that reason, so nothing can be said about focus.
  const soft = !moved && s.arcsec !== null && s.arcsec > SOFT_ARCSEC && s.fwhm > 4
  if (moved) list.push({ text: `Stars are ${pct(100 / (roundness(s.ecc) / 100) - 100)} longer than wide, all in the same direction. Look at tracking first: polar alignment, guiding, balance, wind, and cables that pull.`, warn: true })
  if (c.cause !== 'trailing') {
    const spacing = c.cause === 'spacing' || c.cause === 'both'
    list.push({ text: cornerText(c), warn: c.cause === 'tilt' || spacing, ...(spacing || c.cause === 'tilt' ? { href: '/tools/backfocus', link: 'Check the spacing in Backfocus' } : {}) })
    if (spacing && c.stretch) list.push({ text: c.stretch === 'out' ? 'Corner stars stretch away from the middle. With a flattener or reducer, the camera is usually too close, so try adding a little spacing.' : 'Corner stars stretch around the middle. With a flattener or reducer, the camera is usually too far away, so try taking a little spacing out.' })
    if (c.cause === 'tilt') list.push({ text: 'To find out what is tilted, turn the camera by 90° and take another photo. If the same side of the picture stays soft, the camera is tilted. If the softness moves to another side of the picture, look at the focuser and the telescope.' })
  }
  if (soft) list.push({ text: `Stars are ${s.arcsec!.toFixed(1)} arcseconds wide. Steady air gives 2 to 4, so focus is worth another look.`, warn: true })
  if (long && !moved) list.push({ text: 'Stars are long, but not all in the same direction, so tracking is not the main cause.', warn: true })
  if (s.fwhm < 1.6) list.push({ text: 'Stars are smaller than two pixels. That is sharp, but too small to judge their shape well.' })
  if (s.saturated > 0.2 * s.count) list.push({ text: `${s.saturated} of ${s.count} stars are burnt out. A shorter exposure or lower gain keeps their color.` })
  const headline = c.cause === 'tilt' || c.cause === 'both' ? `Softer at the ${c.softest}` : moved ? 'The stars moved' : c.cause === 'spacing' ? 'Softer in all corners' : soft ? 'A little out of focus' : long ? 'Stars are long' : c.cause === 'few' ? 'Round stars' : 'Round stars, even corners'
  return { headline, list }
}

/** Everything the photo shows that a part could help with, the most telling first. Spacing is left to the reader: see `cornersOf`. */
export function gapsOf(r: Report): PhotoGap[] {
  const { stars: s, corners: c, facts: f } = r
  const out: PhotoGap[] = []
  if (s.ecc !== null && (c.cause === 'trailing' || (s.ecc > LONG && c.sameWay > 0.6))) {
    if (f.exposureSec && f.focalMm) out.push({ kind: 'moved', longerPercent: 100 / (roundness(s.ecc) / 100) - 100, exposureSec: f.exposureSec, focalMm: f.focalMm })
    return out // Trailed stars say nothing about focus or tilt.
  }
  if (c.cause === 'tilt' && c.tiltPercent) out.push({ kind: 'tilt', percent: c.tiltPercent })
  const soft = gapOf(r)
  return soft ? [...out, soft] : out
}
/** How much wider corner stars are, when all corners are soft */
export const cornersOf = (r: Report): number | null => (r.corners.cause === 'spacing' || r.corners.cause === 'both' ? r.corners.edgePercent : null)

/** The gap a product could close, if the photo shows one. Needs the telescope's size from the file. */
export function gapOf(r: Report): PhotoGap | null {
  const { arcsec, fwhm, ecc } = r.stars, { apertureMm } = r.facts
  // Trailed stars are wide for another reason.
  return arcsec && fwhm && fwhm > 4 && arcsec > SOFT_ARCSEC && ecc !== null && ecc < LONG && apertureMm ? { kind: 'soft', arcsec, apertureMm } : null
}

export interface MaskSetup { pixelUm: number | null; focalMm: number | null; apertureMm: number | null }
export interface MaskVerdict { state: 'focused' | 'off'; headline: string; text: string; travel: number | null; depth: number | null }
export function readMaskText(m: MaskReading, s: MaskSetup): MaskVerdict {
  const off = Math.abs(m.offset), noise = Math.max(0.15, 2 * m.error)
  const ratio = s.focalMm && s.apertureMm ? s.focalMm / s.apertureMm : null
  const travel = ratio && s.pixelUm ? travelUm(m.offset, s.pixelUm, ratio) : null
  const depth = ratio ? depthUm(ratio) : null
  // Without the telescope's numbers, half a pixel is as close as most people can set it.
  const focused = off <= noise || (travel !== null && depth !== null ? travel <= depth : off <= 0.5)
  const about = travel === null ? null : travel < 20 ? Math.round(travel) : Math.round(travel / 10) * 10
  return focused
    ? { state: 'focused', headline: 'In focus', travel: about, depth, text: `The middle spike runs through the crossing to within ${off < 0.1 ? 'a tenth of a pixel' : `${off.toFixed(1)} pixels`}. Lock the focuser and take the mask off.` }
    : { state: 'off', headline: 'Not in focus yet', travel: about, depth, text: `The middle spike misses the crossing by ${off.toFixed(1)} pixels${about ? `, or roughly ${(about / 1000).toFixed(2)} mm of focuser travel` : ''}. Turn the focuser a little and take the next photo. If the number shrinks, keep going that way.` }
}

export type Mirrors = 'sct' | 'newtonian' | 'other'
export function readRingText(r: RingReading, kind: Mirrors): { headline: string; text: string; warn: boolean } {
  const off = r.offPercent
  const how = kind === 'sct' ? 'Turn the three small screws on the front a little at a time, never more than an eighth of a turn. Point back at the star after each one.'
    : kind === 'newtonian' ? 'Set the main mirror with the screws at the back of the tube, a little at a time, and center the star again after each turn.'
      : 'Follow the maker’s steps for your telescope. Some designs should only be adjusted by a workshop.'
  // Below 4% the shadow looks centered to the eye, and unsteady air moves it as much. Our own choice.
  if (off < 4) return { headline: 'Mirrors lined up', warn: false, text: `The dark middle is ${off.toFixed(1)}% off center, which is as good as this check can see. For the last bit, look at a star at high power when the air is steady.` }
  const side = towards(r.towardsDeg)
  if (off < 10) return { headline: 'Slightly off', warn: false, text: `The dark middle sits ${Math.round(off)}% towards the ${side}. ${kind === 'newtonian' ? 'In a fast Newtonian a small shift is built in on purpose, so check the manual before you turn anything.' : 'Fine for wide views. For planets it is worth correcting.'} ${kind === 'newtonian' ? '' : how}`.trim() }
  return { headline: 'Mirrors need aligning', warn: true, text: `The dark middle sits ${Math.round(off)}% towards the ${side} of the picture. ${how}` }
}
export function towards(deg: number): string {
  return ['right', 'bottom right', 'bottom', 'bottom left', 'left', 'top left', 'top', 'top right'][((Math.round(deg / 45) % 8) + 8) % 8]
}
export const RING_PROBLEMS: Record<RingProblem, string> = {
  small: 'The star is still too small to read. Turn the focuser further out, until the star is a ring at least 30 pixels wide.',
  'no-hole': 'There is no dark middle here. Refractors have none, so this check does not apply to them. With a mirror telescope, move further out of focus.',
  cut: 'The ring does not fit in the picture around it. Center the star, away from others.',
  'no-ring': 'No clear ring found. Use one bright star, well out of focus, and an exposure short enough that it does not burn out.',
}
export const CAMERA_PROBLEMS: Record<CameraProblem, string> = {
  size: 'The four photos must have the same size, at least 256 pixels each way.',
  'flat-dark': 'The bright photos are too dark. Expose them so the histogram peak sits near the middle.',
  'flat-full': 'The bright photos are almost full. Expose them shorter, so the histogram peak sits near the middle.',
  'flats-differ': 'The two bright photos differ too much in brightness. Use a steady light and the same exposure for both.',
  'bias-bright': 'The dark photos are not dark. Cap the telescope and use the shortest exposure.',
  noise: 'The noise could not be read. The files may have been processed or saved with loss. Use untouched FITS or XISF files.',
}

/** Bortle class for a sky brightness, from the commonly quoted ranges. The scale itself is a judgement by eye. */
export function bortle(mag: number): string {
  const edges: [number, string][] = [[21.6, '1 to 2'], [21.3, '3'], [20.3, '4'], [19.25, '5'], [18.5, '6'], [18, '7']]
  return edges.find(([m]) => mag >= m)?.[1] ?? '8 to 9'
}
