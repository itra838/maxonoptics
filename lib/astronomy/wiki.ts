// Maps planner target ids to English Wikipedia article titles (redirects resolve the rest).
import { DEEP_SKY, SOLAR_SYSTEM } from './catalog'

const SOLAR_TITLES: Record<string, string> = {
  moon: 'Moon',
  mercury: 'Mercury (planet)',
  venus: 'Venus',
  mars: 'Mars',
  jupiter: 'Jupiter',
  saturn: 'Saturn',
  uranus: 'Uranus',
  neptune: 'Neptune',
}

/** Candidate Wikipedia titles for a known target id, best first; empty for unknown ids (so the API is not an open proxy). */
export function wikiTitlesFor(id: string): string[] {
  if (SOLAR_TITLES[id] && SOLAR_SYSTEM.some((s) => s.id === id)) return [SOLAR_TITLES[id]]
  const o = DEEP_SKY.find((d) => d.id === id)
  if (!o) return []
  const m = /^M(\d+)$/.exec(o.id)
  if (m) return [`Messier ${m[1]}`]
  if (o.id === 'Mizar') return ['Mizar and Alcor']
  return o.name !== o.id ? [o.name, o.id] : [o.id]
}
