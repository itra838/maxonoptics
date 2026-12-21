import { describe, expect, it } from 'vitest'
import { analyzeTrain } from '@/lib/astronomy/backfocus'
import { resolveTrain, starterState } from '@/lib/backfocus/catalog'
import { bibtex, citation, forumReceipt, ledger, signed } from '@/lib/backfocus/records'

const url = 'https://example.test/tools/backfocus?v=1&c=x'
const setup = (edit?: (s: ReturnType<typeof starterState>) => void) => {
  const s = starterState('color')
  edit?.(s)
  const train = resolveTrain(s)
  return { state: s, train, analysis: analyzeTrain(train) }
}

describe('signed', () => {
  it('always shows the direction, except at zero', () => {
    expect([signed(0.681), signed(-0.681), signed(0), signed(-0.001)]).toEqual(['+0.68', '−0.68', '0.00', '0.00'])
  })
})

describe('forumReceipt', () => {
  it.each(['markdown', 'plain'] as const)('carries rig, difference, brackets, caveats and link as %s', (format) => {
    const { train, analysis } = setup()
    const r = forumReceipt(train, analysis, url, format)
    for (const p of train.parts) expect(r).toContain(p.name.replace(/"/g, '"'))
    expect(r).toContain('−0.68 mm')
    expect(r).toContain('55.68')
    for (const o of ['−1.00', '−0.50', '−0.25', '+0.25', '+0.50', '+1.00']) expect(r).toContain(o)
    expect(r).toContain('[UNVERIFIED]')
    expect(r).toContain(url)
  })
  it('keeps hand-entered names on one line and out of the Markdown', () => {
    const { train, analysis } = setup((s) => {
      s.slots[0] = { ...s.slots[0], name: 'evil\n# heading | [x](http://bad.test)' }
    })
    const r = forumReceipt(train, analysis, url, 'markdown')
    expect(r).not.toMatch(/^# heading/m)
    expect(r).not.toContain('[x](http://bad.test)')
  })
  it('states an unknown difference instead of a number', () => {
    const { train, analysis } = setup((s) => {
      s.slots[1] = { ...s.slots[1], item: 'custom', specMm: undefined }
    })
    expect(forumReceipt(train, analysis, url, 'plain')).toContain('unknown')
  })
})

describe('citation', () => {
  it('names the tool, revision, date and link', () => {
    const c = citation(url, '2026-12-21')
    expect(c).toContain('MaxonOptics')
    expect(c).toContain(url)
    expect(c).toContain('2026-12-21')
  })
  it('writes balanced BibTeX with escaped specials', () => {
    const { analysis } = setup()
    const b = bibtex(analysis, url, '2026-12-21')
    expect(b).toMatch(/^@misc\{maxonoptics_backfocus,/)
    expect(b).toContain('Backfocus \\& Optical-Train Reference')
    expect(b).toContain('urldate')
    expect(b.split('{').length).toBe(b.split('}').length)
  })
})

describe('ledger', () => {
  it('separates verified from unverified figures', () => {
    const { train, analysis } = setup()
    const l = ledger(train, analysis)
    expect(l.find((x) => x.claim.includes('Filter Drawer'))?.verified).toBe(true)
    expect(l.find((x) => x.claim.includes('refractive index'))?.verified).toBe(false)
    expect(l.some((x) => !x.verified)).toBe(true)
  })
  it('marks a part verified once it has been measured', () => {
    const { train, analysis } = setup((s) => {
      s.slots[2].measuredMm = 17.48
    })
    const cam = ledger(train, analysis).find((x) => x.claim.startsWith(train.parts[2].name))
    expect(cam).toMatchObject({ verified: true })
    expect(cam?.basis).toContain('17.48')
  })
})
