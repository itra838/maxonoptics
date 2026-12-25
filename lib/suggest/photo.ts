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
  const o = offers(items, (x) => x.tags.includes('collimation') && x.tags.includes('newtonian-accessory'))[0]
  return o && gap.offPercent >= OFF_PERCENT ? [{
    id: 'photo-collimation', kind: 'add', picks: [pickOf(o)], title: 'Line up the mirrors indoors',
    why: `The dark middle sits ${Math.round(gap.offPercent)}% off center. A laser shows which mirror to turn, by day and without a star.`,
    free: 'Make a cap from a film can or a dust plug with a small hole in the exact middle, and center the mirrors by eye through it.',
  }] : []
}
