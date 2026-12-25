// Planning a planet video: how the air smears its colours, how long a clip may run, and how big the
// files get. Numbers are computed; the rules of thumb are named.
import { dispersion } from '@/lib/articles/formulas'
import type { SolarBodyName } from './types'

/** Blue to red as a color camera (or the eye) sees it, nm. */
export const BAND: readonly [number, number] = [450, 650]

export interface ColorBlur {
  /** spread between blue and red, arcsec */
  arcsec: number
  /** finest detail the telescope resolves (Dawes), arcsec */
  finest: number
  level: 'none' | 'slight' | 'strong'
}
/** Null below 5°, where the formula for a flat atmosphere stops being useful. */
export function colorBlur(altDeg: number, apertureMm: number): ColorBlur | null {
  if (altDeg < 5 || apertureMm <= 0) return null
  const arcsec = dispersion(altDeg, BAND[0], BAND[1])
  const finest = 116 / apertureMm
  return { arcsec, finest, level: arcsec < finest * 0.75 ? 'none' : arcsec < finest * 1.75 ? 'slight' : 'strong' }
}
/** The height above which the smear stays under the finest detail, degrees. */
export function clearAbove(apertureMm: number): number {
  for (let a = 10; a < 90; a++) if (dispersion(a, BAND[0], BAND[1]) < (116 / apertureMm) * 0.75) return a
  return 90
}

export const FPS = [30, 60, 100, 200] as const
/** Seconds to record where the planet's spin sets no useful limit: long enough for a good stack, short enough to refocus. */
const DEFAULT_CLIP = 180
const MOON_CLIP = 60

export interface VideoPlan {
  clipSec: number
  /** what set the length */
  limit: 'spin' | 'habit'
  frames: number
  /** bytes */
  clipBytes: number
  bytesPerSec: number
  clips: number
  totalBytes: number
  totalSec: number
  /** longest exposure that still allows this frame rate, ms */
  maxExposureMs: number
}

/** Clips to record: the air changes from minute to minute, so several short ones beat one long one. */
export const CLIPS = 5

export function videoPlan(o: { body: SolarBodyName; spinLimitSec: number | null; width: number; height: number; fps: number; bytesPerPixel: 1 | 2; clips?: number }): VideoPlan {
  const habit = o.body === 'Moon' ? MOON_CLIP : DEFAULT_CLIP
  const spin = o.spinLimitSec != null && o.spinLimitSec < habit
  // To the lower 5 seconds, but never less than 10.
  const clipSec = spin ? Math.max(10, Math.floor(o.spinLimitSec! / 5) * 5) : habit
  const frames = Math.round(clipSec * o.fps)
  const bytesPerSec = o.width * o.height * o.bytesPerPixel * o.fps
  const clipBytes = bytesPerSec * clipSec
  const clips = o.clips ?? CLIPS
  return { clipSec, limit: spin ? 'spin' : 'habit', frames, clipBytes, bytesPerSec, clips, totalBytes: clipBytes * clips, totalSec: clipSec * clips, maxExposureMs: 1000 / o.fps }
}

export function fmtBytes(b: number): string {
  if (b >= 1e12) return `${(b / 1e12).toFixed(1)} TB`
  if (b >= 1e9) return `${(b / 1e9).toFixed(b >= 1e10 ? 0 : 1)} GB`
  return `${Math.round(b / 1e6)} MB`
}
/** What a USB 3 camera and a fast drive keep up with in practice, bytes per second. */
export const USB3_BYTES = 350e6
