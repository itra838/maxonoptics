// The saved record: its shape, its checks, and its copies. Everything read back is checked, because a
// copy can come from anywhere.
import { isValidTimeZone } from '@/lib/astronomy/time'
import { CLOUD_SEEN, LOST, SOURCES, scoreNight, type LostTo, type Place, type Rating, type Session } from './engine'

export const MAX_SESSIONS = 1000
export const NOTE_MAX = 300
/** Seeing and transparency are not archived anywhere, so tonight's are kept for scoring tomorrow. */
export interface Kept { night: string; lat: number; lon: number; seeing: Rating | null; transparency: Rating | null }
export interface RecordData { version: 1; place: Place | null; sessions: Session[]; kept: Kept[] }
export const EMPTY: RecordData = { version: 1, place: null, sessions: [], kept: [] }

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {})
const num = (v: unknown, lo: number, hi: number): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : undefined)
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
const rating = (v: unknown) => (Number.isInteger(v) ? (num(v, 1, 5) as Rating | undefined) : undefined)
const night = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v) ? v : undefined)

export function readPlace(v: unknown): Place | null {
  const p = obj(v)
  const lat = num(p.lat, -90, 90), lon = num(p.lon, -180, 180)
  if (lat === undefined || lon === undefined || typeof p.timezone !== 'string' || !isValidTimeZone(p.timezone)) return null
  // Two decimals, about 1 km: enough for a forecast, and it keeps the exact address out of saved copies.
  return { label: text(p.label, 80) || `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`, lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100, timezone: p.timezone }
}

function readSession(v: unknown): Session | null {
  const s = obj(v), f = obj(s.forecast), o = obj(s.seen)
  const date = night(s.night), place = readPlace(s.place), start = num(s.start, 0, 24), end = num(s.end, 0, 24)
  const cloud = num(f.cloud, 0, 100), seen = CLOUD_SEEN.find((c) => c.value === o.cloud)?.value
  if (!date || !place || start === undefined || end === undefined || end <= start || cloud === undefined || seen === undefined) return null
  const leads = Array.isArray(f.leads) && f.leads.length === 3 ? f.leads.map((x) => num(x, 0, 100) ?? null) : undefined
  return {
    night: date, place, start, end, source: SOURCES.find((x) => x.id === s.source)?.id ?? 'app',
    forecast: { cloud, leads, seeing: rating(f.seeing), transparency: rating(f.transparency), windKph: num(f.windKph, 0, 400), dewGap: num(f.dewGap, 0, 80) },
    seen: { cloud: seen, seeing: rating(o.seeing), transparency: rating(o.transparency) },
    usedHours: s.usedHours === null ? null : (num(s.usedHours, 0, end - start) ?? null),
    lost: Array.isArray(s.lost) ? LOST.map((l) => l.id).filter((id): id is LostTo => (s.lost as unknown[]).includes(id)) : [],
    note: text(s.note, NOTE_MAX),
  }
}

export const keyOf = (s: { night: string; place: Pick<Place, 'lat' | 'lon'> }) => `${s.night}@${s.place.lat},${s.place.lon}`
const newestFirst = (a: Session, b: Session) => (a.night < b.night ? 1 : a.night > b.night ? -1 : 0)
/** One entry per night and place. A later one replaces the earlier. */
export function merge(old: Session[], add: Session[]): Session[] {
  const all = new Map(old.map((s) => [keyOf(s), s]))
  for (const s of add) all.set(keyOf(s), s)
  return [...all.values()].sort(newestFirst).slice(0, MAX_SESSIONS)
}

/** Null when the text is not a record at all. Entries that make no sense are left out. */
export function parseRecord(raw: string | null): RecordData | null {
  if (!raw) return null
  try {
    const r = obj(JSON.parse(raw))
    if (r.version !== 1 || !Array.isArray(r.sessions)) return null
    const kept = (Array.isArray(r.kept) ? r.kept : []).flatMap((v): Kept[] => {
      const k = obj(v), n = night(k.night), lat = num(k.lat, -90, 90), lon = num(k.lon, -180, 180)
      return n && lat !== undefined && lon !== undefined ? [{ night: n, lat, lon, seeing: rating(k.seeing) ?? null, transparency: rating(k.transparency) ?? null }] : []
    })
    return { version: 1, place: readPlace(r.place), sessions: merge([], r.sessions.map(readSession).filter((s) => s !== null)), kept: kept.slice(-60) }
  } catch {
    return null
  }
}

/** Quoted for CSV. A leading =, +, - or @ in text would run as a formula in a spreadsheet, so it is defused. */
const cell = (v: string | number | null | undefined) => {
  if (v === null || v === undefined) return ''
  if (typeof v === 'number') return String(v)
  const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
export function toCsv(sessions: Session[]): string {
  const head = ['Night', 'Place', 'Latitude', 'Longitude', 'Forecast from', 'Forecast cloud %', 'Seen cloud', 'Forecast score', 'Forecast seeing (1-5)', 'Seen seeing (1-5)', 'Forecast transparency (1-5)', 'Seen transparency (1-5)', 'Hours planned', 'Hours used', 'Time lost to', 'Note']
  const rows = sessions.map((s) => [
    s.night, s.place.label, s.place.lat, s.place.lon, SOURCES.find((x) => x.id === s.source)!.name, s.forecast.cloud, CLOUD_SEEN[s.seen.cloud].label, scoreNight(s).score,
    s.forecast.seeing, s.seen.seeing, s.forecast.transparency, s.seen.transparency, s.end - s.start, s.usedHours,
    s.lost.map((id) => LOST.find((l) => l.id === id)!.label).join('; '), s.note,
  ])
  return [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')
}

export const EXAMPLE_PLACE: Place = { label: 'Example site', lat: 39.74, lon: -104.99, timezone: 'America/Denver' }
const ex = (n: string, cloud: number, seen: Session['seen']['cloud'], used: number | null, lost: LostTo[] = []): Session => ({
  night: n, place: EXAMPLE_PLACE, start: 7, end: 12, source: 'app', forecast: { cloud }, seen: { cloud: seen }, usedHours: used, lost, note: '',
})
/** Invented nights that show how a record reads. The page labels them as an example and never mixes them with real ones. */
export const EXAMPLE: Session[] = [
  ex('2026-11-21', 62, 1, 4), ex('2026-11-17', 18, 0, 5), ex('2026-11-14', 75, 2, null), ex('2026-11-12', 48, 1, 3, ['dew']),
  ex('2026-11-08', 35, 1, 4.5), ex('2026-11-05', 88, 3, null), ex('2026-11-02', 55, 1, 3, ['dew']), ex('2026-10-30', 70, 1, null),
]
