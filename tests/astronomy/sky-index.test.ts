import { describe, expect, it } from 'vitest'
import {
  ASTERISMS,
  CONSTELLATION_FACTS,
  asterismsIn,
  brightestIn,
  figureSpan,
  lensFor,
  mosaicFor,
  npfSeconds,
  starFacts,
  starWikiTitles,
  temperatureFromBV,
} from '@/lib/astronomy/sky-index'
import { wikiMustMatch, wikiTitlesFor } from '@/lib/astronomy/wiki'
import { normalise } from '@/components/sky-planner/SkySearch'

describe('star facts', () => {
  it('names Betelgeuse with its catalogue designations', () => {
    const f = starFacts(27989)!
    expect(f.display).toBe('Betelgeuse')
    expect(f.bayer).toBe('α Orionis')
    expect(f.flamsteed).toBe('58 Orionis')
    expect(f.hd).toBe(39801)
    expect(f.con).toBe('Ori')
  })
  it('ranks Sirius brightest', () => {
    expect(starFacts(32349)!.brightnessRank).toBe(1)
  })
  it('tries the Bayer redirect first for Wikipedia', () => {
    expect(starWikiTitles(27989)[0]).toBe('Alpha Orionis')
    expect(wikiTitlesFor('star:27989')).toContain('Betelgeuse')
    expect(wikiTitlesFor('star:abc')).toEqual([])
    expect(wikiTitlesFor('con:Ori')).toEqual(['Orion (constellation)', 'Orion'])
    expect(wikiTitlesFor('con:Xyz')).toEqual([])
    expect(wikiMustMatch('star:1')!.test('Betelgeuse is a red supergiant star')).toBe(true)
    expect(wikiMustMatch('con:Ori')!.test('A Doctor Who audio drama')).toBe(false)
  })
  it('estimates temperature from B–V like the Sun and Vega', () => {
    // Sun B–V ≈ 0.65 → ≈ 5,800 K; Vega B–V ≈ 0.0 → ≈ 10,000 K (Ballesteros 2012)
    expect(temperatureFromBV(0.65)).toBeGreaterThan(5600)
    expect(temperatureFromBV(0.65)).toBeLessThan(6000)
    expect(temperatureFromBV(0)).toBeGreaterThan(9500)
    expect(temperatureFromBV(0)).toBeLessThan(10500)
  })
})

describe('constellations', () => {
  it('has all 88 with IAU areas that add up to the whole sky', () => {
    expect(CONSTELLATION_FACTS.size).toBe(88)
    const total = [...CONSTELLATION_FACTS.values()].reduce((a, c) => a + c.area, 0)
    expect(Math.abs(total - 41253)).toBeLessThan(60)
    // IAU: Hydra 1303 sq deg (largest), Crux 68 (smallest)
    expect(CONSTELLATION_FACTS.get('Hya')!.areaRank).toBe(1)
    expect(Math.abs(CONSTELLATION_FACTS.get('Hya')!.area - 1303)).toBeLessThanOrEqual(2)
    expect(CONSTELLATION_FACTS.get('Cru')!.areaRank).toBe(88)
    expect(Math.abs(CONSTELLATION_FACTS.get('Ori')!.area - 594)).toBeLessThanOrEqual(2)
  })
  it('lists the brightest stars and the patterns inside', () => {
    expect(brightestIn('Ori', 2).map((s) => s.display)).toEqual(['Rigel', 'Betelgeuse'])
    expect(asterismsIn('UMa').map((a) => a.name)).toContain('Big Dipper')
    expect(ASTERISMS.find((a) => a.name === "Orion's Belt")!.cons).toEqual(['Ori'])
  })
  it('measures the Orion figure at a plausible size', () => {
    const s = figureSpan(CONSTELLATION_FACTS.get('Ori')!.lines)
    expect(s.w).toBeGreaterThan(15)
    expect(s.w).toBeLessThan(35)
    expect(s.h).toBeGreaterThan(20)
    expect(s.h).toBeLessThan(40)
  })
})

describe('photo maths', () => {
  it('fits a 20° figure on full frame at ≈ 62 mm or wider', () => {
    // 22° needed (10% margin) across the 24 mm side: 12 / tan(11°) = 61.7 mm
    const f = lensFor({ w: 20, h: 20 }, 36, 24)
    expect(f.maxFocalMm).toBeCloseTo(61.7, 0)
    expect(lensFor({ w: 180, h: 90 }, 36, 24).fisheye).toBe(true)
  })
  it('counts mosaic panels with 15% overlap', () => {
    expect(mosaicFor({ w: 1, h: 1 }, 2, 1.5)).toEqual([1, 1])
    expect(mosaicFor({ w: 3, h: 2 }, 1, 1)).toEqual([4, 3])
  })
  it('applies the NPF rule', () => {
    expect(npfSeconds(2.8, 5.9, 24, 0)).toBeCloseTo(11.46, 1)
    expect(npfSeconds(2.8, 5.9, 24, 60)).toBeCloseTo(22.9, 1)
  })
})

describe('search', () => {
  it('normalises Greek letters and accents', () => {
    expect(normalise('α¹ Centauri')).toBe('alpha centauri')
    expect(normalise('Algiedi Prima')).toBe('algiedi prima')
    expect(normalise('Acamar · θ Eri')).toBe('acamar theta eri')
  })
})
