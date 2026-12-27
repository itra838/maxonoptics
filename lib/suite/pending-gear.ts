'use client'
// Gear on its way from the store to Sky Explorer. It waits here until the visitor says yes or no there.
import type { Hardware, PlannerProfile } from '@/lib/astronomy/types'
import { deviceStore } from '@/lib/sky-planner/device-store'
import { parseProfile } from '@/lib/sky-planner/profile-store'

/** The planner's own checks decide what counts as usable gear. */
const parse = (raw: unknown): Hardware | null => {
  const p: PlannerProfile | null = raw ? parseProfile(JSON.stringify({ version: 1, location: { label: 'x', lat: 0, lon: 0, timezone: 'UTC', bortle: 4, bortleSource: 'user' }, hardware: raw, viewingTime: null })) : null
  return p?.hardware ?? null
}
export const pendingGear = deviceStore<Hardware | null>('maxonoptics.gearForExplorer.v1', parse, null)
