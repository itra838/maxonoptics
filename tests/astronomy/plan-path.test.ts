import { describe, expect, it } from 'vitest'
import { hasPhotoStep, planSteps, stepAfter, stepBefore } from '@/lib/sky-planner/plan-path'
import { SIMPLE } from '@/lib/sky-planner/features'

const all = () => true
const ids = (o: Parameters<typeof planSteps>[0]) => planSteps(o).map((s) => s.id)

describe('the planning steps', () => {
  it('run from the target to the morning after', () => {
    expect(ids({ photos: true, telescope: true, shows: all })).toEqual(['target', 'frame', 'time', 'photos', 'list', 'telescope', 'after'])
  })
  it('close up around hidden parts', () => {
    const steps = planSteps({ photos: false, telescope: false, shows: (id) => SIMPLE.has(id) })
    expect(steps.map((s) => s.id)).toEqual(['target', 'frame', 'time', 'list'])
    expect(stepAfter(steps, 'time')?.id).toBe('list')
    expect(stepBefore(steps, 'list')?.id).toBe('time')
    expect(stepAfter(steps, 'list')).toBeNull()
    expect(stepBefore(steps, 'target')).toBeNull()
  })
  it('ask about photos only when there is something to photograph with, and to say', () => {
    const nebula = { kind: 'dso', type: 'emission', body: null } as const
    const saturn = { kind: 'solar', type: 'planet', body: 'Saturn' } as const
    expect(hasPhotoStep(nebula, { mode: 'imaging' }, all)).toBe(true)
    expect(hasPhotoStep(nebula, { mode: 'visual' }, all)).toBe(false)
    expect(hasPhotoStep(nebula, { mode: 'imaging' }, (id) => id !== 'exposure')).toBe(false)
    expect(hasPhotoStep({ ...nebula, type: 'double-star' }, { mode: 'imaging' }, all)).toBe(false)
    expect(hasPhotoStep(saturn, { mode: 'imaging' }, (id) => id === 'color-blur')).toBe(true)
    expect(hasPhotoStep({ kind: 'con', type: null, body: null }, { mode: 'imaging' }, all)).toBe(false)
  })
})
