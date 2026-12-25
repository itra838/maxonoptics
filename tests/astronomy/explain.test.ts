import { describe, expect, it } from 'vitest'
import { computeOptics } from '@/lib/astronomy/optics'
import type { Hardware } from '@/lib/astronomy/types'
import { frameTerms, pixelScaleText, smallTargetTip, targetTerms } from '@/lib/sky-planner/explain'

const rig = (focalLengthMm: number, mode: Hardware['mode'] = 'imaging') =>
  computeOptics({ mode, label: '', apertureMm: 200, focalLengthMm, eyepieceFocalMm: 25, eyepieceAfovDeg: 52, pixelUm: 3.76, sensorWidthPx: 3008, sensorHeightPx: 3008 } as Hardware, 6)

describe('explanations', () => {
  const o = rig(800)
  if (o.kind !== 'imaging') throw new Error('imaging expected')
  it('never sends a faint small target to a Barlow, but does for a double star', () => {
    expect(smallTargetTip(o, 'galaxy')).toContain('doesn’t help here')
    expect(smallTargetTip(o, 'double-star')).toContain('a Barlow or a longer telescope can split them')
  })
  it('says why there is no Barlow choice, and only where the choice is missing', () => {
    const names = (planet: boolean) => frameTerms({ optics: o, scope: true, planet, deepSky: !planet, circular: false, surface: false }).map(([k]) => k)
    expect(names(false)).toContain('Why no Barlow here')
    expect(names(true)).not.toContain('Why no Barlow here')
  })
  it('advises on the pixel scale the way the sampling label says', () => {
    const long = rig(2800), short = rig(135)
    if (long.kind !== 'imaging' || short.kind !== 'imaging') throw new Error('imaging expected')
    expect([long.sampling, short.sampling]).toEqual(['oversampled', 'undersampled'])
    expect(pixelScaleText(long)).toContain('binning')
    expect(pixelScaleText(short)).toContain('drizzle')
  })
  it('keeps camera words away from people who look by eye', () => {
    const text = JSON.stringify([...targetTerms(rig(1200, 'visual')), ...frameTerms({ optics: rig(1200, 'visual'), scope: true, planet: false, deepSky: true, circular: true, surface: true })])
    expect(text).not.toMatch(/pixel|photo|sensor|exposure/i)
  })
})
