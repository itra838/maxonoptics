'use client'
// Which parts of Sky Explorer a visitor wants to see. Every optional part has one line here and asks
// useFeature(id) before it draws its button, panel or map layer. Hidden parts keep their saved data.
// The choice is remembered on this device; only what was hidden is stored, so new parts start visible.
import { useSyncExternalStore } from 'react'

export type FeatureGroup = 'Tonight' | 'Planning' | 'Framing' | 'Sky map' | 'Photography' | 'At the telescope' | 'Sun, planets and visitors'

export interface FeatureInfo {
  id: string
  group: FeatureGroup
  /** what the visitor sees in the list */
  label: string
  /** one short line: what it is for */
  hint: string
}

export const FEATURES: readonly FeatureInfo[] = [
  { id: 'plan-path', group: 'Planning', label: 'Planning steps', hint: 'The bar that leads from a target to the telescope, and the next button in each window' },
  { id: 'my-list', group: 'Planning', label: 'My list', hint: 'Save targets and plan the whole night' },
  { id: 'target-filters', group: 'Planning', label: 'More filters and sorting', hint: 'By catalogue, size, hours up, Moon distance and your frame' },
  { id: 'best-time', group: 'Planning', label: 'Best time tonight', hint: 'A chart with the Moon, the forecast and your light pollution counted in' },
  { id: 'my-horizon', group: 'Planning', label: 'My horizon', hint: 'Draw your trees and roofs, or load a horizon file' },
  { id: 'projects', group: 'Planning', label: 'Projects', hint: 'Count the hours per filter over several nights' },
  { id: 'nights', group: 'Planning', label: 'Next 30 nights and best months', hint: 'When a target is well placed later on' },
  { id: 'layers', group: 'Sky map', label: 'Map layers', hint: 'Constellation borders, grids and names on the sky' },
  { id: 'simulator', group: 'Sky map', label: 'Sky simulator', hint: 'Try a darker site, another Moon or clearer air' },
  { id: 'mosaic', group: 'Framing', label: 'Mosaics', hint: 'Several panels for targets bigger than the frame' },
  { id: 'moon-sun-mosaic', group: 'Framing', label: 'Moon and Sun mosaics', hint: 'How many pictures cover the whole disk, and in what order' },
  { id: 'color-blur', group: 'Framing', label: 'Planet color blur', hint: 'How much the air smears a planet, and when a corrector pays off' },
  { id: 'planet-video', group: 'Framing', label: 'Planet video plan', hint: 'Clip length, number of clips and file size' },
  { id: 'exposure', group: 'Photography', label: 'How long to expose', hint: 'Photo length, camera setting and total hours for your sky' },
  { id: 'conditions', group: 'Tonight', label: 'Hour by hour forecast', hint: 'Cloud and seeing for every hour of the night' },
  { id: 'help', group: 'Tonight', label: 'What would help tonight', hint: 'Tips and products that suit the target and your setup' },
  { id: 'gusts-rain', group: 'Tonight', label: 'Go or no-go', hint: 'Wind gusts, rain and one clear answer for the night' },
  { id: 'night-companion', group: 'At the telescope', label: 'Tonight live', hint: 'A countdown to the next target, flip and dawn' },
  { id: 'polar-align', group: 'At the telescope', label: 'Polar alignment', hint: 'Where Polaris or Sigma Octantis sits in your polar scope' },
  { id: 'focus-star', group: 'At the telescope', label: 'Focus star', hint: 'A bright, well placed star near your target' },
  { id: 'find-by-hand', group: 'At the telescope', label: 'Find by hand', hint: 'Live height and direction, and a hop from star to star' },
  { id: 'camera-angle', group: 'At the telescope', label: 'Turn the camera', hint: 'How far to turn it to match the planned angle' },
  { id: 'comets', group: 'Sun, planets and visitors', label: 'Comets and asteroids', hint: 'What is bright enough for your gear tonight' },
  { id: 'sun', group: 'Sun, planets and visitors', label: 'The Sun by day', hint: 'Size, height, best hours and filter safety' },
  { id: 'satellites', group: 'Sun, planets and visitors', label: 'Satellite trails', hint: 'How likely a trail is, hour by hour' },
]

/** What stays with "Just the basics": the sky, the targets, framing, the list and tonight's forecast. */
export const SIMPLE: ReadonlySet<string> = new Set(['plan-path', 'my-list', 'conditions', 'gusts-rain'])

const KEY = 'maxon.skyPlanner.hidden.v1'
const NONE: ReadonlySet<string> = new Set()
const listeners = new Set<() => void>()
let cacheRaw: string | null | undefined
let cacheVal = NONE
let memoryRaw: string | null = null

export function parseHidden(raw: string | null): ReadonlySet<string> {
  try {
    const list: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(list) ? new Set(list.filter((x): x is string => typeof x === 'string').slice(0, 200)) : NONE
  } catch {
    return NONE
  }
}
function snapshot(): ReadonlySet<string> {
  let raw: string | null = null
  try {
    raw = window.localStorage.getItem(KEY)
  } catch {}
  raw ??= memoryRaw
  if (raw !== cacheRaw) {
    cacheRaw = raw
    cacheVal = parseHidden(raw)
  }
  return cacheVal
}
function subscribe(cb: () => void) {
  listeners.add(cb)
  window.addEventListener('storage', cb)
  return () => {
    listeners.delete(cb)
    window.removeEventListener('storage', cb)
  }
}

export const useHiddenFeatures = () => useSyncExternalStore(subscribe, snapshot, () => NONE)
/** The tabs a visitor still wants, for sheets where every tab is its own part. */
export const useVisibleTabs = <T extends { feature: string }>(tabs: readonly T[]): T[] => {
  const hidden = useHiddenFeatures()
  return tabs.filter((t) => !hidden.has(t.feature))
}
/** True unless the visitor hid this part. */
export const useFeature = (id: string) => !useHiddenFeatures().has(id)

export function setHiddenFeatures(ids: Iterable<string>) {
  const raw = JSON.stringify([...ids])
  memoryRaw = raw
  try {
    window.localStorage.setItem(KEY, raw)
  } catch {}
  for (const l of listeners) l()
}
