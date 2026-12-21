import { Horizon } from 'astronomy-engine'
import { describe, expect, it } from 'vitest'
import { eqjToHorMatrix, fixedAltAz, makeObserver, moonInfo, moonPhaseName, nightWindow, separationDeg } from '@/lib/astronomy/ephemeris'
import { eveningNoon, formatTime, toLocalInputValue, fromLocalInputValue, tzOffsetMinutes, zonedToUtc } from '@/lib/astronomy/time'

const boulder = makeObserver(40.05, -105.21, 1600)
const TZ = 'America/Denver'

describe('fixed-object transform', () => {
  it('agrees with astronomy-engine Horizon within precession error', () => {
    const date = new Date('2026-12-22T03:00:00Z')
    const m = eqjToHorMatrix(date, boulder)
    for (const [ra, dec] of [[18.6156, 38.784], [5.5881, -5.3911], [0.7123, 41.2692]]) {
      const ours = fixedAltAz(ra, dec, m)
      const ref = Horizon(date, boulder, ra, dec) // no refraction; treats input as of-date
      // J2000 vs of-date coordinates differ by ~0.37° in 2026.
      expect(Math.abs(ours.alt - ref.altitude)).toBeLessThan(0.7)
      const daz = Math.abs(((ours.az - ref.azimuth + 540) % 360) - 180)
      expect(daz * Math.cos((ours.alt * Math.PI) / 180)).toBeLessThan(0.7)
    }
  })

  it('puts Polaris at about the observer latitude, due north', () => {
    const m = eqjToHorMatrix(new Date('2026-12-22T05:00:00Z'), boulder)
    const p = fixedAltAz(2.5303, 89.264, m)
    expect(Math.abs(p.alt - 40.05)).toBeLessThan(1)
    expect(Math.min(p.az, 360 - p.az)).toBeLessThan(1.5)
  })

  it('measures separations', () => {
    expect(separationDeg(0, 0, 0, 90)).toBeCloseTo(90, 5)
    expect(separationDeg(90, 0, 0, 123)).toBeCloseTo(90, 5)
  })
})

describe('twilight window (Boulder, winter solstice 2026)', () => {
  const noon = eveningNoon(new Date('2026-12-21T20:00:00Z'), TZ)
  const w = nightWindow(noon, boulder)
  it('finds a full astronomical night', () => {
    expect(w.darkness).toBe('astronomical')
  })
  it('has sunset ≈ 4:40 PM and astronomical dusk ≈ 6:15 PM local', () => {
    const local = (d: Date | null) => toLocalInputValue(d!, TZ).slice(11)
    expect(local(w.sunset) >= '16:30' && local(w.sunset) <= '16:50').toBe(true)
    expect(local(w.astroDusk) >= '18:00' && local(w.astroDusk) <= '18:30').toBe(true)
    expect(local(w.astroDawn) >= '05:30' && local(w.astroDawn) <= '06:00').toBe(true)
    expect(w.darkStart < w.darkEnd).toBe(true)
  })
  it('orders the twilight stages', () => {
    expect(w.sunset! < w.civilDusk! && w.civilDusk! < w.nauticalDusk! && w.nauticalDusk! < w.astroDusk!).toBe(true)
  })
})

describe('moon', () => {
  it('names phases', () => {
    expect(moonPhaseName(0)).toBe('New Moon')
    expect(moonPhaseName(90)).toBe('First Quarter')
    expect(moonPhaseName(180)).toBe('Full Moon')
    expect(moonPhaseName(300)).toBe('Waning Crescent')
  })
  it('returns illumination in 0–1', () => {
    const m = moonInfo(new Date('2026-12-22T03:00:00Z'), boulder, new Date('2026-12-21T19:00:00Z'))
    expect(m.illumination).toBeGreaterThanOrEqual(0)
    expect(m.illumination).toBeLessThanOrEqual(1)
  })
})

describe('time zones', () => {
  it('round-trips wall time through DST changes', () => {
    for (const wall of ['2026-03-08T01:30', '2026-03-08T03:30', '2026-11-01T00:30', '2026-07-04T21:15']) {
      const d = fromLocalInputValue(wall, 'America/New_York')!
      expect(toLocalInputValue(d, 'America/New_York')).toBe(wall)
    }
  })
  it('reports offsets', () => {
    expect(tzOffsetMinutes(new Date('2026-12-21T12:00:00Z'), TZ)).toBe(-420)
    expect(tzOffsetMinutes(new Date('2026-07-01T12:00:00Z'), TZ)).toBe(-360)
    expect(zonedToUtc({ year: 2026, month: 12, day: 21, hour: 18, minute: 0 }, TZ).toISOString()).toBe('2026-12-22T01:00:00.000Z')
    expect(formatTime(new Date('2026-12-22T01:00:00Z'), TZ)).toBe('6:00 PM')
  })
})
