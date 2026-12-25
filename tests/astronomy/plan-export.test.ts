import { describe, expect, it } from 'vitest'
import { angleText, asiairText, calendarFile, decText, ninaCsv, raText, sharpcapCatalogue } from '@/lib/sky-planner/export-plan'
import { photoFrame } from '@/lib/sky-planner/photo-frame'
import { refit, subjectOf } from '@/lib/sky-planner/saved-subject'
import type { FrameOption } from '@/lib/astronomy/framing'
import { fmtBytes, fmtDuration, sessionTotals, targetSession } from '@/lib/sky-planner/session'
import { cleanTarget, clearTargets, decodePlanLink, DEFAULT_SETTINGS, encodePlanLink, parsePlan, saveTarget, setTargets, type SavedTarget } from '@/lib/sky-planner/target-list'
import type { Hardware } from '@/lib/astronomy/types'
import type { NightRow } from '@/lib/astronomy/night-plan'

const base: SavedTarget = {
  uid: 'a', id: 'M31', name: 'Andromeda Galaxy', type: 'galaxy', ra: 0.712305, dec: 41.26917, mag: 3.4, size: [190, 60], pa: 35,
  frame: { id: 'scope', label: 'Your telescope', w: 1.82, h: 1.24, circular: false }, mosaic: null, shots: [{ filter: 'L', sec: 120, count: 30 }], note: '',
}
/** N.I.N.A.'s own reading rule: the numbers in order, minus when there is a "-" anywhere. */
const ninaReads = (s: string) => {
  const [a = 0, b = 0, c = 0] = (s.match(/[0-9.]+/g) ?? []).map(Number)
  return (s.includes('-') ? -1 : 1) * (a + b / 60 + c / 3600)
}

describe('refit', () => {
  const opt = (w: number, h: number, circular = false): FrameOption => ({ id: 'scope', label: 'Your telescope', w, h, circular, kind: 'scope', focalMm: 2000, assumed: false })
  const mosaic = { ...base, frame: { ...base.frame!, w: 1.92, h: 1.29 }, mosaic: { cols: 2, rows: 1, overlap: 0.2 } }
  it('follows the gear set up now and covers the same sky', () => {
    expect(refit(mosaic, () => [opt(1.92, 1.29)])).toBe(mosaic)
    const r = refit(mosaic, () => [opt(0.672, 0.4515)])
    expect(r).toMatchObject({ refit: 'mosaic', frame: { w: 0.672 } })
    const span = (n: number, f: number) => f * (1 + (n - 1) * 0.8)
    expect(span(r.mosaic!.cols, 0.672)).toBeGreaterThanOrEqual(span(2, 1.92) - 1e-6)
    expect(span(r.mosaic!.rows, 0.4515)).toBeGreaterThanOrEqual(1.29 - 1e-6)
    expect(asiairText(r)).toContain(', 40.32, 27.09, ')
    expect(refit(base, () => [opt(1, 0.7)])).toMatchObject({ refit: 'frame', mosaic: null })
    expect(refit(base, () => [])).toMatchObject({ refit: 'other-gear', frame: base.frame })
    expect(refit(mosaic, () => [opt(1, 1, true)])).toMatchObject({ refit: 'mosaic', mosaic: null })
  })
  it('keeps the Barlow and the crop with the frame', () => {
    const j = cleanTarget({ ...base, id: 'jupiter', ra: null, dec: null, frame: { ...base.frame!, w: 0.91, h: 0.62, barlow: 2, crop: 1 } })!
    expect(j.frame).toMatchObject({ barlow: 2, crop: 1 })
    expect(refit(j, (b, c) => [opt(b === 2 && c === 1 ? 0.91 : 1.82, b === 2 ? 0.62 : 1.24)])).toBe(j)
    expect(cleanTarget({ ...base, frame: { ...base.frame!, barlow: 'x', crop: -4 } })!.frame).toEqual(base.frame)
  })
  it('never prints 360°', () => {
    expect(angleText(359.998, 2)).toBe('0.00')
    expect(angleText(359.96, 1)).toBe('0.0')
    expect(angleText(359.98, 2)).toBe('359.98')
  })
})

describe('exports', () => {
  it('writes coordinates N.I.N.A. reads back, rounding included', () => {
    expect(raText(0.712305)).toBe('00h 42m 44.3s')
    expect(raText(23.99999999)).toBe('00h 00m 00.0s')
    expect(decText(-0.5)).toBe('-00d 30m 00s')
    for (const d of [-0.5, -5.391, 41.26917, 89.99999]) expect(ninaReads(decText(d))).toBeCloseTo(d, 3)
  })
  it('N.I.N.A.: one row per target and per panel, each with its angle', () => {
    const csv = ninaCsv([base, { ...base, name: 'Big, "wide"', mosaic: { cols: 2, rows: 1, overlap: 0.2 } }, { ...base, id: 'jupiter', ra: null, dec: null }])
    const lines = csv.trim().split('\r\n')
    expect(lines[0]).toBe('Pane,RA,DEC,Position Angle (East)')
    expect(lines).toHaveLength(4)
    expect(lines[1]).toBe('Andromeda Galaxy,00h 42m 44.3s,+41d 16m 09s,35.00')
    expect(lines[2].startsWith('"Big, ""wide"" panel 1",')).toBe(true)
    for (const l of lines.slice(1)) expect(Number(l.split(',').at(-1))).toBeGreaterThan(30)
  })
  it('ASIAIR: the columns of its Plan Mode', () => {
    const t = asiairText({ ...base, mosaic: { cols: 2, rows: 2, overlap: 0.2 } })!.split('\n')
    expect(t).toHaveLength(5)
    expect(t[1]).toMatch(/^Pane 1, 00hr \d\d' \d\d", 4\dº \d\d' \d\d", \d+\.\d\d, 109\.20, 74\.40, 20%, 1, 1$/)
    expect(t[4].endsWith('2, 2')).toBe(true)
    expect(asiairText({ ...base, frame: { ...base.frame!, circular: true } })).toBeNull()
  })
  it('SharpCap: nine fields, sizes as radii', () => {
    const [head, row] = sharpcapCatalogue([{ ...base, name: 'A|B' }]).trim().split('\r\n')
    expect(head.split('|')).toHaveLength(9)
    expect(row).toBe('M31|A B|Galaxy|0.712305|41.269170|3.4|95.00|30.00|')
  })
  it('calendar: valid folded lines, times in UTC, a reminder for each', () => {
    const row = (h: number, flip: boolean): NightRow => ({ uid: 'a', alt: [], start: new Date(Date.UTC(2026, 11, 26, h)), end: new Date(Date.UTC(2026, 11, 26, h + 2)), upHours: 2, peak: null, transit: new Date(Date.UTC(2026, 11, 26, h + 1)), flip, why: null })
    const ics = calendarFile([{ target: { ...base, note: 'Bring gloves; ice, wind\nand tea ☕'.repeat(4) }, row: row(4, true) }, { target: base, row: row(1, false) }], 'https://x.test/a', new Date(0))
    const lines = ics.split('\r\n')
    expect(lines.every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true)
    expect(ics.match(/BEGIN:VALARM/g)).toHaveLength(2)
    expect(ics.indexOf('DTSTART:20261226T010000Z')).toBeLessThan(ics.indexOf('DTSTART:20261226T040000Z'))
    expect(ics.replace(/\r\n /g, '')).toContain('gloves\\; ice\\, wind\\nand tea ☕')
  })
})

describe('saved plan', () => {
  it('survives a share link, names and notes included', () => {
    const t = { ...base, name: 'Nébuleuse ☄', note: 'two\nlines', mosaic: { cols: 3, rows: 2, overlap: 0.25 } }
    const [back] = decodePlanLink(`#${encodePlanLink([t])}`)!
    expect({ ...back, uid: 'a' }).toEqual(t)
  })
  it('refuses broken links and cleans hostile ones', () => {
    expect(decodePlanLink('#plan=%%%')).toBeNull()
    expect(decodePlanLink('#plan=abcd')).toBeNull()
    expect(decodePlanLink('')).toBeNull()
    const c = cleanTarget({ id: 'M1', name: '<b>x</b>\u0007', ra: 99, dec: 1, pa: 1e9, frame: { w: -1, h: 2 }, mosaic: { cols: 999, rows: 1 }, shots: [{ sec: 'x' }], note: 'n'.repeat(9999) })!
    expect(c).toMatchObject({ ra: null, dec: null, pa: 0, frame: null, mosaic: null, shots: [] })
    expect(c.note).toHaveLength(500)
  })
  it('reads back a saved document and shrugs off a damaged one', () => {
    expect(parsePlan('{oops').targets).toEqual([])
    const doc = parsePlan(JSON.stringify({ version: 1, targets: [base, base], settings: { minAlt: 25, order: 'mine', darks: -4 } }))
    expect(new Set(doc.targets.map((t) => t.uid)).size).toBe(2)
    expect(doc.settings).toEqual({ ...DEFAULT_SETTINGS, minAlt: 25, order: 'mine' })
  })
})

describe('session', () => {
  const cam = { mode: 'imaging', sensorWidthPx: 6248, sensorHeightPx: 4176 } as Hardware
  it('adds up photos, lost time, calibration and disk space', () => {
    const t = { ...base, mosaic: { cols: 2, rows: 1, overlap: 0.2 } }
    expect(targetSession(t, { gapSec: 10 })).toEqual({ photos: 60, clips: 0, lightSec: 7200, totalSec: 7800 })
    const s = sessionTotals([t, { ...base, shots: [{ filter: 'Ha', sec: 300, count: 10 }] }], { ...DEFAULT_SETTINGS, gapSec: 0 }, cam)
    expect(s.photos).toBe(70)
    expect(s.darkSets.map((d) => d.sec)).toEqual([120, 300])
    expect(s.calibrationPhotos).toBe(80)
    expect(s.bytes).toBe(6248 * 4176 * 2 * 150)
  })
  it('writes sizes and lengths plainly', () => {
    expect(fmtBytes(7.8e9)).toBe('7.8 GB')
    expect(fmtDuration(5400)).toBe('1 h 30 min')
    expect(fmtDuration(3600)).toBe('1 h')
  })
})

describe('a photo sent from Check my photo', () => {
  it('opens its own frame, whatever the gear', () => {
    const t = photoFrame('?frame=1&ra=83.82208&dec=-5.39111&pa=12.5&w=2.8&h=1.9&name=M42')!
    expect([t.name, t.pa, t.frame]).toEqual(['M42', 12.5, { id: 'photo', label: 'Your photo', w: 2.8, h: 1.9, circular: false }])
    expect(t.ra! * 15).toBeCloseTo(83.82208, 5)
    expect(refit(t, () => [])).toBe(t)
    expect(subjectOf(t, [])?.name).toBe('M42')
  })
  it('ignores addresses that make no sense', () => {
    for (const q of ['', '?frame=1', '?frame=1&ra=400&dec=0&w=1&h=1', '?frame=1&ra=1&dec=0&w=0&h=1', '?frame=1&ra=&dec=0&w=1&h=1', '?ra=1&dec=0&w=1&h=1']) expect(photoFrame(q)).toBeNull()
  })
})

describe('clearing My list', () => {
  it('empties the list and hands everything back for an undo', () => {
    const saved = ['M31', 'M42'].map((id) => cleanTarget({ id, name: id, ra: 5, dec: 10, note: `about ${id}`, shots: [{ filter: 'L', sec: 120, count: 30 }] })!)
    saved.forEach(saveTarget)
    const removed = clearTargets()
    expect(removed).toEqual(saved)
    expect(clearTargets()).toEqual([])
    setTargets(removed)
    expect(clearTargets()).toEqual(saved)
  })
})
