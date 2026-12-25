import { describe, expect, it } from 'vitest'
import { extraNoise, hoursNeeded, nightsFor, photoAdvice, PRACTICAL_HOURS, shortestPhoto, skyRate, targetGlow, typicalCamera, type Rig } from '@/lib/astronomy/exposure'
import type { Hardware, PlannerProfile } from '@/lib/astronomy/types'
import { logNight, parseProjects, progress, startProject, type Project } from '@/lib/sky-planner/projects'
import { makeBackup, parseSetups, readBackup, withProfile } from '@/lib/sky-planner/setups'
import { parseProfile } from '@/lib/sky-planner/profile-store'

const hw = { mode: 'imaging', consideringFirstScope: false, telescopeId: 'frac-80', apertureMm: 80, focalLengthMm: 480, eyepieceId: null, eyepieceFocalMm: 0, eyepieceAfovDeg: 0, cameraId: 'osc-apsc', pixelUm: 3.76, sensorWidthPx: 6248, sensorHeightPx: 4176, label: '80 mm' } as Hardware
const rig = (o: Partial<Rig> = {}): Rig => ({ hardware: hw, qe: 0.8, mono: false, filter: 'None', nm: 7, ...o })

describe('exposure', () => {
  it('matches the published sky background formula', () => {
    // 1.83e9 × (µm ÷ focal ratio)² × 10^(−0.4 m) × width ÷ wavelength, for perfect glass and sensor.
    const perfect = skyRate(rig({ qe: 1 / 0.85 }), 20)
    expect(perfect).toBeCloseTo(1.83e9 * (3.76 / 6) ** 2 * 10 ** (-0.4 * 20) * (1000 / 5500), 1)
  })
  it('makes photos just long enough for 5% extra noise', () => {
    const t = shortestPhoto(1.5, 0.5)
    expect(extraNoise(1.5, 0.5, t)).toBeCloseTo(0.05, 6)
    expect(t).toBeCloseTo((9.756 * 2.25) / 0.5, 0)
  })
  it('picks low gain for bright skies, high gain for dark ones and narrow filters, and stops at the mount’s limit', () => {
    const { modes } = typicalCamera(hw)
    expect(photoAdvice(modes, skyRate(rig(), 18), 300).mode.label).toBe('gain 0')
    expect(photoAdvice(modes, skyRate(rig(), 21), 300).mode.label).toBe('about gain 100')
    const narrow = photoAdvice(modes, skyRate(rig({ filter: 'Dual-band', nm: 3 }), 21.5), 300)
    expect(narrow).toMatchObject({ sec: 300, short: true, why: 'short' })
    expect(narrow.mode.label).toBe('about gain 100')
  })
  it('never suggests longer than the limit or shorter than half a minute, unless the mount asks for less', () => {
    for (const sky of [17, 18, 19, 20, 21, 22]) for (const longest of [15, 30, 60, 300]) {
      const a = photoAdvice(typicalCamera(hw).modes, skyRate(rig(), sky), longest)
      expect(a.sec).toBeLessThanOrEqual(longest)
      expect(a.sec).toBeGreaterThanOrEqual(Math.min(30, longest))
    }
  })
  it('needs more hours under brighter skies, fewer with a line filter on a nebula, more on a galaxy', () => {
    const h = (sky: number, filter: string, type: 'galaxy' | 'emission') => hoursNeeded({ rig: rig({ filter }), type, glow: 22.3, sky, readNoiseE: 1.5, sec: 120, goal: 'good' })
    expect(h(18.5, 'None', 'galaxy')).toBeGreaterThan(4 * h(21, 'None', 'galaxy'))
    expect(h(18.5, 'Dual-band', 'emission')).toBeLessThan(h(18.5, 'None', 'emission'))
    expect(h(18.5, 'Dual-band', 'galaxy')).toBeGreaterThan(h(18.5, 'None', 'galaxy'))
    // Andromeda with an 80 mm refractor under a suburban sky: an evening or two, as people report.
    const m31 = hoursNeeded({ rig: rig(), type: 'galaxy', glow: targetGlow('galaxy', 3.4, [178, 63])!.mag, sky: 20.4, readNoiseE: 1.5, sec: 60, goal: 'good' })
    expect(m31).toBeGreaterThan(2)
    expect(m31).toBeLessThan(10)
  })
  it('asks for hours people really spend, dark, suburban and city sky, and calls the rest impractical', () => {
    // 103 mm f/6.8 with a color camera. Within a factor of two of what such photos usually take.
    const r = (filter: string) => rig({ filter, hardware: { apertureMm: 103, focalLengthMm: 700, pixelUm: 3.76, telescopeId: 'frac-102' } })
    const hours = (t: Parameters<typeof targetGlow>, sky: number, filter = 'None') => {
      const p = photoAdvice(typicalCamera(hw).modes, skyRate(r(filter), sky), 300)
      return hoursNeeded({ rig: r(filter), type: t[0], glow: targetGlow(...t)!.mag, sky, readNoiseE: p.mode.readNoiseE, sec: p.sec, goal: 'good' })
    }
    const T: Record<string, Parameters<typeof targetGlow>> = {
      M42: ['emission', 4, [85, 60], 3], M8: ['emission', 6, [90, 40], 3], 'NGC 7000': ['emission', 4, [120, 100], 2],
      M31: ['galaxy', 3.4, [178, 63]], M51: ['galaxy', 8.4, [11, 7]], M101: ['galaxy', 7.9, [29, 27]],
    }
    const between = (name: string, sky: number, lo: number, hi: number, filter?: string) => {
      const h = hours(T[name], sky, filter)
      expect(h, `${name} at ${sky} ${filter ?? ''}`).toBeGreaterThan(lo)
      expect(h, `${name} at ${sky} ${filter ?? ''}`).toBeLessThan(hi)
    }
    for (const [name, dark, town] of [['M42', 1, 3], ['M8', 2.5, 7], ['NGC 7000', 3, 9], ['M31', 2, 6], ['M51', 1.2, 3.5], ['M101', 3.5, 10]] as const) {
      between(name, 21.6, dark / 2, dark * 2)
      between(name, 20.4, town / 2, town * 2)
    }
    // City: bright ones stay possible, a big faint galaxy does not.
    between('M51', 17.8, 10, PRACTICAL_HOURS)
    between('M42', 17.8, 10, PRACTICAL_HOURS)
    between('M101', 17.8, PRACTICAL_HOURS, 200)
    // The filter made for nebulae brings them back; on a galaxy it never helps.
    for (const n of ['M42', 'M8', 'NGC 7000']) between(n, 17.8, 1, 12, 'Dual-band')
    for (const n of ['M31', 'M51', 'M101']) expect(hours(T[n], 20.4, 'Dual-band')).toBeGreaterThan(5 * hours(T[n], 20.4))
    // Sharpless's faint nebulae need more than his bright ones.
    expect(hours(['emission', null, [60, 60], 1], 20.4)).toBeGreaterThan(3 * hours(['emission', null, [60, 60], 3], 20.4))
  })
  it('plans brightness only for targets that glow', () => {
    expect(targetGlow('open-cluster', 3, [60, 60])).toBeNull()
    expect(targetGlow('emission', null, [80, 60])!.from).toBe('typical')
    expect(targetGlow('emission', 6, [300, 300])!.mag).toBeLessThanOrEqual(22.9)
  })
  it('counts the nights it takes', () => {
    expect(nightsFor(5, [0, 2, 2, 2])).toBe(3)
    expect(nightsFor(50, [2, 2])).toBeNull()
  })
})

describe('projects', () => {
  const p = (nights: Project['nights']): Project => ({ uid: 'a', id: 'M31', name: 'M31', started: '2026-12-01', goals: [{ filter: 'L', hours: 2 }, { filter: 'Hα', hours: 1 }], nights, done: false })
  it('adds up hours per filter; too much of one does not cover another', () => {
    const x = progress(p([{ uid: '1', date: '2026-12-02', filter: 'L', sec: 60, count: 180 }, { uid: '2', date: '2026-12-02', filter: 'R', sec: 60, count: 30 }]))
    expect(x.rows.map((r) => [r.filter, r.hours])).toEqual([['L', 3], ['Hα', 0], ['R', 0.5]])
    expect(x.left).toBe(1)
    expect(x.nights).toBe(1)
  })
  it('drops broken entries', () => {
    const got = parseProjects({ version: 1, projects: [{ id: 'M1', name: 'M1', goals: [{ filter: 'L', hours: -1 }], nights: [{ date: 'x', sec: 1, count: 1 }, { date: '2026-12-02', sec: 60, count: 10, filter: 'L' }] }, null, {}] })
    expect(got).toHaveLength(1)
    expect(got[0].goals).toEqual([])
    expect(got[0].nights).toHaveLength(1)
  })
  it('keeps one open project per target and adds up the same night', () => {
    const map = new Map<string, string>()
    ;(globalThis as { window?: unknown }).window = { localStorage: { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => map.set(k, v) } }
    const uid = startProject({ id: 'M31', name: 'M31', goals: [{ filter: 'L', hours: 2 }], today: '2026-12-01' })!
    expect(startProject({ id: 'M31', name: 'M31', goals: [{ filter: 'Hα', hours: 3 }], today: '2026-12-02' })).toBe(uid)
    logNight(uid, { date: '2026-12-02', filter: 'L', sec: 60, count: 10 })
    logNight(uid, { date: '2026-12-02', filter: 'L', sec: 60, count: 5 })
    expect(logNight(uid, { date: '2026-12-02', filter: 'L', sec: 0, count: 5 })).toBe(false)
    const [q] = parseProjects(JSON.parse(map.get('maxon.skyPlanner.projects.v1')!))
    expect(q.goals).toHaveLength(2)
    expect(q.nights.map((n) => n.count)).toEqual([15])
  })
})

describe('setups and backup', () => {
  const profile: PlannerProfile = { version: 1, viewingTime: null, updatedAt: '', hardware: hw, location: { label: 'Boulder', lat: 40.01, lon: -105.27, timezone: 'America/Denver', bortle: 6, bortleSource: 'estimate' } }
  it('keeps names, updates known places and adds new ones', () => {
    let s = withProfile({ gear: [], places: [] }, profile)
    s = { gear: [{ ...s.gear[0], name: 'Little one' }], places: s.places }
    s = withProfile(s, { ...profile, location: { ...profile.location, label: '40.01°, -105.27°', horizon: [[0, 20], [180, 5]] } })
    expect(s.places).toHaveLength(1)
    expect(s.places[0].name).toBe('Boulder')
    expect(s.places[0].location.horizon).toHaveLength(2)
    expect(s.gear[0].hardware.label).toBe('Little one')
    s = withProfile(s, { ...profile, hardware: { ...hw, focalLengthMm: 384 }, location: { ...profile.location, lat: 39.5 } })
    expect([s.gear.length, s.places.length]).toEqual([2, 2])
    expect(parseSetups(JSON.parse(JSON.stringify({ version: 1, ...s })))).toEqual(s)
  })
  it('makes a backup that comes back the same, and touches nothing else', () => {
    const own: Record<string, string> = { 'maxon.skyPlanner.profile.v1': JSON.stringify(profile), 'maxon.powerCheck.tour.v1': '1', 'maxon.backfocus.red.v1': 'on', 'maxon.cart.v1': '{"secret":1}', other: 'x' }
    const keys = Object.keys(own)
    const file = makeBackup({ length: keys.length, key: (i) => keys[i], getItem: (k) => own[k] }, new Date('2026-12-25T00:00:00Z'))
    const back = readBackup(file)!
    expect(Object.fromEntries(back.entries)).toEqual({ 'maxon.skyPlanner.profile.v1': own['maxon.skyPlanner.profile.v1'], 'maxon.powerCheck.tour.v1': '1', 'maxon.backfocus.red.v1': 'on' })
    expect(parseProfile(back.entries[0][1])?.location.label).toBe('Boulder')
    expect(readBackup('{"app":"other"}')).toBeNull()
    expect(readBackup(JSON.stringify({ app: 'MaxonOptics tools backup', version: 1, saved: { evil: 1, 'maxon.cart.v1': 2 } }))).toBeNull()
  })
})
