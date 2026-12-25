import { describe, expect, it } from 'vitest'
import saved from '@/data/astronomy/small-bodies.json'
import { cometLook, comaKm, roomForTail, tailKm, tailText, type CometLook } from '@/lib/astronomy/comet-look'
import { makeObserver } from '@/lib/astronomy/ephemeris'
import { smallBodyAt, type SmallBody } from '@/lib/astronomy/small-bodies'

const OBS = makeObserver(50, 10)
const comet = (n: string) => saved.bodies.find((b) => b.name.startsWith(n)) as SmallBody

describe('how a comet is drawn', () => {
  it('comes within a factor of three of what observers measured', () => {
    // Published by the VdS comet section and ALPO for late 2026: glow and tail in arcminutes.
    for (const [name, day, glow, tail] of [['C/2026 A2', '2026-10-15', 1.5, null], ['C/2026 A2', '2026-11-03', null, 3], ['C/2024 T5', '2026-11-05', 0.8, 6], ['C/2024 J3', '2026-09-28', 1.2, 5], ['C/2024 R4', '2026-10-30', 0.7, null], ['235P', '2026-04-15', 0.9, 6]] as const) {
      const c = cometLook(comet(name), new Date(`${day}T20:00Z`), OBS)
      if (glow) expect(Math.abs(Math.log((c.coma * 60) / glow)), `${name} glow ${c.coma * 60}`).toBeLessThan(Math.log(3))
      if (tail) expect(Math.abs(Math.log((c.tail * 60) / tail)), `${name} tail ${c.tail * 60}`).toBeLessThan(Math.log(3))
    }
  })
  it('points the tail away from the Sun', () => {
    // Observers saw the tail of C/2026 A2 at 50 to 60° in November 2026.
    const c = cometLook(comet('C/2026 A2'), new Date('2026-11-15T20:00Z'), OBS)
    expect(Math.abs(c.tailPa - 55)).toBeLessThan(25)
    const at = smallBodyAt(comet('C/2026 A2'), new Date('2026-11-15T20:00Z'), OBS)
    expect(c.path[0][0]).toBeCloseTo(at.ra * 15, 6)
    expect(c.path[0][1]).toBeCloseTo(at.dec, 6)
  })
  it('gives usable numbers for every comet on the list, all year', () => {
    for (const b of saved.bodies.filter((x) => x.kind === 'comet') as SmallBody[])
      for (let d = 0; d < 365; d += 30) {
        const c = cometLook(b, new Date(Date.UTC(2026, 11, 25 + d)), OBS)
        for (const v of [c.coma, c.tail, c.tailPa, ...c.path.flat()]) expect(Number.isFinite(v), b.name).toBe(true)
        expect(c.coma).toBeGreaterThan(0)
        expect(c.coma).toBeLessThan(3)
      }
  })
  it('grows with brightness and keeps bright comets to the published formula', () => {
    expect(comaKm(5, 1) / 1e3).toBeCloseTo(10 ** (-0.0825 - 0.35 + 3.25) * 0.99 * 0.9, 3)
    expect(tailKm(4, 1)).toBeGreaterThan(tailKm(8, 1))
    expect(tailKm(4, 1)).toBeGreaterThan(1e7)
  })
  it('knows when the tail runs out of the frame', () => {
    const c = { coma: 0.1, tail: 0.8, tailPa: 90, path: [] } as CometLook
    const f = { w: 2, h: 1, circular: false }
    expect(roomForTail(c, f, 0)).toBeCloseTo(1)
    expect(roomForTail(c, f, 90)).toBeCloseTo(0.5)
    expect(tailText(c)).toBe('about 48′ long, toward east (90°)')
    expect(tailText({ ...c, tail: 0.02 })).toMatch(/behind the glow/)
  })
})
