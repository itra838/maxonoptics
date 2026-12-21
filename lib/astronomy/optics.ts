// Optics math for the FOV & readout panel. Arcseconds and degrees throughout.
import type { Hardware } from './types'
import { seeingFwhmArcsec } from './sky-variables'

export interface VisualReadout {
  kind: 'visual'
  magnification: number
  exitPupilMm: number
  trueFovDeg: number
  dawesArcsec: number
  limitingMag: number
  maxUsefulMag: number
}

export interface ImagingReadout {
  kind: 'imaging'
  scaleArcsecPerPx: number
  fovWidthDeg: number
  fovHeightDeg: number
  focalRatio: number
  dawesArcsec: number
  sampling: 'oversampled' | 'well-sampled' | 'undersampled'
  /** Ideal scale range for the current seeing */
  idealScale: [number, number]
  seeingFwhm: number
}

export interface NakedEyeReadout {
  kind: 'naked-eye'
  trueFovDeg: number
  limitingMag: number
}

export type OpticsReadout = VisualReadout | ImagingReadout | NakedEyeReadout

export const dawesLimit = (apertureMm: number) => 116 / Math.max(1, apertureMm)
/** Telescopic limiting magnitude (common rule of thumb, dark site). */
export const telescopeLimitingMag = (apertureMm: number) => 2.7 + 5 * Math.log10(Math.max(1, apertureMm))

export function computeOptics(h: Hardware, seeingLevel: number): OpticsReadout {
  if (h.mode === 'naked-eye' || h.apertureMm <= 0) {
    return { kind: 'naked-eye', trueFovDeg: 100, limitingMag: 6.3 }
  }
  if (h.mode === 'imaging') {
    const scale = (206.265 * h.pixelUm) / Math.max(1, h.focalLengthMm)
    const fwhm = seeingFwhmArcsec(seeingLevel)
    const ideal: [number, number] = [fwhm / 3.5, fwhm / 1.5]
    const sampling = scale < ideal[0] ? 'oversampled' : scale > ideal[1] ? 'undersampled' : 'well-sampled'
    return {
      kind: 'imaging',
      scaleArcsecPerPx: scale,
      fovWidthDeg: (scale * h.sensorWidthPx) / 3600,
      fovHeightDeg: (scale * h.sensorHeightPx) / 3600,
      focalRatio: h.focalLengthMm / Math.max(1, h.apertureMm),
      dawesArcsec: dawesLimit(h.apertureMm),
      sampling,
      idealScale: ideal,
      seeingFwhm: fwhm,
    }
  }
  const mag = h.focalLengthMm / Math.max(1, h.eyepieceFocalMm)
  return {
    kind: 'visual',
    magnification: mag,
    exitPupilMm: h.apertureMm / mag,
    trueFovDeg: h.eyepieceAfovDeg / mag,
    dawesArcsec: dawesLimit(h.apertureMm),
    limitingMag: telescopeLimitingMag(h.apertureMm),
    maxUsefulMag: h.apertureMm * 2,
  }
}

/** Field of view (deg) used for scoring framing fit and the sky-view frame box. */
export function fieldOfView(r: OpticsReadout): { w: number; h: number; circular: boolean } {
  if (r.kind === 'imaging') return { w: r.fovWidthDeg, h: r.fovHeightDeg, circular: false }
  return { w: r.trueFovDeg, h: r.trueFovDeg, circular: true }
}
