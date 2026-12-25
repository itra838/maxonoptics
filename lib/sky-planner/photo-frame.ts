// A photo's frame, as "Check my photo" sends it in the address:
// ?frame=1&ra=<deg J2000>&dec=<deg>&pa=<deg north through east>&w=<deg>&h=<deg>&name=<target>
import type { FrameOption } from '@/lib/astronomy/framing'
import { coordId } from '@/lib/astronomy/coords'
import { cleanTarget, type SavedFrame, type SavedTarget } from './target-list'

export const PHOTO_FRAME = 'photo'

/** The frame in an address, checked, as a target ready to open; null when there is none or it makes no sense. */
export function photoFrame(search: string): SavedTarget | null {
  const q = new URLSearchParams(search)
  if (q.get('frame') !== '1') return null
  const num = (k: string, min: number, max: number) => {
    const s = q.get(k)
    const n = s?.trim() ? Number(s) : NaN
    return n >= min && n <= max ? n : null
  }
  const ra = num('ra', 0, 360)
  const dec = num('dec', -90, 90)
  const w = num('w', 0.001, 120)
  const h = num('h', 0.001, 120)
  if (ra == null || dec == null || w == null || h == null) return null
  const hours = (ra % 360) / 15
  return cleanTarget({ id: coordId({ ra: hours, dec }), name: q.get('name')?.trim() || 'Your photo', type: null, ra: hours, dec, mag: null, size: null, pa: ((num('pa', -360, 360) ?? 0) + 360) % 360, frame: { id: PHOTO_FRAME, label: 'Your photo', w, h, circular: false }, mosaic: null, shots: [], note: '' })
}

/** The photo's own frame among the choices, next to the visitor's gear. */
export const photoOption = (f: SavedFrame): FrameOption => ({ id: PHOTO_FRAME, label: f.label, w: f.w, h: f.h, circular: false, kind: 'photo', focalMm: null, assumed: false })
