import { existsSync, readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SPEC_KEY, specKey } from '@/lib/suite/spec-sheet'
import { SUITE_TOOLS, suiteTool } from '@/lib/suite/tools'

describe('Sky Explorer spec sheet', () => {
  const file = `public${suiteTool('sky-planner').specSheet}`
  it('has a PDF that matches the tool as it is now', async () => {
    const known = JSON.parse(readFileSync(SPEC_KEY, 'utf8'))
    expect(known.key, 'run: npx tsx scripts/build-spec-sheet.tsx').toBe(await specKey())
    expect(existsSync(file)).toBe(true)
    expect(statSync(file).size).toBe(known.bytes)
  })
  it('keeps the cards on /tools short', () => {
    for (const t of SUITE_TOOLS) expect(t.description.length, t.slug).toBeLessThanOrEqual(280)
  })
})
