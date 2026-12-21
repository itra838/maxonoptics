import { describe, expect, it } from 'vitest'
import { CONSTELLATIONS, STARS } from '@/lib/astronomy/star-catalog'

describe('star catalogue', () => {
  it('holds the naked-eye sky sorted by brightness, Sirius first', () => {
    expect(STARS.length).toBeGreaterThan(5000)
    expect(STARS[0].name).toBe('Sirius')
    for (let i = 1; i < STARS.length; i++) expect(STARS[i].mag).toBeGreaterThanOrEqual(STARS[i - 1].mag)
  })

  it('attaches proper names at the right positions and colours', () => {
    const betel = STARS.find((s) => s.name === 'Betelgeuse')
    const rigel = STARS.find((s) => s.name === 'Rigel')
    expect(betel?.ra).toBeCloseTo(5.919, 1)
    expect(betel!.bv).toBeGreaterThan(1.3) // red supergiant
    expect(rigel!.bv).toBeLessThan(0.1) // blue supergiant
    expect(STARS.filter((s) => s.name).length).toBeGreaterThan(90)
  })

  it('covers every IAU constellation with line figures', () => {
    const ids = new Set(CONSTELLATIONS.map((c) => c.id))
    expect(ids.size).toBeGreaterThanOrEqual(88)
    const ori = CONSTELLATIONS.find((c) => c.id === 'Ori')!
    expect(ori.name).toBe('Orion')
    // Orion's belt star Alnilam (5.60h, −1.20°) is a vertex of the figure.
    const hasBelt = ori.lines.some((l) => l.some(([ra, dec]) => Math.abs(ra - 5.6036) < 0.01 && Math.abs(dec + 1.202) < 0.05))
    expect(hasBelt).toBe(true)
  })
})
