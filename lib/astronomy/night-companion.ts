// What happens next tonight, for the countdown at the telescope: targets, meridian flips, the Moon,
// the end of darkness and the short times when the twilight sky suits flat frames.
import { Body, SearchAltitude, type Observer } from 'astronomy-engine'
import { sunAltitude, type MoonInfo, type NightWindow } from './ephemeris'

export type NightEventKind = 'flats' | 'dark' | 'target' | 'flip' | 'moon' | 'dawn' | 'sun'
export interface NightEvent {
  t: Date
  /** for things that last: flats, a target's slot */
  until?: Date
  kind: NightEventKind
  title: string
  note?: string
}

/** Sun heights between which the twilight sky is bright enough for flats, but not too bright. A rule of thumb. */
export const FLATS_SUN: readonly [number, number] = [-2, -7]

export interface PlannedSlot {
  name: string
  start: Date | null
  end: Date | null
  flip: Date | null
}

function sunCrosses(obs: Observer, dir: 1 | -1, from: Date, alt: number): Date | null {
  try {
    return SearchAltitude(Body.Sun, obs, dir, from, 1, alt)?.date ?? null
  } catch {
    return null
  }
}

/** Everything from an hour before sunset to an hour after sunrise, in order. */
export function nightEvents(o: { noon: Date; window: NightWindow; moon: Pick<MoonInfo, 'rise' | 'set' | 'illumination'>; slots: readonly PlannedSlot[]; obs: Observer; imaging: boolean; /** false when looking by eye */ telescope?: boolean }): NightEvent[] {
  const { window: w, obs } = o
  const out: NightEvent[] = []
  const add = (t: Date | null, kind: NightEventKind, title: string, note?: string, until?: Date | null) => {
    if (t) out.push({ t, kind, title, note, ...(until ? { until } : {}) })
  }
  add(w.sunset, 'sun', 'Sunset')
  if (o.imaging) {
    const [high, low] = FLATS_SUN
    const e1 = sunCrosses(obs, -1, o.noon, high)
    const e2 = e1 && sunCrosses(obs, -1, e1, low)
    add(e1, 'flats', 'Evening sky flats', 'Point high up, away from the Sun, before stars show. Keep the camera angle and focus you will use tonight.', e2)
    const mid = new Date(o.noon.getTime() + 12 * 3600000)
    const m1 = sunCrosses(obs, +1, mid, low)
    const m2 = m1 && sunCrosses(obs, +1, m1, high)
    if (m1 && m1.getTime() - o.noon.getTime() < 86400000) add(m1, 'flats', 'Morning sky flats', 'Don’t touch the camera or focus first: flats must match your photos.', m2)
  }
  if (w.astroDusk) add(w.astroDusk, 'dark', 'Fully dark')
  for (const s of o.slots) {
    if (s.start) add(s.start, 'target', s.name, o.telescope === false ? 'Time to look for it.' : o.imaging ? 'Time to point at it and check focus.' : 'Time to point at it.', s.end)
    if (s.flip && s.start && s.end && s.flip > s.start && s.flip < s.end) add(s.flip, 'flip', `Meridian flip: ${s.name}`, 'On an equatorial mount: turn the telescope to the other side, then center and focus again.')
  }
  if (o.moon.illumination >= 0.1) {
    add(o.moon.rise, 'moon', 'Moonrise', `${Math.round(o.moon.illumination * 100)}% lit`)
    add(o.moon.set, 'moon', 'Moonset', `${Math.round(o.moon.illumination * 100)}% lit`)
  }
  add(w.astroDawn, 'dawn', 'Dawn begins', 'The sky starts to brighten. Finish faint targets by now.')
  add(w.sunrise, 'sun', 'Sunrise', o.telescope === false ? undefined : 'Cover the telescope before the Sun can shine into it.')
  const from = (w.sunset ?? w.darkStart).getTime() - 3600000
  const to = (w.sunrise ?? w.darkEnd).getTime() + 3600000
  return out.filter((e) => e.t.getTime() >= from && e.t.getTime() <= to).sort((a, b) => a.t.getTime() - b.t.getTime())
}

/** The event going on or coming next. */
export function whatNow(events: readonly NightEvent[], now: Date): { current: NightEvent[]; next: NightEvent | null } {
  const t = now.getTime()
  return { current: events.filter((e) => e.until && e.t.getTime() <= t && e.until.getTime() > t), next: events.find((e) => e.t.getTime() > t) ?? null }
}

/** "2 h 05 min", "12 min 30 s" in the last quarter of an hour. */
export function countdown(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (h) return `${h} h ${String(m).padStart(2, '0')} min`
  return s < 900 ? `${m} min ${String(s % 60).padStart(2, '0')} s` : `${m} min`
}

/** Why a night never gets properly dark: the midnight sun, or twilight that lasts all night. Null when it does. */
export function brightNight(w: NightWindow, obs: Observer): 'sun' | 'twilight' | null {
  const alt = sunAltitude(new Date((w.darkStart.getTime() + w.darkEnd.getTime()) / 2), obs)
  return alt > -0.8 ? 'sun' : alt > -12 ? 'twilight' : null
}
