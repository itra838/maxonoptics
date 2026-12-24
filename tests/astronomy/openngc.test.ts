import { describe, expect, it } from 'vitest'
import { DEEP_SKY } from '@/lib/astronomy/catalog'
import { ngcTargets, type NgcObject } from '@/lib/astronomy/openngc'
import { bestOf } from '@/lib/astronomy/scoring'
import { wikiTitlesFor } from '@/lib/astronomy/wiki'

const obj = (o: Partial<NgcObject>): NgcObject => ({ name: 'NGC 1', kind: 'galaxy', ra: 1, dec: 1, mag: 12, maj: 2, min: 1, pa: 30, con: 'Peg', surfBr: null, common: [], other: [], ...o })

describe('OpenNGC targets', () => {
  it('drops curated duplicates and names Messier objects', () => {
    const list = [obj({ name: 'NGC 224', other: ['M 31'] }), obj({ name: 'NGC 1039', kind: 'open-cluster', other: ['M 34'] }), obj({ name: 'NGC 7331' })]
    const t = ngcTargets(list, DEEP_SKY.map((d) => d.id))
    expect(t.map((x) => x.id)).toEqual(['ngc:NGC 1039', 'ngc:NGC 7331'])
    expect(t[0].name).toBe('M34')
    expect(t[0].showpiece).toBe(true)
    expect(t[1].pa).toBe(30)
  })
  it('flags missing magnitudes', () => {
    const [t] = ngcTargets([obj({ name: 'NGC 9', mag: null })], [])
    expect(t.magKnown).toBe(false)
  })
  it('keeps Tonight’s best to showpieces, with few minor extras', () => {
    const cur = Array.from({ length: 40 }, (_, i) => ({ source: undefined, mag: 5, ra: i, dec: 0 }))
    const ext = Array.from({ length: 40 }, (_, i) => ({ source: 'ngc' as const, mag: 7, magKnown: true, ra: i + 0.5, dec: 40 }))
    const best = bestOf([...ext.slice(0, 20), ...cur], 30)
    expect(best).toHaveLength(30)
    expect(best.filter((x) => x.source === 'ngc')).toHaveLength(5)
  })
  it('looks up NGC, IC, Barnard and Caldwell articles, nothing else', () => {
    expect(wikiTitlesFor('ngc:NGC 7331')).toEqual(['NGC 7331'])
    expect(wikiTitlesFor('ngc:B 33')).toEqual(['Barnard 33'])
    expect(wikiTitlesFor('ngc:Taylor Swift')).toEqual([])
  })
})
