import { describe, expect, it, vi } from 'vitest'
import { historyUrl, parseHistory, type ForecastHistory } from '@/lib/astronomy/forecast-history'
import type { SkyConditionsPayload } from '@/lib/astronomy/weather'
import { needsCloudyNights, nextTime, nightHeadline, verdictText } from '@/lib/scorecard/advice'
import { atSite, biasOf, cloudMiss, corrected, distanceKm, missByLead, scoreNight, stepBias, timeKept, type CloudSeen, type Place, type Session } from '@/lib/scorecard/engine'
import { darkHours, lastNight, nightForecast, noonOf, ratingOfClass, shiftNight, stripNights, swings, tonightOf, windowOf } from '@/lib/scorecard/nights'
import { EXAMPLE, keyOf, merge, parseRecord, readPlace, toCsv } from '@/lib/scorecard/record'

const HOUR = 3600000
const DENVER: Place = { label: 'Denver, CO', lat: 39.74, lon: -104.98, timezone: 'America/Denver' }
const night = (cloud: number, seen: CloudSeen, p: Partial<Session> = {}): Session => ({
  night: '2026-12-01', place: DENVER, start: 7, end: 12, source: 'auto', forecast: { cloud }, seen: { cloud: seen }, usedHours: 5, lost: [], note: '', ...p,
})
const many = (pairs: [number, CloudSeen][]) => pairs.map(([c, s], i) => night(c, s, { night: shiftNight('2026-12-01', -i) }))

describe('one night', () => {
  it('measures a miss from the nearest edge of what was seen', () => {
    expect(cloudMiss(25, 1)).toBe(0)
    expect(cloudMiss(10, 1)).toBe(0)
    expect(cloudMiss(40, 1)).toBe(0)
    expect(cloudMiss(65, 1)).toBe(-25) // less cloud than promised
    expect(cloudMiss(5, 3)).toBe(55) // more cloud than promised
    expect(cloudMiss(100, 0)).toBe(-90)
  })
  it('scores cloud alone, and weighs in what else was rated on both sides', () => {
    expect(scoreNight(night(65, 1)).score).toBe(75)
    const s = night(65, 1, { forecast: { cloud: 65, seeing: 4, transparency: 3 }, seen: { cloud: 1, seeing: 2 } })
    expect(scoreNight(s).parts.map((p) => [p.id, p.points])).toEqual([['cloud', 75], ['seeing', 50]]) // transparency was not judged
    expect(scoreNight(s).score).toBe(Math.round((75 * 60 + 50 * 20) / 80))
  })
  it('says which way it was off', () => {
    expect(nightHeadline(night(65, 1))).toContain('Too gloomy by at least 25 points')
    expect(nightHeadline(night(39, 2))).toContain('Too hopeful by at least 1 point.')
    expect(nightHeadline(night(50, 2))).toContain('Spot on')
  })
  it('gives advice only about what cost time', () => {
    expect(nextTime(night(50, 2))).toEqual([])
    expect(nextTime(night(50, 2, { lost: ['dew'], forecast: { cloud: 50, dewGap: 1 } }))[0].text).toContain('did warn you: the air came within 2 °F (1 °C)')
    expect(nextTime(night(50, 2, { lost: ['dew'], forecast: { cloud: 50, dewGap: 9 } }))[0].text).toContain('gave no warning')
  })
})

describe('the lean', () => {
  const gloomy = many([[65, 1], [80, 2], [60, 1], [55, 0], [70, 1], [20, 1]])
  it('stays silent before five nights', () => {
    const b = biasOf(gloomy.slice(0, 4))
    expect(b).toMatchObject({ verdict: 'early', margin: null })
    expect(corrected(60, b)).toBeNull()
    expect(verdictText(b, 'x')).toContain('1 more')
    expect(biasOf([])).toMatchObject({ n: 0, mean: 0, verdict: 'early' })
  })
  it('matches a hand-worked t interval', () => {
    // Misses −25, −20, −20, −45, −30, 0: mean −23.333, sd 14.720, t(5) = 2.571
    const b = biasOf(gloomy)
    expect(b.mean).toBeCloseTo(-23.333, 2)
    expect(b.margin).toBeCloseTo((2.571 * 14.7196) / Math.sqrt(6), 2)
    expect(b.verdict).toBe('gloomy')
    expect(corrected(60, b)).toBe(37)
    expect(corrected(10, b)).toBe(0)
  })
  it('calls the other direction hopeful', () => {
    const b = biasOf(many([[10, 3], [20, 3], [0, 2], [15, 4], [5, 2]]))
    expect(b.verdict).toBe('rosy')
    expect(corrected(90, b)).toBe(100)
  })
  it('does not turn chance into a lean', () => {
    const b = biasOf(many([[90, 1], [5, 3], [85, 1], [10, 3], [50, 2]]))
    expect(b.verdict).toBe('mixed')
    expect(corrected(50, b)).toBeNull()
    expect(biasOf(many([[25, 1], [5, 0], [95, 4], [50, 2], [70, 3]]))).toMatchObject({ verdict: 'fair', margin: 0 })
  })
  it('counts the calls that kept or lost a night', () => {
    const b = biasOf(many([[10, 0], [30, 1], [20, 3], [70, 2], [95, 4], [50, 0]]))
    expect(b.saidClear).toEqual({ nights: 3, right: 2 })
    expect(b.saidCloudy).toEqual({ nights: 2, usable: 1 })
  })
  it('asks for cloudy nights when only good ones were scored', () => {
    expect(needsCloudyNights(many([[10, 0], [10, 0], [10, 0], [10, 0], [10, 0]]))).toBe(true)
    expect(needsCloudyNights(gloomy)).toBe(false)
  })
})

describe('the rest of the record', () => {
  it('compares lead times on nights that have all three', () => {
    const s = many([[50, 1], [50, 1], [50, 1], [50, 1], [50, 1]]).map((x) => ({ ...x, forecast: { cloud: 50, leads: [50, 60, 90] } }))
    expect(missByLead(s)).toEqual({ n: 5, miss: [10, 20, 50] })
    expect(missByLead([...s.slice(1), { ...s[0], forecast: { cloud: 50, leads: [50, null, 90] } }])).toBeNull()
  })
  it('averages seeing in steps', () => {
    const s = many([[50, 1], [50, 1], [50, 1], [50, 1], [50, 1]]).map((x) => ({ ...x, forecast: { cloud: 50, seeing: 4 as const }, seen: { cloud: 1 as const, seeing: 3 as const } }))
    expect(stepBias(s, 'seeing')).toEqual({ n: 5, mean: -1 })
    expect(stepBias(s, 'transparency')).toBeNull()
  })
  it('leaves nights indoors out of the hours', () => {
    const t = timeKept([night(50, 1, { usedHours: 2, lost: ['dew', 'wind'] }), night(50, 1, { usedHours: 3, lost: ['dew'] }), night(90, 1, { usedHours: null })])
    expect(t).toMatchObject({ out: 2, used: 5, planned: 10 })
    expect(t.lost.map((l) => [l.id, l.nights])).toEqual([['dew', 2], ['wind', 1]])
  })
  it('keeps places apart', () => {
    const far = { ...DENVER, lat: 40.4 }
    expect(distanceKm(DENVER, far)).toBeCloseTo(73.4, 0)
    expect(atSite([night(1, 0), night(1, 0, { place: far })], DENVER)).toHaveLength(1)
  })
})

/** Hours from t0 with a constant value for each forecast */
const history = (t0: number, hours: number, cloud: (i: number) => (number | null)[]): ForecastHistory => {
  const t = Array.from({ length: hours }, (_, i) => t0 + i * HOUR)
  const c = t.map((_, i) => cloud(i))
  return { timezone: 'America/Denver', t, cloud: [0, 1, 2, 3].map((k) => c.map((x) => x[k])) as ForecastHistory['cloud'], temperature: t.map(() => 4), dewPoint: t.map((_, i) => (i === 8 ? 3 : -2)), windKph: t.map((_, i) => i) }
}

describe('past forecasts', () => {
  it('asks for the documented variables', () => {
    const u = new URL(historyUrl(39.741, -104.98))
    expect(u.host).toBe('previous-runs-api.open-meteo.com')
    expect(u.searchParams.get('hourly')).toBe('cloud_cover,cloud_cover_previous_day1,cloud_cover_previous_day2,cloud_cover_previous_day3,temperature_2m_previous_day1,dew_point_2m_previous_day1,wind_speed_10m_previous_day1')
    expect(u.searchParams.get('past_days')).toBe('60')
  })
  it('keeps gaps as gaps, and refuses an answer without earlier forecasts', () => {
    const h = parseHistory({ timezone: 'America/Denver', hourly: { time: [1000, 4600], cloud_cover: [10, null], cloud_cover_previous_day1: [20, 'x'] } })
    expect(h.t).toEqual([1000000, 4600000])
    expect(h.cloud[0]).toEqual([10, null])
    expect(h.cloud[1]).toEqual([20, null])
    expect(h.cloud[2]).toEqual([null, null])
    expect(() => parseHistory({ hourly: { time: [1], cloud_cover: [1] } })).toThrow()
    expect(() => parseHistory({ error: true })).toThrow()
  })
  it('averages the hours of the session only', () => {
    const noon = noonOf('2026-12-01', DENVER.timezone)
    expect(noon.toISOString()).toBe('2026-12-01T19:00:00.000Z')
    const h = history(noon.getTime(), 24, (i) => [i, i === 7 ? 10 : i === 8 ? 30 : 99, null, 50])
    expect(nightForecast(h, noon, 7, 9)).toEqual({ cloud: [8, 20, null, 50], windKph: 8, dewGap: 1 })
    expect(nightForecast(h, noon, 30, 32)).toBeNull()
  })
  it('finds the evening being scored, across midnight and daylight saving', () => {
    const at = (iso: string) => lastNight(new Date(iso), DENVER.timezone)
    expect(at('2026-12-02T15:00:00Z')).toBe('2026-12-01') // 8 am
    expect(at('2026-12-02T23:00:00Z')).toBe('2026-12-01') // 4 pm
    expect(at('2026-12-03T03:00:00Z')).toBe('2026-12-02') // 8 pm
    expect(at('2026-12-03T09:00:00Z')).toBe('2026-12-02') // 2 am
    expect(noonOf('2026-07-01', DENVER.timezone).toISOString()).toBe('2026-07-01T18:00:00.000Z')
    expect(shiftNight('2026-03-01', -1)).toBe('2026-02-28')
  })
  it('compares early forecasts with the last one over the dark hours', () => {
    const t0 = noonOf('2026-11-20', DENVER.timezone).getTime() - 12 * HOUR
    const h = history(t0, 14 * 24, () => [20, 30, 50, null])
    const nights = stripNights(h, DENVER, new Date(t0 + 14 * 24 * HOUR))
    expect(nights.length).toBeGreaterThanOrEqual(12)
    expect(nights[0]).toEqual({ night: '2026-11-20', cloud: [20, 30, 50, null] })
    const s = swings(nights)!
    expect(s.map((x) => [x.lead, x.change, x.clearCalls, x.held])).toEqual([[1, 10, nights.length, nights.length], [2, 30, 0, 0]])
    expect(swings(nights.slice(0, 9))).toBeNull()
  })
})

describe('tonight', () => {
  const noon = noonOf('2026-12-24', DENVER.timezone)
  const w = windowOf(DENVER, noon)
  const payload = (live: boolean): SkyConditionsPayload => ({
    lat: 0, lon: 0, timezone: null, fetchedAt: '', sources: { openMeteo: live ? 'live' : 'fallback', sevenTimer: live ? 'live' : 'fallback' },
    hourly: Array.from({ length: 36 }, (_, i) => ({ t: noon.getTime() + i * HOUR, cloudCover: i < 6 ? 100 : 40, humidity: 50, temperature: 2, dewPoint: 0.5, windKph: 16, visibilityM: null })),
    astro: Array.from({ length: 10 }, (_, i) => ({ t: noon.getTime() + i * 3 * HOUR, cloudClass: 1, seeingClass: 3, transparencyClass: 8, liftedIndex: 0 })),
  })
  it('uses the dark hours, about 6:15 pm to 5:40 am in Denver in December', () => {
    const d = darkHours(noon, w)
    expect(d.start).toBe(6)
    expect(d.end).toBe(18)
    expect(tonightOf(payload(true), DENVER, noon)).toMatchObject({ night: '2026-12-24', cloud: 40, windKph: 16, dewGap: 1.5, seeing: 4, transparency: 1 })
  })
  it('shows nothing in place of a source that did not answer', () => {
    expect(tonightOf(payload(false), DENVER, noon)).toMatchObject({ cloud: null, windKph: null, dewGap: null, seeing: null, transparency: null })
  })
  it('turns eight classes into five steps, best to worst', () => expect([1, 2, 3, 4, 5, 6, 7, 8].map(ratingOfClass)).toEqual([5, 5, 4, 4, 3, 3, 2, 1]))
})

describe('saved copies', () => {
  const full = night(40, 1, { forecast: { cloud: 40, leads: [40, null, 60], seeing: 3, windKph: 10, dewGap: 2.5 }, seen: { cloud: 1, seeing: 4 }, usedHours: 3.5, lost: ['cloud'], note: 'M42' })
  it('come back unchanged', () => {
    const r = { version: 1 as const, place: DENVER, sessions: [full], kept: [{ night: '2026-12-02', lat: 39.74, lon: -104.98, seeing: 3 as const, transparency: null }] }
    expect(parseRecord(JSON.stringify(r))).toEqual(r)
  })
  it('drop what makes no sense, and never throw', () => {
    for (const bad of [null, '', 'x', '[]', '{}', '{"version":2,"sessions":[]}']) expect(parseRecord(bad)).toBeNull()
    const sessions = [full, { ...full, night: '2026-02-31' }, { ...full, night: '2026-01-02', end: 7 }, { ...full, night: '2026-01-03', forecast: { cloud: 140 } }, { ...full, night: '2026-01-04', seen: { cloud: 9 } }, { ...full, night: '2026-01-05', place: { lat: 1, lon: 2, timezone: 'Moon/Base' } }, 7, null]
    expect(parseRecord(JSON.stringify({ version: 1, sessions }))!.sessions.map((s) => s.night)).toEqual(['2026-12-01'])
  })
  it('hold one entry per night and place, newest first', () => {
    const later = { ...full, note: 'again' }
    const m = merge([full, night(1, 0, { night: '2026-11-01' })], [later, night(1, 0, { night: '2026-12-05' })])
    expect(m.map((s) => [s.night, s.note])).toEqual([['2026-12-05', ''], ['2026-12-01', 'again'], ['2026-11-01', '']])
    expect(new Set(m.map(keyOf)).size).toBe(3)
  })
  it('round a place to about 1 km', () => expect(readPlace({ ...DENVER, lat: 39.73921 })).toMatchObject({ lat: 39.74 }))
  it('become a table a spreadsheet cannot be tricked by', () => {
    const csv = toCsv([{ ...full, note: '=1+1, "x"' }]).split('\r\n')
    expect(csv).toHaveLength(2)
    expect(csv[1]).toContain(`"'=1+1, ""x"""`)
    expect(csv[1]).toContain('-104.98')
  })
})

it('the example reads as its label says: more cloud promised than seen', () => {
  expect(biasOf(EXAMPLE).verdict).toBe('gloomy')
  expect(EXAMPLE.every((s) => s.place.label === 'Example site')).toBe(true)
})

describe('/api/forecast-history', () => {
  it('checks the place, and never invents a forecast', async () => {
    vi.doMock('next/cache', () => ({ cacheLife: () => {} }))
    const { GET } = await import('@/app/api/forecast-history/route')
    expect((await GET(new Request('http://x/api/forecast-history?lat=95&lon=1'))).status).toBe(400)
    const quiet = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 503 }))
    const bad = await GET(new Request('http://x/api/forecast-history?lat=39.741&lon=-104.98'))
    expect(bad.status).toBe(502)
    expect(bad.headers.get('cache-control')).toBe('no-store')
    f.mockResolvedValue(Response.json({ timezone: 'America/Denver', hourly: { time: [1], cloud_cover: [5], cloud_cover_previous_day1: [9] } }))
    const good = await GET(new Request('http://x/api/forecast-history?lat=39.741&lon=-104.98'))
    expect(good.status).toBe(200)
    expect(good.headers.get('cache-control')).toMatch(/^public/)
    expect(String(f.mock.calls[1][0])).toContain('latitude=39.74&')
    f.mockRestore(); quiet.mockRestore()
  })
})
