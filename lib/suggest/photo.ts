// Check my photo: what would fix the fault a photo has just shown. Every fault has a free fix, which comes first.
import type { StoreItem } from '@/lib/store/item'
import { offers, pickOf, type Suggestion } from './core'

/** Stars wider than this on the sky are more than unsteady air. Typical back yards give 2 to 4 arcseconds. */
export const SOFT_ARCSEC = 6
/** Off-center by this share of the ring is worth correcting */
export const OFF_PERCENT = 10

export type PhotoGap =
  | { kind: 'soft'; arcsec: number; apertureMm: number }
  | { kind: 'drift'; percent: number }
  | { kind: 'mirrors'; offPercent: number }
  /** One side softer than the other */
  | { kind: 'tilt'; percent: number }
  /** All corners softer. The photo can't show which telescope took it, so the reader says. */
  | { kind: 'corners'; percent: number; tube: BareTube }
  /** Stars drawn out in one direction */
  | { kind: 'moved'; longerPercent: number; exposureSec: number; focalMm: number }

/** A telescope used without anything that flattens its picture */
export type BareTube = 'refractor' | 'newtonian' | 'sct'
/** Shorter than this, better polar alignment does more than a guide camera */
export const GUIDE_FROM_SEC = 60
/** Up to this focal length a 120 mm guide scope is long enough */
const SHORT_GUIDE_MM = 800

const FLATTENS: Record<BareTube, { tag: string; title: string; how: string; free: string }> = {
  refractor: { tag: 'refractor-accessory', title: 'Flatten the corners', how: 'A plain refractor brings the corners to focus in a different place than the middle. A field flattener corrects that. Check the opening of your focuser first.', free: 'Focus on a star a third of the way out from the middle, which shares the error, or crop the corners.' },
  newtonian: { tag: 'coma-corrector', title: 'Fix the corner stars', how: 'A fast mirror draws corner stars into small comets, whatever the camera. A coma corrector fixes that. It slides into a 2" focuser. Check that it is made for your focal ratio.', free: 'Crop the corners, and check that the mirrors are lined up. Mirrors that are off look much the same.' },
  sct: { tag: 'sct-accessory', title: 'Flatten the corners', how: 'A standard Schmidt-Cassegrain has a curved picture, so the corners go soft. This corrector flattens it, and its shorter focal length also cuts exposure times.', free: 'Photograph small targets in the middle of the frame, or crop the corners.' },
}

/** "90–130 mm" holds 100 */
function maskFits(title: string, mm: number): boolean {
  const m = /(\d+)\s*[–-]\s*(\d+)\s*mm/.exec(title)
  return !!m && mm >= Number(m[1]) && mm <= Number(m[2])
}

export function suggestPhoto(gap: PhotoGap | null, items: StoreItem[]): Suggestion[] {
  if (!gap) return []
  if (gap.kind === 'soft') {
    const o = offers(items, (x, v) => x.tags.includes('bahtinov') && maskFits(v.title, gap.apertureMm))[0]
    return o ? [{
      id: 'photo-focus', kind: 'add', picks: [pickOf(o)], title: 'Nail the focus',
      why: `Your stars are ${gap.arcsec.toFixed(1)} arcseconds wide, and steady air gives 2 to 4. A focusing mask makes three spikes that show exact focus. This size fits your ${Math.round(gap.apertureMm)} mm opening, and this tool can read the spikes for you.`,
      free: 'Point at a bright star, zoom the live view to 100%, and turn the focuser slowly until the star is smallest.',
    }] : []
  }
  if (gap.kind === 'drift') {
    const o = offers(items, (x) => x.kind === 'focuser' && x.tags.includes('autofocus'))[0]
    return o ? [{
      id: 'photo-drift', kind: 'add', picks: [pickOf(o)], title: 'Keep focus as it gets colder',
      why: `Your stars grew by ${Math.round(gap.percent)}% between the start and the end of the night. This motor refocuses as the temperature drops. It fits most refractor and Newtonian focusers, so check yours first.`,
      free: 'Refocus by hand every hour, and once more after the first hour of cooling.',
    }] : []
  }
  if (gap.kind === 'tilt') {
    const o = offers(items, (x) => x.tags.includes('tilt-adjuster') && x.o.optical_path_length_mm !== undefined)[0]
    const thread = o?.item.o.thread_interface?.[0]?.split('x')[0]
    return o && thread ? [{
      id: 'photo-tilt', kind: 'add', picks: [pickOf(o)], title: 'Square up the camera',
      why: `Stars on one side are ${Math.round(gap.percent)}% wider than on the other. If the soft side stays put when you turn the camera, a tilt adjuster corrects it. This one joins ${thread} threads and takes up ${o.item.o.optical_path_length_mm} mm, so take that much out of your spacers.`,
      free: 'Tighten every thread and the focuser lock, and take weight off the camera cable. Then photograph the same field again.',
    }] : []
  }
  if (gap.kind === 'corners') {
    const f = FLATTENS[gap.tube]
    const o = offers(items, (x) => x.kind === 'corrector' && x.tags.includes(f.tag) && (gap.tube !== 'refractor' || x.x.magnification === 1))[0]
    return o ? [{ id: 'photo-corners', kind: 'add', picks: [pickOf(o)], title: f.title, why: `Your corner stars are ${Math.round(gap.percent)}% wider than those in the middle. ${f.how}`, free: f.free }] : []
  }
  if (gap.kind === 'moved') {
    if (gap.exposureSec < GUIDE_FROM_SEC) return []
    const scopes = offers(items, (x) => x.kind === 'guide-scope' && x.o.focal_length_mm !== undefined && (x.o.thread_interface ?? []).includes('1.25"'))
    const scope = scopes.find((o) => gap.focalMm <= SHORT_GUIDE_MM || o.item.o.focal_length_mm! > 150)
    const camera = offers(items, (x) => x.kind === 'guide-camera' && (x.o.thread_interface ?? []).includes('1.25"'))[0]
    return scope && camera ? [{
      id: 'photo-guide', kind: 'add', picks: [pickOf(camera), pickOf(scope)], title: 'Let a second camera steer the mount',
      why: `Your stars are ${Math.round(gap.longerPercent)}% longer than wide after ${Math.round(gap.exposureSec)} seconds at ${Math.round(gap.focalMm)} mm. A guide camera watches one star and corrects the mount while you expose. This camera slides into this ${scope.item.o.focal_length_mm} mm guide scope. Your mount needs a guide port or a computer connection.`,
      free: `Try ${Math.max(15, Math.round(gap.exposureSec / 2 / 5) * 5)} seconds and more photos first. Redo the polar alignment, balance both axes, and tie up loose cables. If you already guide, start with the cables and the balance.`,
    }] : []
  }
  const o = offers(items, (x) => x.tags.includes('collimation') && x.tags.includes('newtonian-accessory'))[0]
  return o && gap.offPercent >= OFF_PERCENT ? [{
    id: 'photo-collimation', kind: 'add', picks: [pickOf(o)], title: 'Line up the mirrors indoors',
    why: `The dark middle sits ${Math.round(gap.offPercent)}% off center. A laser shows which mirror to turn, by day and without a star.`,
    free: 'Make a cap from a film can or a dust plug with a small hole in the exact middle, and center the mirrors by eye through it.',
  }] : []
}
