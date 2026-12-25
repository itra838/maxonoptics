// What a setup can and can't do, so each visitor only gets the parts that make sense for it.
import type { Hardware } from '@/lib/astronomy/types'

export interface GearKind {
  /** takes photos through the telescope or lens */
  camera: boolean
  /** a smart telescope: aims, focuses, stacks and takes its own darks */
  smart: boolean
  /** no telescope at all */
  eyes: boolean
  /** a small sensor behind a long telescope: made for the Moon and planets */
  planetary: boolean
  /** may stand on an equatorial mount: polar alignment and meridian flips */
  equatorial: boolean
}

export function gearKind(h: Pick<Hardware, 'mode' | 'telescopeId' | 'pixelUm' | 'sensorWidthPx' | 'focalLengthMm'>): GearKind {
  const camera = h.mode === 'imaging'
  const smart = h.telescopeId?.startsWith('smart') ?? false
  const dob = h.telescopeId?.startsWith('dob') ?? false
  const eyes = h.mode === 'naked-eye'
  const fieldDeg = h.focalLengthMm > 0 ? ((h.sensorWidthPx * h.pixelUm) / 1000 / h.focalLengthMm) * 57.3 : 0
  return { camera, smart, eyes, planetary: camera && !smart && fieldDeg > 0 && fieldDeg < 0.4, equatorial: !eyes && !smart && !dob }
}
