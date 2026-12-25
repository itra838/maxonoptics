// Between the planner's subjects and saved targets: what to save, and how to open a saved one again.
import { defaultFrame, MAX_PANELS, mosaicGrid, type FrameOption } from '@/lib/astronomy/framing'
import { planSubject, type PlanSubject } from '@/lib/astronomy/plan-subject'
import type { ScoredTarget } from '@/lib/astronomy/scoring'
import { PHOTO_FRAME } from './photo-frame'
import { newUid, type SavedFrame, type SavedTarget } from './target-list'

export const frameRecord = (f: FrameOption): SavedFrame => ({ id: f.id, label: f.label, w: f.w, h: f.h, circular: f.circular })

/**
 * A saved target with the gear set up now. The frame follows the gear, and a mosaic keeps covering the
 * same patch of sky with as many panels as that takes. `refit` says what changed, so the list can ask
 * for a look at the framing. A frame the present setup doesn't have stays as saved, and says so.
 */
export function refit(t: SavedTarget, optionsWith: (barlow?: number, crop?: number) => readonly FrameOption[]): SavedTarget {
  // A photo's own frame is a fact about the sky, whatever the gear.
  if (!t.frame || t.frame.id === PHOTO_FRAME) return t
  const { barlow, crop } = t.frame
  const now = optionsWith(barlow, crop).find((o) => o.id === t.frame!.id)
  if (!now) return { ...t, refit: 'other-gear' }
  const same = (a: number, b: number) => Math.abs(a - b) <= 0.002 * b
  if (now.circular === t.frame.circular && same(t.frame.w, now.w) && same(t.frame.h, now.h)) return t
  const frame = { ...frameRecord(now), ...(barlow ? { barlow } : {}), ...(crop != null ? { crop } : {}) }
  if (!t.mosaic || now.circular) return { ...t, frame, mosaic: null, refit: t.mosaic ? 'mosaic' : 'frame' }
  const { cols, rows, overlap } = t.mosaic
  const span = (n: number, f: number) => f * (1 + (n - 1) * (1 - overlap))
  const [c, r] = mosaicGrid([span(cols, t.frame.w), span(rows, t.frame.h)], now.w, now.h, overlap)
  const mosaic = c * r > 1 && c * r <= MAX_PANELS ? { cols: c, rows: r, overlap } : null
  return { ...t, frame, mosaic, refit: 'mosaic' }
}

/** The camera angle the planner starts with: the long side of the frame along the object. */
export const startAngle = (s: Pick<PlanSubject, 'shape' | 'extent'>): number =>
  s.shape ? Math.round((((s.shape.pa - 90) % 180) + 180) % 180) : s.extent[1] > s.extent[0] * 1.1 ? 90 : 0

/** A subject as saved without opening the framing view: default frame and angle, no mosaic. */
export function quickTarget(s: PlanSubject, options: FrameOption[]): SavedTarget {
  const big = Math.max(...s.extent)
  const frame = options.length ? defaultFrame(options, s.extent) : null
  const maj = s.shape?.maj ?? big
  const min = s.shape?.min ?? Math.min(...s.extent)
  return {
    uid: newUid(),
    id: s.id,
    name: s.name,
    type: s.type,
    ra: s.ra,
    dec: s.dec,
    mag: s.mag,
    size: maj > 0 ? [maj * 60, min * 60] : null,
    pa: frame?.circular ? 0 : startAngle(s),
    frame: frame && frameRecord(frame),
    mosaic: null,
    shots: [],
    note: '',
  }
}

/** The subject behind a saved target. Falls back to its saved position when the id is unknown here. */
export function subjectOf(t: SavedTarget, targets: readonly ScoredTarget[]): PlanSubject | null {
  const s = planSubject(t.id, targets)
  if (s) return t.id.startsWith('coord:') ? { ...s, name: t.name, ...(t.frame?.id === PHOTO_FRAME ? { subtitle: 'Center of your photo (J2000)' } : {}) } : s
  if (t.ra == null || t.dec == null) return null
  const w = (t.size?.[0] ?? 0) / 60
  return { id: t.id, kind: 'dso', name: t.name, subtitle: 'Saved position', ra: t.ra, dec: t.dec, extent: [w, w], lines: [], body: null, mag: t.mag, type: t.type }
}
