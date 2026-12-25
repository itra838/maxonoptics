import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { FEATURES, parseHidden, SIMPLE } from '@/lib/sky-planner/features'

describe('parts a visitor can hide', () => {
  it('are each asked for somewhere, so hiding one really hides something', () => {
    const code = readdirSync('components/sky-planner').map((f) => readFileSync(`components/sky-planner/${f}`, 'utf8')).join('\n')
    for (const f of FEATURES) expect(code, f.id).toMatch(new RegExp(`(useFeature|shows)\\(['"]${f.id}['"]\\)|feature: '${f.id}'`))
    const asked = [...code.matchAll(/(?:(?:useFeature|shows)\(|feature: )['"]([\w-]+)['"]/g)].map((m) => m[1])
    for (const id of asked) expect(FEATURES.map((f) => f.id)).toContain(id)
  })
  it('have their own ids, and the basics are among them', () => {
    expect(new Set(FEATURES.map((f) => f.id)).size).toBe(FEATURES.length)
    for (const id of SIMPLE) expect(FEATURES.map((f) => f.id)).toContain(id)
  })
  it('survive broken storage', () => {
    expect(parseHidden('{oops').size).toBe(0)
    expect([...parseHidden('["layers",3]')]).toEqual(['layers'])
  })
})
