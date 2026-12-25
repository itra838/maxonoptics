import { describe, expect, it } from 'vitest'
import { followView, offsetOf } from '@/lib/sky-planner/follow'

describe('the sky view follows the target', () => {
  it('turns by as much as the target moves', () => {
    const off = offsetOf({ alt: 32, az: 180 }, { alt: 40, az: 170 })
    expect(off).toEqual({ alt: -8, az: 10 })
    expect(followView({ alt: 32, az: 180 }, off, { alt: 45, az: 200 })).toEqual({ alt: 37, az: 210 })
  })
  it('takes the short way past north', () => {
    const off = offsetOf({ alt: 30, az: 355 }, { alt: 30, az: 358 })
    expect(off.az).toBe(-3)
    expect(followView({ alt: 30, az: 355 }, off, { alt: 30, az: 5 })!.az).toBe(362)
  })
  it('waits while the target is below the horizon', () => {
    expect(followView({ alt: 5, az: 270 }, { alt: 0, az: 0 }, { alt: -3, az: 280 })).toBeNull()
  })
})
