// Stars from magnitude 6.5 to 11 for the framing view's star chart, loaded a patch of sky at a time
// from /stars so that star clusters and small fields aren't empty. Data: the "Big Sky" list (Steve
// Berardi, MIT) compiled from ESA's Hipparcos and Tycho-2 catalogues; built, and the file format
// described, in scripts/astronomy/build-faint-stars.py.
import { projector, vecOf, type SkyCamera, type Vec } from './sky-camera'

export const FAINT_LIMIT = 11
/** Zoomed out further than this, the naked-eye stars fill the chart by themselves. */
export const FAINT_SPAN = 25

export interface FaintStar {
  v: Vec
  mag: number
  bv: number
}

const D = Math.PI / 180
export const patchesIn = (band: number) => Math.max(1, Math.round(36 * Math.cos((band * 10 - 85) * D)))
export const patchOf = (raDeg: number, decDeg: number) => {
  const b = Math.min(17, Math.max(0, Math.floor((decDeg + 90) / 10)))
  const n = patchesIn(b)
  return `${b}-${Math.min(n - 1, Math.floor(((((raDeg % 360) + 360) % 360) / 360) * n))}`
}

export function parsePatch(id: string, buf: ArrayBuffer): FaintStar[] {
  const [b, c] = id.split('-').map(Number)
  const n = patchesIn(b)
  const d = new DataView(buf)
  return Array.from({ length: Math.floor(buf.byteLength / 6) }, (_, i) => ({
    v: vecOf(((c + (d.getUint16(i * 6, true) + 0.5) / 65536) / n) * 360, (b + (d.getUint16(i * 6 + 2, true) + 0.5) / 65536) * 10 - 90),
    mag: d.getUint8(i * 6 + 4) / 40 + 6,
    bv: d.getUint8(i * 6 + 5) / 80 - 0.5,
  }))
}

/** Patches a view touches, found by sampling it. */
export function patchesFor(cam: SkyCamera, w: number, h: number): string[] {
  if (cam.span > FAINT_SPAN) return []
  const p = projector(cam, w, h, false)
  const out = new Set<string>()
  const n = 8
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= n; j++) {
      const s = p.sky((w * i) / n, (h * j) / n)
      if (s) out.add(patchOf(s[0], s[1]))
    }
  return [...out]
}

const loaded = new Map<string, FaintStar[]>()
const asked = new Set<string>()

/** Stars of the patches already here; the missing ones are fetched, and `then` runs as each arrives. */
export function faintStars(ids: readonly string[], then: () => void): FaintStar[][] {
  for (const id of ids) {
    if (asked.has(id)) continue
    asked.add(id)
    fetch(`/stars/${id}.bin`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((b) => {
        loaded.set(id, parsePatch(id, b))
        then()
      })
      // Offline: try again the next time the view comes past, but not on every frame.
      .catch(() => setTimeout(() => asked.delete(id), 10000))
  }
  return ids.flatMap((id) => (loaded.has(id) ? [loaded.get(id)!] : []))
}
