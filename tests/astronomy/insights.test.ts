import { describe, expect, it } from 'vitest'
import { bestEveningMonth, imagingDifficulty, rarity } from '@/lib/astronomy/insights'

describe('insights', () => {
  it('puts best evening months in the right season', () => {
    expect(bestEveningMonth(5.6)).toMatch(/January|February/) // Orion
    expect(bestEveningMonth(17.4)).toMatch(/July|August/) // Sagittarius region
    expect(bestEveningMonth(0.7)).toMatch(/October|November/) // Andromeda
  })

  it('grades imaging difficulty by surface brightness and size', () => {
    const moon = imagingDifficulty({ id: 'moon', type: 'moon', mag: -12, sizeArcmin: [31, 31] })
    const m42 = imagingDifficulty({ id: 'M42', type: 'emission', mag: 4, sizeArcmin: [85, 60] })
    const faint = imagingDifficulty({ id: 'M101', type: 'galaxy', mag: 7.9, sizeArcmin: [29, 27] })
    expect(moon.level).toBe(1)
    expect(m42.level).toBeLessThan(faint.level)
    expect(faint.level).toBeGreaterThanOrEqual(3)
  })

  it('grades rarity from latitude', () => {
    const polaris = rarity({ id: 'x', type: 'open-cluster', mag: 6, ra: 2, dec: 75 }, 40)
    const southern = rarity({ id: 'y', type: 'globular', mag: 4, ra: 13.4, dec: -47.5 }, 40)
    const seasonal = rarity({ id: 'z', type: 'galaxy', mag: 4, ra: 0.7, dec: 41 }, 0)
    expect(polaris.label).toBe('Year-round')
    expect(southern.level).toBeGreaterThanOrEqual(4)
    expect(seasonal.label).toBe('Seasonal')
  })
})
