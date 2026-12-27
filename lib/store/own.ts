// Gear a visitor owns that isn't sold here, described by the few numbers the fit engine reads.
import type { StoreItem } from './item'

export type OwnGear = StoreItem & { own: true }

export function ownGear(p: { handle: string; title: string; kind: StoreItem['kind']; o: StoreItem['o']; x: StoreItem['x'] }): OwnGear {
  const stock = { mode: 'in_stock' as const, label: 'You own this', detail: null, canBuy: false }
  // Drops everything left undefined, so it saves and compares cleanly.
  return JSON.parse(JSON.stringify({
    own: true, vendor: '', type: '', pillar: '', tags: [], placeholder: false, image: null, price: 0, priceMax: 0, was: null,
    optionName: null, variants: [], stock, blurb: '', ...p,
  })) as OwnGear
}
