// Time-zone helpers built on Intl only (no dependency). All instants are JS Dates (UTC internally).

const fmtCache = new Map<string, Intl.DateTimeFormat>()

function partsFormatter(tz: string): Intl.DateTimeFormat {
  let f = fmtCache.get(tz)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
    fmtCache.set(tz, f)
  }
  return f
}

export interface WallTime {
  year: number
  month: number // 1–12
  day: number
  hour: number
  minute: number
}

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz })
    return true
  } catch {
    return false
  }
}

/** The wall-clock time an instant shows in `tz`. */
export function wallTimeIn(date: Date, tz: string): WallTime {
  const parts = partsFormatter(tz).formatToParts(date)
  const get = (t: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === t)?.value ?? 0)
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour') % 24, minute: get('minute') }
}

/** Offset of `tz` from UTC at `date`, in minutes (e.g. -420 for MST). */
export function tzOffsetMinutes(date: Date, tz: string): number {
  const w = wallTimeIn(date, tz)
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute)
  return Math.round((asUtc - Math.floor(date.getTime() / 60000) * 60000) / 60000)
}

/** The instant at which `tz` shows wall time `w`. Handles DST by re-checking the offset once. */
export function zonedToUtc(w: WallTime, tz: string): Date {
  const guess = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute)
  let off = tzOffsetMinutes(new Date(guess), tz)
  let t = guess - off * 60000
  const off2 = tzOffsetMinutes(new Date(t), tz)
  if (off2 !== off) {
    off = off2
    t = guess - off * 60000
  }
  return new Date(t)
}

/** "YYYY-MM-DD" of the instant in `tz`. */
export function dateKeyIn(date: Date, tz: string): string {
  const w = wallTimeIn(date, tz)
  return `${w.year}-${String(w.month).padStart(2, '0')}-${String(w.day).padStart(2, '0')}`
}

/** Local noon of the evening that `date` belongs to (before local noon counts as the previous night). */
export function eveningNoon(date: Date, tz: string): Date {
  const w = wallTimeIn(date, tz)
  const noon = zonedToUtc({ ...w, hour: 12, minute: 0 }, tz)
  return w.hour < 12 ? new Date(noon.getTime() - 86400000) : noon
}

// Building an Intl formatter is slow (lists format thousands of times), so keep one per zone.
const timeFmt = new Map<string, Intl.DateTimeFormat>()
const dateFmt = new Map<string, Intl.DateTimeFormat>()

export function formatTime(date: Date | null | undefined, tz: string): string {
  if (!date) return '—'
  let f = timeFmt.get(tz)
  if (!f) timeFmt.set(tz, (f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' })))
  return f.format(date)
}

export function formatDate(date: Date, tz: string): string {
  let f = dateFmt.get(tz)
  if (!f) dateFmt.set(tz, (f = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric' })))
  return f.format(date)
}

/** Value for <input type="datetime-local"> in `tz`. */
export function toLocalInputValue(date: Date, tz: string): string {
  const w = wallTimeIn(date, tz)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${w.year}-${p(w.month)}-${p(w.day)}T${p(w.hour)}:${p(w.minute)}`
}

export function fromLocalInputValue(value: string, tz: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value)
  if (!m) return null
  return zonedToUtc({ year: +m[1], month: +m[2], day: +m[3], hour: +m[4], minute: +m[5] }, tz)
}

/** Local noon starting "tonight": before 6 am still counts as last night, otherwise today's evening. */
export function tonightNoon(now: Date, tz: string): Date {
  const w = wallTimeIn(now, tz)
  const noon = zonedToUtc({ ...w, hour: 12, minute: 0 }, tz)
  return w.hour < 6 ? new Date(noon.getTime() - 86400000) : noon
}

/** The Moon takes an article inside a sentence; planets and other names don't. */
const takesThe = (name: string): boolean => name === 'Moon' || name === 'Sun' || (/ (Nebula|Cluster|Galaxy|Cloud)$|^(Pleiades|Hyades)$/.test(name) && !/['’]s /.test(name))
export const inText = (name: string): string => (takesThe(name) ? `the ${name}` : name)
export const startText = (name: string): string => (takesThe(name) ? `The ${name}` : name)

/** "tonight" for the coming night, "that night" when another date is being planned. */
export const nightWord = (planned: Date, tz: string, now = new Date()): 'tonight' | 'that night' =>
  tonightNoon(planned, tz).getTime() === tonightNoon(now, tz).getTime() ? 'tonight' : 'that night'
