// What an eye or a telescope really shows under a given sky. The score, the object cards and the
// details beside the map all ask here, so they can't contradict each other.
import { telescopeLimitingMag, type OpticsReadout } from './optics'
import { limitingMagnitude } from './sky-variables'
import type { SkyVariables, TargetType } from './types'

/** Types whose light is a spread-out glow, so the brightness of the sky decides whether it shows. */
const DIFFUSE: readonly TargetType[] = ['galaxy', 'emission', 'reflection', 'snr', 'nebula', 'dark-nebula']

/**
 * Objects whose bright heart is far brighter than their total light spread over their catalogued size,
 * mag per square arcsecond, rounded. The average includes faint wings that nobody judges them by.
 */
const BRIGHT_HEART: Record<string, number> = { M42: 20.8, 'NGC 3372': 20.8, M31: 21 }
export const brightHeart = (id: string): number | null => BRIGHT_HEART[id.replace(/^ngc:/, '')] ?? null

export interface Seen {
  id: string
  type: TargetType
  mag: number
  sizeArcmin: readonly [number, number]
}

const area = (t: Seen) => Math.max(0.01, t.sizeArcmin[0] * t.sizeArcmin[1])

/** Average brightness, mag per square arcsecond. */
export const surfaceMag = (t: Seen) => brightHeart(t.id) ?? t.mag + 2.5 * Math.log10((Math.PI / 4) * area(t) * 3600)

/** Magnitude it behaves like: spread-out light is harder to see than a star. A star cluster shows its stars, so it isn't. */
export function effectiveMag(t: Seen): number {
  if (t.type === 'planet' || t.type === 'moon' || t.type === 'double-star' || t.type === 'open-cluster' || t.type === 'star-cloud') return t.mag
  if (brightHeart(t.id) != null) return t.mag
  const spread = Math.max(0, Math.log10(area(t)) - 0.5) * 0.9
  return t.mag + (t.type === 'globular' ? spread / 2 : spread)
}

/** The faintest magnitude this setup shows under this sky. */
export function reachMag(optics: OpticsReadout, apertureMm: number, v: SkyVariables): number {
  const eye = limitingMagnitude(v)
  // A telescope gains its aperture advantage over the eye, minus what the bright sky steals (about the same).
  return optics.kind === 'naked-eye' ? eye : telescopeLimitingMag(apertureMm) - (7.4 - eye) * 0.85
}

/** This much fainter than the sky behind it, a glow is lost to the eye, at any magnification. */
const LOST = 5.2

/** How well it shows to the eye, 0 (not at all) to 1; `why` says what stands in the way. */
export function eyeShows(t: Seen, optics: OpticsReadout, apertureMm: number, v: SkyVariables, skySqm: number): { share: number; why: 'faint' | 'skyglow' | null } {
  const room = reachMag(optics, apertureMm, v) - effectiveMag(t)
  if (room < -0.3) return { share: 0, why: 'faint' }
  const share = Math.min(1, 0.5 + (room + 0.3) / 2.6)
  if (optics.kind === 'visual' && DIFFUSE.includes(t.type)) {
    const behind = surfaceMag(t) - skySqm
    if (behind > LOST) return { share: 0, why: 'skyglow' }
    return { share: Math.min(share, Math.max(0.15, (LOST - behind) / 2.2)), why: null }
  }
  return { share, why: null }
}
