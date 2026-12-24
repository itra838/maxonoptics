// The only commerce touchpoint in this tool, through '@/lib/commerce' (ESLint enforces it).
import { getCommerce, type Product } from '@/lib/commerce'
import type { ChemistryId } from './chemistry'

export interface StorePack {
  handle: string
  title: string
  wh: number
  chemistry: ChemistryId
  /** False when the listing does not name the chemistry; it is then counted as LiFePO4, the weaker one in the cold */
  chemistryListed: boolean
}

export function toStorePack(p: Pick<Product, 'handle' | 'title' | 'descriptionHtml' | 'optics'>): StorePack | null {
  const wh = p.optics.battery_capacity_wh
  // Telescopes and mounts can list a built-in battery too; only something that supplies 12 V counts.
  if (!wh || !/12 ?V/i.test(p.descriptionHtml)) return null
  const lfp = /LiFePO4|iron.phosphate/i.test(p.descriptionHtml)
  const nmc = /\bNMC\b|lithium.ion/i.test(p.descriptionHtml)
  return { handle: p.handle, title: p.title, wh, chemistry: nmc && !lfp ? 'liion' : 'lfp', chemistryListed: lfp || nmc }
}

/** A pack's listing in the form the tool reads a label */
export const labelOf = (p: StorePack) => ({ chemistry: p.chemistry, capacity: p.wh, unit: 'Wh' as const, volts: null, printedWh: null })

export async function loadStorePacks(): Promise<StorePack[]> {
  const all = await getCommerce().getProducts({ first: 5000 })
  return all.map(toStorePack).filter((x) => x !== null).sort((a, b) => a.wh - b.wh)
}
