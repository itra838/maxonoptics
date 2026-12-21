'use client'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Eye, Layers, MapPin, Pencil, SlidersHorizontal, Telescope } from 'lucide-react'
import { defaultViewingTime, makeObserver } from '@/lib/astronomy/ephemeris'
import { evaluateGearRules } from '@/lib/astronomy/gear-rules'
import type { ScoredTarget } from '@/lib/astronomy/scoring'
import { formatDate, formatTime, tonightNoon } from '@/lib/astronomy/time'
import type { PlannerProfile, SkyVariables } from '@/lib/astronomy/types'
import type { SkyConditionsPayload } from '@/lib/astronomy/weather'
import { buildSkyModel } from '@/lib/sky-planner/sky-model'
import { ConditionsStrip } from './ConditionsStrip'
import { GearPanel } from './GearPanel'
import { SkyView, type SkyViewHandle } from './SkyView'
import { TargetDetail } from './TargetDetail'
import { TargetsPanel } from './TargetsPanel'
import { VariablesDrawer } from './VariablesDrawer'

const STEP = 10 * 60000

const LG = '(min-width: 1024px)'
function useIsDesktop(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(LG)
      m.addEventListener('change', cb)
      return () => m.removeEventListener('change', cb)
    },
    () => window.matchMedia(LG).matches,
    () => true,
  )
}

export function Dashboard({ profile, night, onToggleNight, onEdit }: { profile: PlannerProfile; night: boolean; onToggleNight: () => void; onEdit: () => void }) {
  const { location, hardware } = profile
  const tz = location.timezone
  const [now] = useState(() => Date.now())
  const baseTime = useMemo(() => {
    if (profile.viewingTime) return new Date(profile.viewingTime)
    return defaultViewingTime(tonightNoon(new Date(now), tz), makeObserver(location.lat, location.lon))
  }, [profile.viewingTime, now, tz, location.lat, location.lon])

  const [scrub, setScrub] = useState<{ base: number; t: number } | null>(null)
  const viewingTime = useMemo(() => (scrub && scrub.base === baseTime.getTime() ? new Date(scrub.t) : baseTime), [scrub, baseTime])

  const [cond, setCond] = useState<{ key: string; data: SkyConditionsPayload | null } | null>(null)
  const condKey = `${location.lat.toFixed(2)},${location.lon.toFixed(2)}`
  useEffect(() => {
    const ctrl = new AbortController()
    fetch(`/api/sky-conditions?lat=${location.lat}&lon=${location.lon}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? (r.json() as Promise<SkyConditionsPayload>) : null))
      .then((data) => setCond({ key: condKey, data }))
      .catch((e: unknown) => {
        if (!(e instanceof DOMException && e.name === 'AbortError')) setCond({ key: condKey, data: null })
      })
    return () => ctrl.abort()
  }, [condKey, location.lat, location.lon])
  const conditions = cond?.key === condKey ? cond.data : null
  const loading = cond?.key !== condKey

  const [overrides, setOverrides] = useState<Partial<SkyVariables>>({})
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [figures, setFigures] = useState(true)
  const [drawer, setDrawer] = useState(false)
  const skyRef = useRef<SkyViewHandle>(null)
  const desktop = useIsDesktop()

  const model = useMemo(
    () => buildSkyModel({ profile, conditions, viewingTime, overrides, selectedId, showFigures: figures }),
    [profile, conditions, viewingTime, overrides, selectedId, figures],
  )
  // Default selection: tonight's best deep-sky target that is up, from the live (un-simulated) sky,
  // so moving simulator sliders never swaps the selection under the user.
  const noSelection = selectedId === null
  const defaultId = useMemo(() => {
    if (!noSelection) return null
    const live = buildSkyModel({ profile, conditions, viewingTime: baseTime, overrides: {}, selectedId: null, showFigures: false })
    const up = live.targets.filter((t) => t.altNow > 15)
    return (up.find((t) => t.type !== 'moon' && t.type !== 'planet') ?? up[0] ?? live.targets[0])?.id ?? null
  }, [noSelection, profile, conditions, baseTime])
  const effectiveId = selectedId ?? defaultId
  const selected = model.targets.find((t) => t.id === effectiveId) ?? null
  const scene = useMemo(() => (selectedId ? model.scene : { ...model.scene, selectedId: effectiveId }), [model.scene, selectedId, effectiveId])

  const hits = evaluateGearRules({
    bortle: model.effectiveBortle,
    moonIllumination: model.moon.illumination,
    moonUp: model.moon.alt > 0,
    dewSpread: model.dew.spread,
    hardware,
    optics: model.optics,
    targetType: selected?.type ?? null,
  })

  // Zoom so the instrument frame fills about a third of the view.
  const fovFor = (t: ScoredTarget) => {
    const frame = model.scene.frame ? Math.max(model.scene.frame.w, model.scene.frame.h) * 3 : 0
    const object = (t.sizeArcmin[0] / 60) * 2.5
    return Math.max(8, Math.min(60, Math.max(frame, object, t.type === 'moon' ? 4 : 0)))
  }
  const pick = (t: ScoredTarget) => {
    setSelectedId(t.id)
    if (t.altNow > -5) skyRef.current?.lookAt(t.altNow, t.azNow, fovFor(t))
  }

  const w = model.window
  const minT = Math.floor((w.darkStart.getTime() - 3600000) / STEP) * STEP
  const maxT = Math.ceil((w.darkEnd.getTime() + 3600000) / STEP) * STEP
  const setTime = (t: number) => setScrub({ base: baseTime.getTime(), t })

  return (
    <div className="relative z-10 mx-auto flex min-h-dvh max-w-[1600px] flex-col gap-3 px-3 pt-3 pb-6 sm:px-5">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-lg border border-[var(--sp-border-strong)] bg-[var(--sp-panel)]">
            <Telescope className="size-4 text-[var(--sp-accent-hi)]" aria-hidden />
          </span>
          <h1 className="text-[15px] font-semibold tracking-tight">Sky Explorer</h1>
        </div>
        <div className="flex min-w-0 flex-1 items-center gap-2 text-[13px] text-[var(--sp-text-2)]">
          <MapPin className="size-3.5 shrink-0" aria-hidden />
          <span className="truncate">{location.label}</span>
          <span className="text-[var(--sp-text-3)]" aria-hidden>
            ·
          </span>
          <span className="sp-num shrink-0">Bortle {location.bortle}</span>
          <span className="hidden truncate text-[var(--sp-text-3)] md:inline">· {hardware.label}</span>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className="sp-btn" onClick={onEdit}>
            <Pencil className="size-3.5" aria-hidden />
            Edit setup
          </button>
          <button type="button" className="sp-btn" aria-pressed={night} onClick={onToggleNight} style={night ? { borderColor: 'var(--sp-accent)', background: 'var(--sp-accent-soft)' } : undefined}>
            <Eye className="size-3.5" aria-hidden />
            Night vision
          </button>
        </div>
      </header>

      <ConditionsStrip
        tz={tz}
        window={model.window}
        moon={model.moon}
        variables={model.variables}
        dew={model.dew}
        hours={model.hours}
        sources={conditions?.sources ?? null}
        loading={loading}
        forecastCovered={model.forecastCovered}
        viewingTime={viewingTime}
        onPickHour={(t) => setTime(t.getTime())}
      />

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex min-w-0 flex-col gap-3">
          <section aria-label="Sky view" className="sp-panel relative h-[62vh] min-h-[360px] overflow-hidden p-0 lg:h-[calc(100dvh-330px)] lg:min-h-[480px]">
            <SkyView ref={skyRef} scene={scene} night={night} onPick={(id) => id && setSelectedId(id)} />
            <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-2">
              <div className="sp-num pointer-events-auto rounded-lg bg-[color-mix(in_srgb,var(--sp-bg)_72%,transparent)] px-2.5 py-1.5 text-[12px] backdrop-blur-sm">
                <span className="font-medium text-[var(--sp-text)]">{formatDate(viewingTime, tz)}</span>
                <span className="text-[var(--sp-text-2)]"> · {formatTime(viewingTime, tz)}</span>
              </div>
              <div className="pointer-events-auto flex gap-1.5">
                <button type="button" className="sp-btn sp-btn-sm bg-[color-mix(in_srgb,var(--sp-bg)_72%,transparent)] backdrop-blur-sm" aria-pressed={figures} onClick={() => setFigures((f) => !f)} aria-label="Constellation lines">
                  <Layers className="size-3.5" aria-hidden />
                  <span className="hidden sm:inline">Lines</span>
                </button>
                <button type="button" className="sp-btn sp-btn-sm bg-[color-mix(in_srgb,var(--sp-bg)_72%,transparent)] backdrop-blur-sm" aria-expanded={drawer} aria-controls="sp-variables" onClick={() => setDrawer((d) => !d)} style={Object.keys(overrides).length ? { borderColor: 'var(--sp-accent)' } : undefined}>
                  <SlidersHorizontal className="size-3.5" aria-hidden />
                  Sky simulator
                </button>
              </div>
            </div>
            <div className="absolute inset-x-3 bottom-10 sm:right-auto sm:w-[min(440px,60%)]">
              <label className="block rounded-lg bg-[color-mix(in_srgb,var(--sp-bg)_72%,transparent)] px-3 py-1.5 backdrop-blur-sm">
                <span className="sr-only">Viewing time</span>
                <input
                  type="range"
                  className="sp-range"
                  min={minT}
                  max={maxT}
                  step={STEP}
                  value={Math.min(maxT, Math.max(minT, viewingTime.getTime()))}
                  onChange={(e) => setTime(Number(e.target.value))}
                  style={{ '--fill': `${((viewingTime.getTime() - minT) / Math.max(1, maxT - minT)) * 100}%` } as React.CSSProperties}
                  aria-valuetext={formatTime(viewingTime, tz)}
                />
                <span className="sp-num flex justify-between text-[11px] text-[var(--sp-text-3)]">
                  <span>{formatTime(new Date(minT), tz)}</span>
                  <span>{formatTime(new Date(maxT), tz)}</span>
                </span>
              </label>
            </div>
            <VariablesDrawer
              open={drawer}
              auto={model.autoVariables}
              values={model.variables}
              overrides={overrides}
              onChange={(p) => setOverrides((o) => ({ ...o, ...p }))}
              onReset={() => setOverrides({})}
              onClose={() => setDrawer(false)}
            />
          </section>
          {desktop && <GearPanel hits={hits} />}
        </div>

        <div className="flex min-h-0 min-w-0 flex-col gap-3 lg:max-h-[calc(100dvh-170px)]">
          <TargetDetail target={selected} optics={model.optics} tz={tz} onCenter={() => selected && skyRef.current?.lookAt(selected.altNow, selected.azNow, fovFor(selected))} />
          {!desktop && <GearPanel hits={hits} />}
          <div className="flex max-h-[520px] min-h-0 flex-1 flex-col lg:max-h-none">
            <TargetsPanel targets={model.targets} selectedId={effectiveId} tz={tz} onSelect={pick} />
          </div>
        </div>
      </div>
      <p className="text-center text-[11px] text-[var(--sp-text-3)]">
        Forecasts: Open-Meteo and 7Timer! · Ephemeris computed in your browser · Light pollution is an estimate you can adjust
      </p>
    </div>
  )
}
