'use client'
// The Sun by day, comets and bright asteroids, and satellites, for this place and gear.
import { useMemo, useState } from 'react'
import type { Observer } from 'astronomy-engine'
import type { Horizon } from '@/lib/astronomy/horizon'
import { SOLAR_SYSTEM } from '@/lib/astronomy/catalog'
import type { NightWindow } from '@/lib/astronomy/ephemeris'
import { solarView } from '@/lib/astronomy/framing'
import type { OpticsReadout } from '@/lib/astronomy/optics'
import { useVisibleTabs } from '@/lib/sky-planner/features'
import type { Hardware } from '@/lib/astronomy/types'
import { FeatureSheet } from './FeatureSheet'
import { SatelliteCard } from './SatelliteCard'
import { SatelliteTrails } from './SatelliteTrails'
import { SmallBodies } from './SmallBodies'
import { SunDay } from './SunDay'
import { useSmallBodies } from './use-small-bodies'
import { useNow, type SkyPlace } from './TelescopeSheet'

export type SolarTab = 'comets' | 'sun' | 'satellites'
export const SOLAR_TABS = [
  { key: 'comets', feature: 'comets', label: 'Comets and asteroids' },
  { key: 'sun', feature: 'sun', label: 'The Sun by day' },
  { key: 'satellites', feature: 'satellites', label: 'Satellite trails' },
] as const

export function SolarSystemSheet({ target, obs, horizon, window: w, viewingTime, optics, hardware, tz, initialTab = 'comets', initialBody, onFrame, onShow, onClose }: { target: { id: string; name: string; ra?: number; dec?: number } | null; obs: Observer; horizon?: Horizon | null; window: NightWindow; viewingTime: Date; optics: OpticsReadout; hardware: Hardware; tz: string; initialTab?: SolarTab; /** what was tapped or searched: "comet:…", "asteroid:…" or "sat:…" */ initialBody?: string | null; onFrame: (id: string) => void; onShow: (ra: number, dec: number) => void; onClose: () => void }) {
  const tabs = useVisibleTabs(SOLAR_TABS)
  const [picked, setTab] = useState<SolarTab>(initialTab)
  const tab = (tabs.find((t) => t.key === picked) ?? tabs[0])?.key
  const now = useNow(30000)
  const data = useSmallBodies(tab === 'comets')
  const place = useMemo<SkyPlace | null>(() => {
    if (!target) return null
    const body = SOLAR_SYSTEM.find((s) => s.id === target.id)
    if (body) {
      const v = solarView(body.body, viewingTime, obs)
      return { name: body.body === 'Moon' ? 'the Moon' : target.name, ra: v.ra, dec: v.dec }
    }
    return target.ra != null && target.dec != null ? { name: target.name, ra: target.ra, dec: target.dec } : null
  }, [target, viewingTime, obs])
  if (!tab) return null
  return (
    <FeatureSheet title="Sun, comets and satellites" subtitle="What moves through your sky" tabs={tabs} tab={tab} onTab={setTab} onClose={onClose}>
      {tab === 'comets' && <SmallBodies horizon={horizon} initial={initialBody} data={data} window={w} obs={obs} optics={optics} tz={tz} onFrame={onFrame} onShow={onShow} />}
      {tab === 'sun' && <SunDay now={now} obs={obs} optics={optics} hardware={hardware} tz={tz} />}
      {tab === 'satellites' && initialBody?.startsWith('sat:') && <SatelliteCard id={initialBody} time={viewingTime} now={now} obs={obs} horizon={horizon} tz={tz} />}
      {tab === 'satellites' && <SatelliteTrails place={place} window={w} obs={obs} optics={optics} tz={tz} />}
    </FeatureSheet>
  )
}
