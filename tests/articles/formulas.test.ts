import { describe, expect, it } from 'vitest'
import * as f from '@/lib/articles/formulas'

describe('article formulas reproduce the numbers printed in the papers', () => {
  it('Krisciunas & Schaefer 1991, table 2 (Moon at zenith angle 60 degrees)', () => {
    // Target on the arc through the zenith, so its own zenith angle follows from the separation.
    const table: Record<number, number[]> = { 30: [2.87, 2.22, 1.93, 2.16], 60: [2.13, 1.54, 1.3, 1.49], 90: [1.35, 0.88, 0.71, 0.85], 120: [0.58, 0.34, 0.26, 0.32] }
    for (const [phaseAngle, row] of Object.entries(table)) {
      [30, 60, 90, 120].forEach((separation, i) => {
        const got = f.moonlight({ phaseAngle: Number(phaseAngle), separation, moonZenith: 60, targetZenith: Math.abs(60 - separation), darkSky: 21.587 })
        expect(Math.abs(got - row[i]), `phase ${phaseAngle}, ${separation} degrees: ${got}`).toBeLessThan(0.03)
      })
    }
  })
  it('Racine et al. 1991: 0.40 arcseconds at one degree, layers add by 5/3', () => {
    expect(f.mirrorSeeing(1)).toBeCloseTo(0.4, 5)
    expect(f.mirrorSeeing(-3)).toBe(0)
    expect(f.combineSeeing(1, 1)).toBeCloseTo(2 ** 0.6, 5)
  })
  it('Racine 1996: seeing sets the width of a big telescope, optics the width of a small one', () => {
    expect(f.starWidth(8, 1)).toBeCloseTo(1, 1)
    expect(f.starWidth(0.05, 0.01)).toBeCloseTo(1.03 * 500e-9 / 0.05 * f.ARCSEC, 1)
    expect(f.starWidth(0.3, 2, { short: true })).toBeLessThan(f.starWidth(0.3, 2))
  })
  it('Smith et al. 2009 quoting Fried 1978: 1 in 9, 1 in 50, 1 in 3800', () => {
    expect(1 / f.luckyChance(5)).toBeCloseTo(9, 0)
    expect(1 / f.luckyChance(6) / 50).toBeCloseTo(1, 1)
    expect(1 / f.luckyChance(8) / 3800).toBeCloseTo(1, 1)
  })
  it('Chroma: hydrogen-alpha shift of a filter by focal ratio', () => {
    for (const [ratio, shift, angle] of [[5, -0.32, 5.7], [4, -0.62, 7.1], [3, -1.1, 9.5], [2.5, -1.57, 11.3], [2, -2.35, 14]]) {
      expect(f.coneAngle(ratio)).toBeCloseTo(angle, 1)
      if (ratio !== 5) expect(Math.abs(f.filterShift(ratio) - shift), `f/${ratio}: ${f.filterShift(ratio)}`).toBeLessThan(0.08)
    }
  })
  it('Filippenko 1982, table I', () => {
    const alt = (airmass: number) => (Math.asin(1 / airmass) * 180) / Math.PI
    for (const [airmass, spread] of [[1.1, 0.75], [1.3, 1.37], [1.5, 1.84], [2, 2.85], [3, 4.66]]) expect(Math.abs(f.dispersion(alt(airmass), 350, 650, f.MOUNTAIN) - spread)).toBeLessThan(0.05)
    for (const [airmass, spread] of [[1.5, 1.31], [2, 2.02], [3, 3.31]]) expect(Math.abs(f.dispersion(alt(airmass), 400, 700, f.MOUNTAIN) - spread)).toBeLessThan(0.05)
  })
  it('an unobstructed aperture has the standard contrast curve, and an obstruction moves contrast from coarse to fine detail', () => {
    expect(f.obstructedMtf(0, 0)).toBeCloseTo(1, 6)
    expect(f.obstructedMtf(0.5, 0)).toBeCloseTo(0.391, 3)
    expect(f.obstructedMtf(0.3, 0.33)).toBeLessThan(f.obstructedMtf(0.3, 0))
    expect(f.obstructedMtf(0.85, 0.33)).toBeGreaterThan(f.obstructedMtf(0.85, 0))
  })
  it('geometry', () => {
    expect(f.exitPupil(200, 100)).toBe(2)
    expect(f.surfaceBrightness(9)).toBe(1)
    expect(f.pixelScale(3.76, 400)).toBeCloseTo(1.94, 2)
    expect(f.scatterShare(1)).toBeLessThan(0.001)
    expect(f.flicker(0.2, 1, 90)).toBeCloseTo(0.0139, 3)
  })

  it('exposure: ten times read noise squared gives 95%, and gain halves the room every 6 dB', () => {
    expect(f.swampShare(10)).toBeCloseTo(0.953, 3)
    expect(f.swampTime(10, 1.5, 1)).toBeCloseTo(22.5, 6)
    expect(f.fullWellAt(40000, 200)).toBeCloseTo(4000, 6)
    expect(f.darkCurrent(0.01, 0, 12)).toBeCloseTo(0.04, 6)
  })
  it('glass, coma and flexure', () => {
    expect(f.glassShift(3)).toBeCloseTo(1.02, 2)
    expect(2 * f.comaFreeRadius(5)).toBeCloseTo(2.78, 2)
    expect(f.flexAngle(6, 250)).toBeCloseTo(4.95, 2)
    expect(f.guidedWidth(2.5, 0.5)).toBeCloseTo(2.76, 2)
  })
  it('mounts: drift speed, polar alignment and field rotation', () => {
    expect(f.errorSlope(20, 288)).toBeCloseTo(0.436, 3)
    expect(f.polarDrift(5)).toBeCloseTo(1.31, 2)
    expect(f.polarSmear(5, 5, 15, 0)).toBeCloseTo(0.48, 2)
    expect(f.fieldTurn(40, 180, 60)).toBeCloseTo(0.384, 3)
    expect(f.fieldTurn(40, 90, 45)).toBeCloseTo(0, 6)
    expect(f.refraction(90)).toBeCloseTo(0, 1)
    expect(f.refraction(0)).toBeCloseTo(34.5, 0)
  })
  it('a load tips the stand when its center of gravity passes the line between two feet', () => {
    expect(f.tipLoad(10, 50, 20)).toBe(Infinity)
    const load = f.tipLoad(10, 50, 35)
    expect((load * 35) / (load + 10)).toBeCloseTo(25, 6)
  })
  it('power and dew', () => {
    expect(f.voltsLost(18, 5, 5)).toBeCloseTo(1.045, 3)
    expect(f.dewPoint(10, 80)).toBe(6)
  })
  it('etalons: half light at half width, and a second one closes the leak', () => {
    expect(f.etalon(0, 0.7)).toBe(1)
    expect(f.etalon(0.35, 0.7)).toBeCloseTo(0.5, 6)
    expect(f.etalonTilt(1)).toBeCloseTo(1, 2)
    expect(f.etalonLeak(0.7)).toBeCloseTo(0.38, 1)
    expect(f.etalonLeak(0.7, 2)).toBeCloseTo(0.094, 2)
  })
})
