// Builds the stored Hardware record from preset picks or custom numbers.
import { CAMERAS, EYEPIECES, TELESCOPES } from '@/lib/astronomy/catalog'
import type { Hardware, ObservingMode } from '@/lib/astronomy/types'

export const CUSTOM = 'custom'

export interface HardwareDraft {
  kind: 'visual' | 'imaging' | 'none'
  telescopeId: string // preset id or CUSTOM
  apertureMm: number
  focalLengthMm: number
  eyepieceId: string
  cameraId: string // preset id or CUSTOM
  pixelUm: number
  sensorWidthPx: number
  sensorHeightPx: number
}

export const DEFAULT_DRAFT: HardwareDraft = {
  kind: 'visual',
  telescopeId: 'dob-203',
  apertureMm: 203,
  focalLengthMm: 1200,
  eyepieceId: 'ep-25-plossl',
  cameraId: 'osc-533',
  pixelUm: 3.76,
  sensorWidthPx: 3008,
  sensorHeightPx: 3008,
}

export function draftFromHardware(h: Hardware): HardwareDraft {
  return {
    kind: h.mode === 'naked-eye' ? 'none' : h.mode,
    telescopeId: h.telescopeId ?? CUSTOM,
    apertureMm: h.apertureMm || DEFAULT_DRAFT.apertureMm,
    focalLengthMm: h.focalLengthMm || DEFAULT_DRAFT.focalLengthMm,
    eyepieceId: h.eyepieceId ?? DEFAULT_DRAFT.eyepieceId,
    cameraId: h.cameraId ?? CUSTOM,
    pixelUm: h.pixelUm || DEFAULT_DRAFT.pixelUm,
    sensorWidthPx: h.sensorWidthPx || DEFAULT_DRAFT.sensorWidthPx,
    sensorHeightPx: h.sensorHeightPx || DEFAULT_DRAFT.sensorHeightPx,
  }
}

const pos = (n: number, d: number) => (Number.isFinite(n) && n > 0 ? n : d)

export function hardwareFromDraft(d: HardwareDraft): Hardware {
  if (d.kind === 'none') {
    return {
      mode: 'naked-eye',
      consideringFirstScope: true,
      telescopeId: null,
      apertureMm: 0,
      focalLengthMm: 0,
      eyepieceId: null,
      eyepieceFocalMm: 0,
      eyepieceAfovDeg: 0,
      cameraId: null,
      pixelUm: 0,
      sensorWidthPx: 0,
      sensorHeightPx: 0,
      label: 'Naked eye · considering a first scope',
    }
  }
  const scope = TELESCOPES.find((t) => t.id === d.telescopeId)
  const aperture = scope ? scope.apertureMm : pos(d.apertureMm, 100)
  const focal = scope ? scope.focalLengthMm : pos(d.focalLengthMm, 600)
  const scopeLabel = scope ? scope.name : `${Math.round(aperture)} mm f/${(focal / aperture).toFixed(1)}`
  const mode: ObservingMode = d.kind
  if (mode === 'visual') {
    const ep = EYEPIECES.find((e) => e.id === d.eyepieceId) ?? EYEPIECES[1]
    return {
      mode,
      consideringFirstScope: false,
      telescopeId: scope?.id ?? null,
      apertureMm: aperture,
      focalLengthMm: focal,
      eyepieceId: ep.id,
      eyepieceFocalMm: ep.focalLengthMm,
      eyepieceAfovDeg: ep.afovDeg,
      cameraId: null,
      pixelUm: 0,
      sensorWidthPx: 0,
      sensorHeightPx: 0,
      label: `${scopeLabel} · ${ep.name}`,
    }
  }
  const camId = scope?.integratedCameraId ?? d.cameraId
  const cam = CAMERAS.find((c) => c.id === camId)
  return {
    mode,
    consideringFirstScope: false,
    telescopeId: scope?.id ?? null,
    apertureMm: aperture,
    focalLengthMm: focal,
    eyepieceId: null,
    eyepieceFocalMm: 0,
    eyepieceAfovDeg: 0,
    cameraId: cam?.id ?? null,
    pixelUm: cam ? cam.pixelUm : pos(d.pixelUm, 3.76),
    sensorWidthPx: cam ? cam.widthPx : Math.round(pos(d.sensorWidthPx, 3000)),
    sensorHeightPx: cam ? cam.heightPx : Math.round(pos(d.sensorHeightPx, 2000)),
    label: cam?.builtIn ? scopeLabel : `${scopeLabel} · ${cam ? cam.name : `${pos(d.pixelUm, 3.76)} µm camera`}`,
  }
}
