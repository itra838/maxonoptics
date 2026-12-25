// The order of planning a night: every big part of Sky Explorer is one step on this path, so the next
// one is always one press away. Parts the visitor hid drop out, and the steps around them close up.
import type { PlanSubject } from '@/lib/astronomy/plan-subject'
import type { Hardware } from '@/lib/astronomy/types'

export type StepId = 'target' | 'frame' | 'time' | 'photos' | 'list' | 'telescope' | 'after'
/** The steps that live in the framing window. */
export type PlannerStep = Extract<StepId, 'frame' | 'time' | 'photos'>

export interface PlanStep {
  id: StepId
  label: string
  /** what pressing "next" to it promises */
  next: string
}

export const PLAN_STEPS: readonly PlanStep[] = [
  { id: 'target', label: 'Target', next: 'Another target' },
  { id: 'frame', label: 'Frame', next: 'Frame it' },
  { id: 'time', label: 'Time', next: 'Best time' },
  { id: 'photos', label: 'Photos', next: 'Plan the photos' },
  { id: 'list', label: 'My list', next: 'See the whole night' },
  { id: 'telescope', label: 'At the telescope', next: 'At the telescope' },
  { id: 'after', label: 'Afterwards', next: 'Afterwards' },
]

export const isPlannerStep = (id: StepId): id is PlannerStep => id === 'frame' || id === 'time' || id === 'photos'

/** Whether there is anything to say about photos of this target with this gear and these parts showing. */
export function hasPhotoStep(s: Pick<PlanSubject, 'kind' | 'type' | 'body'> | null, h: Pick<Hardware, 'mode'>, shows: (id: string) => boolean): boolean {
  if (h.mode !== 'imaging') return false
  if (s?.body) return shows('planet-video') || shows('color-blur')
  return shows('exposure') && (!s || (s.kind === 'dso' && s.type !== 'double-star'))
}

/** What the outdoor step is called: people without a telescope are not at one. */
export const outsideLabel = (h: Pick<Hardware, 'mode'>): string => (h.mode === 'naked-eye' ? 'Outside' : 'At the telescope')

export function planSteps({ photos, telescope, shows, outside = 'At the telescope' }: { photos: boolean; /** any tab of "At the telescope" is showing */ telescope: boolean; shows: (id: string) => boolean; outside?: string }): PlanStep[] {
  const on: Record<StepId, boolean> = { target: true, frame: true, time: true, photos, list: shows('my-list'), telescope, after: shows('projects') }
  return PLAN_STEPS.filter((s) => on[s.id]).map((s) => (s.id === 'telescope' ? { ...s, label: outside, next: outside } : s))
}

export const stepAfter = (steps: readonly PlanStep[], id: StepId): PlanStep | null => steps[steps.findIndex((s) => s.id === id) + 1] ?? null
export const stepBefore = (steps: readonly PlanStep[], id: StepId): PlanStep | null => steps[steps.findIndex((s) => s.id === id) - 1] ?? null
