'use client'
// "At the telescope": what you need outside, for the selected target and the clock.
import { useEffect, useMemo, useState } from 'react'
import type { Observer } from 'astronomy-engine'
import type { Horizon } from '@/lib/astronomy/horizon'
import { SOLAR_SYSTEM } from '@/lib/astronomy/catalog'
import { bodyAltAz, moonInfo, nightWindow } from '@/lib/astronomy/ephemeris'
import { solarView } from '@/lib/astronomy/framing'
import { placeForNight } from '@/lib/astronomy/bodies-tonight'
import type { SmallBody } from '@/lib/astronomy/small-bodies'
import type { PlannedSlot } from '@/lib/astronomy/night-companion'
import { planNight } from '@/lib/astronomy/night-plan'
import { useFeature, useVisibleTabs } from '@/lib/sky-planner/features'
import { wantHours } from '@/lib/sky-planner/session'
import type { NightPlanDoc } from '@/lib/sky-planner/target-list'
import { formatDate, formatTime, wallTimeIn, zonedToUtc } from '@/lib/astronomy/time'
import type { Hardware } from '@/lib/astronomy/types'
import { Choice, FeatureSheet } from './FeatureSheet'
import { FindByHand } from './FindByHand'
import { FocusStars } from './FocusStars'
import { NightCompanion } from './NightCompanion'
import { PathBar, PathFooter, usePath } from './PlanPath'
import { PolarScope } from './PolarScope'
import { stepAfter, stepBefore } from '@/lib/sky-planner/plan-path'

/** A position in the sky, J2000 hours and degrees. */
export interface SkyPlace {
  name: string
  ra: number
  dec: number
}
export type TelescopeTab = 'night' | 'polar' | 'focus' | 'find'
/** In the order they are needed outside. */
export const TELESCOPE_TABS = [
  { key: 'polar', feature: 'polar-align', label: 'Polar alignment' },
  { key: 'focus', feature: 'focus-star', label: 'Focus star' },
  { key: 'find', feature: 'find-by-hand', label: 'Find by hand' },
  { key: 'night', feature: 'night-companion', label: 'Tonight live' },
] as const

export function useNow(everyMs: number): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), everyMs)
    return () => window.clearInterval(t)
  }, [everyMs])
  return now
}

/** Local noon that starts the night going on now, until an hour after its sunrise; then the coming night's. */
export function liveNoon(now: Date, tz: string, obs: Observer): Date {
  const today = zonedToUtc({ ...wallTimeIn(now, tz), hour: 12, minute: 0 }, tz)
  if (now >= today) return today
  const last = new Date(today.getTime() - 86400000)
  const { sunrise, darkEnd } = nightWindow(last, obs)
  return (sunrise ?? darkEnd).getTime() + 3600000 > now.getTime() ? last : today
}

export function TelescopeSheet({ target, obs, horizon, viewingTime, tz, hardware, list, bodies, onShow, onClose }: { target: { id: string; name: string; ra?: number; dec?: number } | null; obs: Observer; /** the visitor's own horizon */ horizon?: Horizon | null; viewingTime: Date; tz: string; hardware: Hardware; /** My list, fitted to the present gear */ list: NightPlanDoc; /** orbits, when the list holds a comet or asteroid */ bodies: readonly SmallBody[] | undefined; onShow: (ra: number, dec: number) => void; onClose: () => void }) {
  const tabs = useVisibleTabs(TELESCOPE_TABS)
  const path = usePath()
  const [picked, setTab] = useState<TelescopeTab | null>(null)
  const now = useNow(1000)
  // By day "now" shows a sky nobody can use, so start with the planned time.
  const [mode, setMode] = useState<'now' | 'plan'>(() => (bodyAltAz('Sun', new Date(), obs).alt < -4 ? 'now' : 'plan'))
  const live = mode === 'now'
  const tick = Math.floor(now.getTime() / 10000) * 10000
  const time = useMemo(() => (live ? new Date(tick) : viewingTime), [live, tick, viewingTime])
  const place = useMemo<SkyPlace | null>(() => {
    if (!target) return null
    const body = SOLAR_SYSTEM.find((s) => s.id === target.id)
    if (body) {
      const v = solarView(body.body, time, obs)
      return { name: body.body === 'Moon' ? 'the Moon' : target.name, ra: v.ra, dec: v.dec }
    }
    return target.ra != null && target.dec != null ? { name: target.name, ra: target.ra, dec: target.dec } : null
  }, [target, time, obs])
  // The countdown always follows the real night, whatever time is being planned.
  const sunUp = bodyAltAz('Sun', time, obs).alt > -5
  const minute = Math.floor(now.getTime() / 60000) * 60000
  const tonight = useMemo(() => {
    const noon = liveNoon(new Date(minute), tz, obs)
    return { noon, window: nightWindow(noon, obs), moon: moonInfo(new Date(minute), obs, noon) }
  }, [minute, tz, obs])
  // Times from My list, worked out for the real night even while another one is being planned.
  const listOn = useFeature('my-list')
  const nightKey = tonight.noon.getTime()
  const slots = useMemo<PlannedSlot[]>(() => {
    if (!listOn || !list.targets.length) return []
    const night = nightWindow(new Date(nightKey), obs)
    const plan = planNight(placeForNight(list.targets, bodies, night, obs, '').map((t) => ({ uid: t.uid, id: t.id, ra: t.ra, dec: t.dec, wantHours: wantHours(t, list.settings) })), night, obs, { ...list.settings, horizon })
    return plan.order.flatMap((uid) => {
      const row = plan.rows.find((r) => r.uid === uid)
      const t = list.targets.find((x) => x.uid === uid)
      return row?.start && row.end && t ? [{ name: t.name, start: row.start, end: row.end, flip: row.flip ? row.transit : null }] : []
    })
  }, [list, bodies, listOn, nightKey, obs, horizon])
  // Before the first target starts, begin with setting up the mount; once one is running, with the countdown.
  const [running] = useState(() => slots.some((s) => !!s.start && !!s.end && s.start <= now && now < s.end))
  const tab = (tabs.find((t) => t.key === (picked ?? (running || !path ? 'night' : tabs[0]?.key))) ?? tabs[0])?.key
  if (!tab) return null
  const at = tabs.findIndex((t) => t.key === tab)
  const before = path && stepBefore(path.steps, 'telescope')
  const after = path && stepAfter(path.steps, 'telescope')
  const footer = path && (
    <PathFooter
      back={at > 0 ? { label: tabs[at - 1].label, onClick: () => setTab(tabs[at - 1].key) } : before ? { label: before.label, onClick: () => path.go(before.id) } : null}
      next={at < tabs.length - 1 ? { label: tabs[at + 1].label, onClick: () => setTab(tabs[at + 1].key) } : after ? { label: after.next, onClick: () => path.go(after.id) } : null}
    />
  )
  return (
    <FeatureSheet title="At the telescope" subtitle={target ? `For ${place?.name ?? target.name} and your place` : 'For your place'} tabs={tabs} tab={tab} onTab={setTab} path={path && <PathBar current="telescope" />} footer={footer} onClose={onClose}>
      {tab !== 'night' && (
        <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <Choice label="Time" value={mode} onChange={setMode} options={[['now', 'Right now'], ['plan', 'Planned time']]} />
          <span className="sp-num text-[12.5px] text-[var(--sp-text-2)]">
            {formatDate(time, tz)} · {formatTime(time, tz)}
          </span>
        </div>
      )}
      {(tab === 'focus' || tab === 'find') && sunUp && <p className="mb-4 text-[13px] text-pretty text-[var(--sp-text-2)]">The Sun is up or barely down at this time, so the stars don’t show yet.</p>}
      {tab === 'night' && <NightCompanion now={now} {...tonight} slots={slots} obs={obs} imaging={hardware.mode === 'imaging'} tz={tz} hasPlan={slots.length > 0} listOn={listOn} />}
      {tab === 'polar' && <PolarScope time={time} obs={obs} />}
      {tab === 'focus' && <FocusStars horizon={horizon} place={place} time={time} obs={obs} hardware={hardware} onShow={onShow} />}
      {tab === 'find' && <FindByHand place={place} time={time} live={live} obs={obs} />}
    </FeatureSheet>
  )
}
