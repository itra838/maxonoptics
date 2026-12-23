import { describe, expect, it } from 'vitest'
import { advise, headline, hoursText, requiredLabel, temp, toC, toF } from '@/lib/power-check/advice'
import { DEFAULT_STATE, evaluate, type PowerState } from '@/lib/power-check/state'

const at = (p: Partial<PowerState>) => {
  const s = { ...DEFAULT_STATE, ...p }
  return { s, e: evaluate(s) }
}
const codes = (p: Partial<PowerState>) => {
  const { s, e } = at(p)
  return advise(s, e).map((a) => a.code)
}

describe('advice', () => {
  it('converts temperatures and keeps whole °F', () => {
    expect(temp(-5)).toBe('23 °F (−5 °C)')
    for (let f = -22; f <= 113; f++) expect(toF(toC(f))).toBe(f)
  })
  it('never rounds a runtime up', () => {
    expect(hoursText(1.79)).toBe('1.7')
    expect(hoursText(2)).toBe('2.0')
  })
  it('states the shortfall, the cover, and the missing answer', () => {
    const say = (p: Partial<PowerState>) => {
      const { s, e } = at(p)
      return headline(s, e)
    }
    expect(say({})).toMatch(/^It stops 6\.3 h/)
    expect(say({ capacity: 2000, unit: 'Wh' })).toMatch(/covers the night/)
    expect(say({ tempC: -25 })).toMatch(/no honest runtime/)
    expect(say({ rig: [] })).toMatch(/Add something/)
  })
  it('the suggested label really covers the night', () => {
    const { s, e } = at({})
    const mAh = Number(/or ([\d,]+) mAh/.exec(requiredLabel(s, e.required!))![1].replace(/,/g, ''))
    expect(evaluate({ ...s, capacity: mAh }).outcome!.covers).toBe(true)
  })
  it('raises each check when it applies', () => {
    expect(codes({})).toEqual(['output-ask', 'biggest'])
    expect(codes({ outputA: 3 })).toContain('output')
    expect(codes({ outputA: 10 })).not.toContain('output')
    expect(codes({ capacity: 50, unit: 'Wh' })).toContain('rate')
    expect(codes({ rig: [{ uid: 'a', item: 'dew-guide', dutyPct: 100 }] })).toContain('shutoff')
    const agm = { chemistry: 'lead' as const, capacity: 35, unit: 'Ah' as const, volts: 12, tempC: -15 }
    expect(codes(agm)).not.toContain('freeze')
    expect(codes({ ...agm, reservePct: 20 })).toContain('freeze')
  })
})
