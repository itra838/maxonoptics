// What a product already brings with it, read from its own "In the box" list, so nothing here suggests buying a
// part twice. An empty list means the contents aren't confirmed: then nothing counts as included.
import { n, type StoreItem } from './item'

const box = (i: StoreItem) => i.x.box ?? []
const has = (i: StoreItem, re: RegExp, not?: RegExp) => box(i).some((b) => re.test(b) && !not?.test(b))
const millimeters = (texts: string[]) => texts.flatMap((t) => [...t.matchAll(/([\d.]+) mm/g)].map((m) => Number(m[1])))

/** Extension rings that come with a camera or telescope, in mm. */
export const boxRings = (i: StoreItem) => millimeters(box(i).filter((b) => /extension (ring|tube)|spacer/i.test(b)))
/** Focal lengths of the eyepieces it comes with, longest first. */
export const boxEyepieces = (i: StoreItem) => millimeters(box(i).filter((b) => /eyepieces?$/i.test(b))).sort((a, b) => b - a)
/** A camera's own thread adapter: "M42 to M48 adapter" gives ["M42", "M48"]. */
export const boxAdapter = (i: StoreItem): [string, string] | null => {
  const m = box(i).map((b) => /^(M\d+) to (M\d+) adapter$/.exec(b)).find(Boolean)
  return m ? [m[1], m[2]] : null
}
/** A telescope sold ready to use on its own tripod or base. */
export const hasOwnMount = (i: StoreItem) => i.x.design === 'dobsonian' || (i.kind === 'scope' && has(i, /tripod/i))

/** True when `part` is already in the box of `item`. */
export function inTheBox(item: StoreItem, part: StoreItem): boolean {
  switch (part.kind) {
    case 'finder': return has(item, /finder/i, /shoe|bracket/i)
    case 'diagonal': return has(item, /diagonal/i)
    case 'tripod': return has(item, /tripod/i)
    case 'mount': return hasOwnMount(item)
    case 'spacer': return part.o.optical_path_length_mm !== undefined && boxRings(item).includes(part.o.optical_path_length_mm)
    case 'power': return item.x.ownPower === 'battery' || (part.tags.includes('power-supply') && item.x.ownPower === 'supply')
    default:
      if (part.tags.includes('collimation')) return has(item, /collimat/i)
      if (part.tags.includes('case')) return has(item, /\b(case|bag|backpack|pouch)\b/i)
      return false
  }
}

/** Boxed rings that fill a gap best without going over, or null when none helps. */
export function ringsFor(item: StoreItem, gap: number): number[] | null {
  const rings = boxRings(item)
  const sets = [...rings.map((r) => [r]), ...rings.flatMap((a, k) => rings.slice(k + 1).map((b) => [a, b]))]
  const sum = (s: number[]) => s.reduce((t, v) => t + v, 0)
  return sets.filter((s) => sum(s) <= gap + 0.05).sort((a, b) => sum(b) - sum(a) || a.length - b.length)[0] ?? null
}

/** Which eyepiece length adds the most to the ones in the box, and the reason in the buyer's own numbers. */
export function nextEyepiece(item: StoreItem, lengths: number[]): { mm: number; why: string } | null {
  const own = boxEyepieces(item)
  const pick = (goal: number, ok: (v: number) => boolean) => lengths.filter(ok).sort((a, b) => Math.abs(Math.log(a / goal)) - Math.abs(Math.log(b / goal)))[0]
  if (own.length >= 2) {
    const [far, near] = [own[0], own[own.length - 1]]
    const mm = pick(Math.sqrt(far * near), (v) => v < far * 0.85 && v > near * 1.15)
    return mm === undefined ? null : { mm, why: `A view between the ${n(far)} mm and ${n(near)} mm eyepieces in the box.` }
  }
  if (own.length === 1) {
    const mm = pick(own[0] / 2, (v) => v < own[0] * 0.8)
    return mm === undefined ? null : { mm, why: `About ${n(own[0] / mm)} times the power of the ${n(own[0])} mm eyepiece in the box.` }
  }
  return null
}
