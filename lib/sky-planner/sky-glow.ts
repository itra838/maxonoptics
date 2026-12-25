// How dark the sky is at a place, from a world map of artificial sky glow (5 arcminute cells).
// Map: Hotham 2026, https://doi.org/10.5281/zenodo.23757708, CC BY 4.0. The files are cut by
// scripts/astronomy/build-sky-glow.py. We compared it with 4,066 clear-night sky meter readings
// (Globe at Night 2022–2025): scaled by 1.35 its middle error is nil, the typical miss is 0.44 mag, and
// it lands within one Bortle class for 3 readings in 4. So it is an estimate, and shown as one.

/** Natural night sky in the map's model, µcd/m², and its brightness, mag per square arcsecond. */
const NATURAL = 174
const NATURAL_SQM = 22
const FIT = 1.35
const LOG_LO = Math.log10(0.5)
const LOG_HI = Math.log10(20000)

/** Glow in µcd/m² from a stored byte (0 = none). */
export const glowOf = (byte: number) => (byte ? 10 ** (LOG_LO + ((byte - 1) / 254) * (LOG_HI - LOG_LO)) : 0)
export const sqmOf = (glow: number) => NATURAL_SQM - 2.5 * Math.log10((glow * FIT + NATURAL) / NATURAL)

/** Darkest reading of each Bortle class from 1 to 8 (common conversion; class 9 is anything brighter). */
const BORTLE_FROM = [21.76, 21.6, 21.3, 20.8, 20.1, 19.1, 18.5, 18.0]
export const sqmToBortle = (sqm: number) => 1 + BORTLE_FROM.filter((b) => sqm < b).length
/** Typical zenith brightness of a Bortle class, mag per square arcsecond. */
export const bortleToSqm = (b: number) => [21.88, 21.68, 21.45, 21.05, 20.45, 19.6, 18.8, 18.25, 17.6][Math.min(9, Math.max(1, Math.round(b))) - 1]

const SIDE = 182
const tiles = new Map<string, Promise<Uint8Array | null>>()
/** the same tiles once they have arrived, for drawing */
const ready = new Map<string, Uint8Array>()

function tile(row: number, col: number): Promise<Uint8Array | null> {
  const key = `${row}-${col}`
  let t = tiles.get(key)
  if (!t) {
    t = (async () => {
      try {
        const r = await fetch(`/data/glow/${key}.bin`)
        if (!r.ok || !r.body) return null
        const out = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer())
        return out.length === SIDE * SIDE ? out : null
      } catch {
        return null
      }
    })()
    tiles.set(key, t)
    void t.then((v) => (v ? ready.set(key, v) : tiles.delete(key)))
  }
  return t
}

const cellOf = (lat: number, lon: number) => {
  const y = (75 - lat) * 12 - 0.5
  const x = ((((lon + 180) % 360) + 360) % 360) * 12 - 0.5
  const row = Math.min(8, Math.max(0, Math.floor(y / 180)))
  const col = Math.min(23, Math.max(0, Math.floor(x / 180)))
  return { x, y, row, col }
}
/** Brightness overhead from one tile, mag per square arcsecond. */
function read(t: Uint8Array, { x, y, row, col }: ReturnType<typeof cellOf>): number {
  // One cell of margin on every side.
  const ty = Math.min(SIDE - 1.001, Math.max(0, y - row * 180 + 1))
  const tx = Math.min(SIDE - 1.001, Math.max(0, x - col * 180 + 1))
  const y0 = Math.floor(ty)
  const x0 = Math.floor(tx)
  const at = (yy: number, xx: number) => glowOf(t[yy * SIDE + xx])
  const fy = ty - y0
  const fx = tx - x0
  const glow = (at(y0, x0) * (1 - fx) + at(y0, x0 + 1) * fx) * (1 - fy) + (at(y0 + 1, x0) * (1 - fx) + at(y0 + 1, x0 + 1) * fx) * fy
  return sqmOf(glow)
}
const onMap = (lat: number) => lat < 75 && lat > -60

/** Estimated darkness of the sky overhead, or null off the map (north of 75°, south of 60°) or offline. */
export async function skyDarknessAt(lat: number, lon: number): Promise<{ sqm: number; bortle: number } | null> {
  if (!onMap(lat)) return null
  const c = cellOf(lat, lon)
  const t = await tile(c.row, c.col)
  if (!t) return null
  const sqm = Math.round(read(t, c) * 100) / 100
  return { sqm, bortle: sqmToBortle(sqm) }
}

/** Fetch the part of the map between these corners, for drawing. */
export async function loadGlow(south: number, north: number, west: number, east: number): Promise<void> {
  const jobs: Promise<unknown>[] = []
  const a = cellOf(Math.min(74.9, north), 0).row
  const b = cellOf(Math.max(-59.9, south), 0).row
  for (let row = a; row <= b; row++) for (let c = Math.floor((west + 180) / 15); c <= Math.floor((east + 180) / 15); c++) jobs.push(tile(row, ((c % 24) + 24) % 24))
  await Promise.all(jobs)
}
/** Brightness overhead from what has been fetched already, or null. */
export function glowNow(lat: number, lon: number): number | null {
  if (!onMap(lat)) return null
  const c = cellOf(lat, lon)
  const t = ready.get(`${c.row}-${c.col}`)
  return t ? read(t, c) : null
}
