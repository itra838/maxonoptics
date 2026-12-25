import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { DEEP_SKY } from '@/lib/astronomy/catalog'
import type { NgcObject } from '@/lib/astronomy/openngc'
import { buildNgc, buildStatic, searchSky, withNames, type Entry } from '@/lib/astronomy/sky-search'

let all: Entry[]
beforeAll(() => {
  const { rows } = JSON.parse(readFileSync('public/data/openngc.json', 'utf8')) as { rows: [string, NgcObject['kind'], number, number, number | null, number, number, number, string, number, string, string][] }
  const list = rows.map(([name, kind, ra, dec, mag, maj, min, pa, con, surfBr, common, other]) => ({ name, kind, ra, dec, mag, maj, min, pa, con, surfBr, common: common ? common.split('|') : [], other: other ? other.split('|') : [] }))
  const { entries, also } = buildNgc(list)
  all = [...withNames(buildStatic(), also), ...entries]
})
const first = (q: string) => searchSky(all, q)[0]?.id

describe('sky search', () => {
  it('puts the object whose exact designation was typed first', () => {
    // Albireo and Mizar are named stars too, and those come first.
    for (const d of DEEP_SKY.filter((d) => d.type !== 'double-star')) expect(first(d.id), d.id).toBe(d.id)
    expect(first('m 1')).toBe('M1')
    expect(first('Messier 1')).toBe('M1')
    expect(first('IC 434')).toBe('IC 434')
    expect(first('ngc7331')).toBe('ngc:NGC 7331')
  })
  it('finds curated targets by their other catalogue numbers', () => {
    expect(first('NGC 1952')).toBe('M1')
    expect(first('NGC 224')).toBe('M31')
  })
  it('finds every catalogue object by its own number', () => {
    const wrong = all.filter((e) => e.id.startsWith('ngc:')).filter((_, i) => i % 97 === 0).filter((e) => first(e.id.slice(4)) !== e.id)
    expect(wrong.map((e) => e.id)).toEqual([])
  })
})
