// What would help for the Sun and for focusing, in "At the telescope" and "Sun, comets, satellites".
import type { Hardware } from '@/lib/astronomy/types'
import type { StoreItem } from '@/lib/store/item'
import { offers, pickOf, type Suggestion } from './core'
import { fitsTube, tubeOf } from './sky'

/** A filter for the front of this telescope. A telescope without one can't be used on the Sun at all. */
export function suggestSun(h: Hardware, items: StoreItem[]): Suggestion[] {
  const tube = tubeOf(h)
  if (h.mode === 'naked-eye' || h.apertureMm <= 0) return []
  if (tube === 'smart') return [{ id: 'sun-smart', kind: 'tip', picks: [], title: 'Use the filter made for it', why: 'Smart telescopes have their own solar filter, and the app has a mode for the Sun. Never point it there without that filter.' }]
  // A camera lens has no tube size to match a cell to, so nothing is offered for it.
  if (tube === 'lens') return []
  const cell = offers(items, (x, v) => x.tags.includes('solar-filter') && fitsTube(v.title, h.apertureMm))[0]
  if (!cell) return []
  return [{
    id: 'sun-filter', kind: 'add', picks: [pickOf(cell)], title: 'Make your telescope safe for the Sun',
    why: `Without a certified filter over the front you can’t use it on the Sun at all. This one is listed for tubes of ${cell.variant.title.replace(/ in\b.*/, ' inches')}. Measure the outside of yours (it is a little wider than its ${Math.round(h.apertureMm)} mm aperture) before you order.`,
    free: 'Astronomy clubs often show the Sun through filtered telescopes at no cost.',
  }]
}

/** "60–85 mm" against an aperture */
function fitsMm(title: string, apertureMm: number): boolean {
  const m = /(\d+)\s*[–-]\s*(\d+)\s*mm/.exec(title)
  return !!m && apertureMm >= Number(m[1]) && apertureMm <= Number(m[2])
}

/** A mask that shows exact focus, for photographers who focus by hand. */
export function suggestFocus(h: Hardware, items: StoreItem[]): Suggestion[] {
  const tube = tubeOf(h)
  if (h.mode !== 'imaging' || tube === 'smart' || tube === 'lens' || h.apertureMm <= 0) return []
  const mask = offers(items, (x, v) => x.tags.includes('bahtinov') && fitsMm(v.title, h.apertureMm))[0]
  if (!mask) return []
  return [{
    id: 'focus-mask', kind: 'add', picks: [pickOf(mask)], title: 'See exact focus, not nearly',
    why: `A Bahtinov mask over the front of your ${Math.round(h.apertureMm)} mm telescope splits a bright star into three spikes. When the middle one is centered, you are in focus.`,
    free: 'Take 2-second exposures and turn the focuser until the star is smallest. A mask cut from cardboard with a printed template works too.',
  }]
}
