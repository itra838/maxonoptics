'use client'
// What moves through the sky besides the Moon and planets: the Sun, comets, bright asteroids and satellites,
// placed for the viewing time. Loaded after the page, once per visit, and never for parts a visitor hid.
import { useEffect, useMemo, useState } from 'react'
import type { Observer } from 'astronomy-engine'
import { loadSatellites, ORBIT_DAYS, parseOrbits, type Orbit, type SatelliteFinder } from '@/lib/astronomy/satellites'
import { smallVisitors, sunVisitor, type Visitor } from '@/lib/astronomy/visitors'
import { useFeature } from '@/lib/sky-planner/features'
import type { MapLayers } from '@/lib/sky-planner/map-layers'
import { useSmallBodies } from './use-small-bodies'

let orbits: Promise<Orbit[]> | null = null
/** Today's orbits, asked for once per visit; a failure can be tried again. */
export function askOrbits(): Promise<Orbit[]> {
  orbits ??= fetch('/api/satellites')
    .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
    .then(parseOrbits)
    .catch((e: unknown) => {
      orbits = null
      throw e
    })
  return orbits
}

let finder: Promise<SatelliteFinder> | null = null
function askSatellites(): Promise<SatelliteFinder> {
  finder ??= askOrbits()
    .then(loadSatellites)
    .catch((e: unknown) => {
      finder = null
      throw e
    })
  return finder
}

const DAY = 86400000

export function useVisitors(time: Date, obs: Observer, reach: number, layers: Pick<MapLayers, 'wanderers' | 'satellites'>): Visitor[] {
  const comets = useFeature('comets') && layers.wanderers
  const sun = useFeature('sun') && layers.wanderers
  const satellites = useFeature('satellites') && layers.satellites
  // The page's own sky comes first; these can follow a moment later.
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const t = window.setTimeout(() => setReady(true), 1500)
    return () => window.clearTimeout(t)
  }, [])
  const data = useSmallBodies(ready && comets)
  const [sats, setSats] = useState<SatelliteFinder | null>(null)
  const t = time.getTime()
  // Orbits only hold for a few days either side of today.
  const [now] = useState(() => Date.now())
  const near = Math.abs(t - now) < ORBIT_DAYS * DAY
  const wantSats = ready && satellites && near
  useEffect(() => {
    if (!wantSats || sats) return
    let stale = false
    askSatellites().then(
      (f) => {
        if (!stale) setSats(() => f)
      },
      () => {},
    )
    return () => {
      stale = true
    }
  }, [wantSats, sats])
  return useMemo(() => {
    const at = new Date(t)
    return [...(sun ? [sunVisitor(at, obs)] : []), ...(comets && data ? smallVisitors(data.bodies, at, obs, reach) : []), ...(satellites && near && sats ? sats(at, obs) : [])]
  }, [t, obs, reach, sun, comets, satellites, data, sats, near])
}
