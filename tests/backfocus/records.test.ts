import { describe, expect, it } from 'vitest'
import { signed } from '@/lib/backfocus/records'

describe('signed', () => {
  it('always shows the direction, except at zero', () => {
    expect([signed(0.681), signed(-0.681), signed(0), signed(-0.001)]).toEqual(['+0.68', '−0.68', '0.00', '0.00'])
  })
})
