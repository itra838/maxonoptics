// Typed sky coordinates, for framing anything that isn't in a catalogue (a comet from an ephemeris,
// a supernova, a faint galaxy). Accepts the usual forms:
//   05h35m17s -05°23′28″  ·  5h 35m 17.3s +22 00 52  ·  5:35:17 -5:23:28  ·  83.822 -5.391 (degrees)
// Right ascension in hours when written with h or colons (or as three numbers), otherwise in degrees.

export interface ParsedCoords {
  /** hours */
  ra: number
  /** degrees */
  dec: number
}

function sexa(parts: number[]): number {
  const [a, b = 0, c = 0] = parts
  return Math.abs(a) + b / 60 + c / 3600
}

export function parseCoords(input: string): ParsedCoords | null {
  const s = input
    .trim()
    .toLowerCase()
    .replace(/[−–]/g, '-')
    .replace(/^ra\s*/, '')
    .replace(/\bdec\b/g, ' ')
  if (!/\d/.test(s) || /[a-gi-ln-rt-z]/.test(s.replace(/\b(h|m|s|d)\b|(\d)(h|m|s|d)/g, '$2'))) return null
  // Split RA from Dec at the sign of Dec, or between two groups.
  const m = s.match(/^(.+?)\s*([+-]\s*\d.*)$/) ?? s.match(/^(\S+(?:\s+\d+(?:\.\d+)?[ms′'″"]?){0,2})\s+(\d.*)$/)
  if (!m) return null
  const raStr = m[1].trim()
  const decStr = m[2].replace(/\s+/g, ' ').trim()
  const nums = (t: string) => t.split(/[hmsd°′'″":\s]+/).filter(Boolean).map(Number)
  const raN = nums(raStr)
  const decN = nums(decStr.replace(/^[+-]\s*/, ''))
  if (!raN.length || !decN.length || raN.length > 3 || decN.length > 3 || [...raN, ...decN].some((n) => !Number.isFinite(n))) return null
  const hoursForm = /[h:]/.test(raStr) || raN.length > 1
  let ra = hoursForm ? sexa(raN) : raN[0] / 15
  const decAbs = sexa(decN)
  const dec = decStr.startsWith('-') ? -decAbs : decAbs
  if (!hoursForm && raN[0] > 360) return null
  if (ra >= 24 || ra < 0 || Math.abs(dec) > 90) return null
  ra = ((ra % 24) + 24) % 24
  return { ra, dec }
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0')
export function formatCoords(c: ParsedCoords): string {
  const rs = Math.round(c.ra * 3600)
  const ds = Math.round(Math.abs(c.dec) * 3600)
  return `RA ${pad(Math.floor(rs / 3600) % 24)}h ${pad(Math.floor((rs % 3600) / 60))}m ${pad(rs % 60)}s · Dec ${c.dec < 0 ? '−' : '+'}${pad(Math.floor(ds / 3600))}° ${pad(Math.floor((ds % 3600) / 60))}′ ${pad(ds % 60)}″`
}

export const coordId = (c: ParsedCoords) => `coord:${c.ra.toFixed(5)},${c.dec.toFixed(5)}`
export function coordFromId(id: string): ParsedCoords | null {
  const m = id.match(/^coord:(-?[\d.]+),(-?[\d.]+)$/)
  return m ? { ra: Number(m[1]), dec: Number(m[2]) } : null
}
