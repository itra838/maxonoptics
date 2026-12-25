'use client'
// "At the telescope": what you need outside, for the selected target and the clock.
import { useEffect, useMemo, useState } from 'react'
import type { Observer } from 'astronomy-engine'
import type { Horizon } from '@/lib/astronomy/horizon'
import { SOLAR_SYSTEM } from '@/lib/astronomy/catalog'
import { bodyAltAz, moonInfo, nightWindow, type NightWindow } from '@/lib/astronomy/ephemeris'
import { solarView } from '@/lib/astronomy/framing'
import { placeForNight } from '@/lib/astronomy/bodies-tonight'
import type { SmallBody } from '@/lib/astronomy/small-bodies'
import type { PlannedSlot } from '@/lib/astronomy/night-companion'
import { gearKind, type GearKind } from '@/lib/sky-planner/gear-kind'
import { planList } from '@/lib/sky-planner/plan-list'
import { useFeature, useVisibleTabs } from '@/lib/sky-planner/features'
import type { NightPlanDoc } from '@/lib/sky-planner/target-list'
import { formatDate, formatTime, inText, wallTimeIn, zonedToUtc } from '@/lib/astronomy/time'
import type { Hardware } from '@/lib/astronomy/types'
import { Choice, FeatureSheet } from './FeatureSheet'
import { FindByHand } from './FindByHand'
import { FocusStars } from './FocusStars'
import { NightCompanion } from './NightCompanion'
import { PathBar, PathFooter, usePath } from './PlanPath'
import { PolarScope } from './PolarScope'
import { outsideLabel, stepAfter, stepBefore } from '@/lib/sky-planner/plan-path'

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
/** What this gear needs outside: no polar alignment for a Dobsonian, no focus star without a telescope. */
const NEEDS: Record<TelescopeTab, (g: GearKind) => boolean> = { polar: (g) => g.equatorial, focus: (g) => !g.eyes && !g.smart, find: (g) => !g.smart, night: () => true }
export function useTelescopeTabs(hardware: Hardware) {
  return useVisibleTabs(TELESCOPE_TABS).filter((t) => NEEDS[t.key](gearKind(hardware)))
}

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

export function TelescopeSheet({ target, obs, horizon, viewingTime, window: night, cloudyIn, sqm, tz, hardware, list, bodies, onShow, onClose }: { target: { id: string; name: string; ra?: number; dec?: number } | null; obs: Observer; /** the visitor's own horizon */ horizon?: Horizon | null; viewingTime: Date; /** the night being planned */ window: NightWindow; /** the hours a forecast rules out in a night, or null */ cloudyIn: (w: NightWindow) => ((t: Date) => boolean) | null; /** sky overhead without the Moon, mag per square arcsecond */ sqm: number; tz: string; hardware: Hardware; /** My list, fitted to the present gear */ list: NightPlanDoc; /** orbits, when the list holds a comet or asteroid */ bodies: readonly SmallBody[] | undefined; onShow: (ra: number, dec: number) => void; onClose: () => void }) {
  const tabs = useTelescopeTabs(hardware)
  const gear = useMemo(() => gearKind(hardware), [hardware])
  const path = usePath()
  const [picked, setTab] = useState<TelescopeTab | null>(null)
  const now = useNow(1000)
  // By day, or while planning another night, "now" shows a sky that is no use, so start with the planned time.
  const [mode, setMode] = useState<'now' | 'plan'>(() => (bodyAltAz('Sun', new Date(), obs).alt < -4 && Math.abs(night.darkStart.getTime() - nightWindow(liveNoon(new Date(), tz, obs), obs).darkStart.getTime()) < 12 * 3600000 ? 'now' : 'plan'))
  const live = mode === 'now'
  const tick = Math.floor(now.getTime() / 10000) * 10000
  // The planned time is when the target gets its turn in My list, or else when it is best placed that night.
  const planned = useMemo<{ t: Date; listed: boolean }>(() => {
    if (!target) return { t: viewingTime, listed: false }
    const around = { window: night, obs, horizon, cloudy: cloudyIn(night), flips: gear.camera && gear.equatorial, sqm }
    const uid = list.targets.find((t) => t.id === target.id)?.uid
    const own = uid && planList(placeForNight(list.targets, bodies, night, obs, ''), list.settings, around).rows.find((r) => r.uid === uid)?.start
    if (own) return { t: own, listed: true }
    const alone = { uid: 'x', id: target.id, name: target.name, type: null, ra: target.ra ?? null, dec: target.dec ?? null, mag: null, size: null, pa: 0, frame: null, mosaic: null, shots: [], note: '' }
    return { t: planList([alone], list.settings, around).rows[0]?.start ?? viewingTime, listed: false }
  }, [target, viewingTime, night, obs, horizon, cloudyIn, sqm, gear, list, bodies])
  const time = useMemo(() => (live ? new Date(tick) : planned.t), [live, tick, planned])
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
    const real = nightWindow(new Date(nightKey), obs)
    const plan = planList(placeForNight(list.targets, bodies, real, obs, ''), list.settings, { window: real, obs, horizon, cloudy: cloudyIn(real), flips: gear.camera && gear.equatorial, sqm })
    return plan.order.flatMap((uid) => {
      const row = plan.rows.find((r) => r.uid === uid)
      const t = list.targets.find((x) => x.uid === uid)
      return row?.start && row.end && t ? [{ name: t.name, start: row.start, end: row.end, flip: row.flip ? row.transit : null }] : []
    })
  }, [list, bodies, listOn, nightKey, obs, horizon, cloudyIn, sqm, gear])
  const otherNight = Math.abs(night.darkStart.getTime() - tonight.window.darkStart.getTime()) > 12 * 3600000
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
    <FeatureSheet title={outsideLabel(hardware)} subtitle={target ? `For ${inText(place?.name ?? target.name)} and your place` : 'For your place'} tabs={tabs} tab={tab} onTab={setTab} path={path && <PathBar current="telescope" />} footer={footer} onClose={onClose}>
      {tab !== 'night' && (
        <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <Choice label="Time" value={mode} onChange={setMode} options={[['now', 'Right now'], ['plan', 'Planned time']]} />
          <span className="sp-num text-[12.5px] text-[var(--sp-text-2)]">
            {formatDate(time, tz)} · {formatTime(time, tz)}{!live && target ? (planned.listed ? `, when ${inText(place?.name ?? target.name)} starts in My list` : '') : ''}
          </span>
        </div>
      )}
      {(tab === 'focus' || tab === 'find') && sunUp && <p className="mb-4 text-[13px] text-pretty text-[var(--sp-text-2)]">The Sun is up or barely down at this time, so the stars don’t show yet.</p>}
      {tab === 'night' && otherNight && <p className="mb-4 text-[13px] text-pretty text-[var(--sp-text-2)]">You are planning {formatDate(night.darkStart, tz)}. This page always runs with the real clock, so it shows {formatDate(tonight.window.darkStart, tz)}.</p>}
      {tab === 'night' && <NightCompanion now={now} {...tonight} slots={slots} obs={obs} imaging={gear.camera && !gear.smart} telescope={hardware.mode !== 'naked-eye'} tz={tz} hasPlan={slots.length > 0} listOn={listOn} />}
      {tab === 'polar' && <PolarScope time={time} obs={obs} />}
      {tab === 'focus' && <FocusStars horizon={horizon} place={place} time={time} obs={obs} hardware={hardware} onShow={onShow} />}
      {tab === 'find' && <FindByHand place={place} time={time} live={live} obs={obs} />}
    </FeatureSheet>
  )
}
