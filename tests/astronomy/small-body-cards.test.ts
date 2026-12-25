import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import comets from '@/data/astronomy/comet-photos.json'
import saved from '@/data/astronomy/small-bodies.json'
import { aboutBody, bodyDifficulty, bodyRarity, yearsPerOrbit } from '@/lib/astronomy/about-body'
import { bodyId } from '@/lib/astronomy/bodies-tonight'
import { arcsec, asteroidLook, cometPhoto } from '@/lib/astronomy/small-body-photos'
import type { SmallBody } from '@/lib/astronomy/small-bodies'
import { wikiMustMatch, wikiTitlesFor } from '@/lib/astronomy/wiki'

const all = saved.bodies as SmallBody[]
const named = (n: string) => all.find((b) => b.name.includes(n))!
const NOW = new Date('2026-12-25T20:00Z')

describe('pictures of comets and asteroids', () => {
  it('has a size for every asteroid on the list, and a file and a credit for every picture', () => {
    const rocks = all.filter((b) => b.kind === 'asteroid').map((b) => asteroidLook(b))
    expect(rocks.every((r) => r && r.km > 20)).toBe(true)
    for (const r of rocks) if (r!.src) expect(existsSync(`public${r!.src}`) && !!r!.credit, r!.src).toBe(true)
    expect(rocks.filter((r) => r!.src).length).toBeGreaterThan(rocks.length * 0.95)
  })
  it('has both files and a date for every comet photo', () => {
    expect(Object.keys(comets).length).toBeGreaterThan(8)
    for (const name of Object.keys(comets)) {
      const p = cometPhoto({ name } as SmallBody)!
      expect(existsSync(`public${p.src}`) && existsSync(`public${p.sky}`), name).toBe(true)
      expect(p.date).toMatch(/^202\d-\d\d-\d\d$/)
      expect(p.earth).toBeGreaterThan(0.1)
    }
    expect(cometPhoto({ name: 'C/2030 A1 (Nobody)' } as SmallBody)).toBeNull()
  })
  it('gives Ceres its known size in the sky', () => {
    expect(arcsec(939, 1.66)).toBeCloseTo(0.78, 2)
  })
})

describe('the description card', () => {
  it('says what it is and when it comes back', () => {
    expect(yearsPerOrbit(named('4 Vesta'))).toBeCloseTo(3.63, 1)
    expect(aboutBody(named('4 Vesta'), NOW, asteroidLook(named('4 Vesta')))).toMatch(/^Vesta is an asteroid about 523 km across, the 4th on the official list\. It circles the Sun once every 3\.6 years/)
    expect(aboutBody(named('1 Ceres'), NOW)).toMatch(/dwarf planet/)
    expect(aboutBody(named('2024 T5'), NOW)).toMatch(/found in 2024\. It will be closest to the Sun on May \d+, 2027/)
    expect(aboutBody(named('161P'), NOW)).toMatch(/161st comet known to come back.*returns about every 2\d years/)
    expect(bodyRarity(named('2024 T5')).level).toBe(5)
    expect(bodyDifficulty(named('2024 T5'), 6).level).toBe(1)
  })
  it('asks Wikipedia only for things on the list', () => {
    for (const b of all) expect(wikiTitlesFor(bodyId(b)).length, b.name).toBeGreaterThan(0)
    expect(wikiTitlesFor('comet:161P/Hartley-IRAS')).toContain('161P/Hartley–IRAS')
    expect(wikiTitlesFor('comet:Main Page')).toEqual([])
    expect(wikiTitlesFor('asteroid:../x')).toEqual([])
    expect(wikiTitlesFor('sat:25544')).toEqual(['International Space Station'])
    expect(wikiTitlesFor('sat:1')).toEqual([])
    expect(wikiMustMatch('asteroid:16 Psyche')!.test('Psyche is a character in myth')).toBe(false)
  })
})
