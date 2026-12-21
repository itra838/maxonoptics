'use client'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { CircleHelp, Layers, MapPin, Pencil, SlidersHorizontal } from 'lucide-react'
import { defaultViewingTime, makeObserver } from '@/lib/astronomy/ephemeris'
import { TYPE_LABEL } from '@/lib/astronomy/catalog'
import { evaluateGearRules } from '@/lib/astronomy/gear-rules'
import type { VisibilityContext } from '@/lib/astronomy/insights'
import type { ScoredTarget } from '@/lib/astronomy/scoring'
import { formatDate, formatTime, tonightNoon } from '@/lib/astronomy/time'
import type { PlannerProfile, SkyVariables } from '@/lib/astronomy/types'
import type { SkyConditionsPayload } from '@/lib/astronomy/weather'
import { buildSkyModel } from '@/lib/sky-planner/sky-model'
import { BrandLockup } from './BrandLockup'
import { ConditionsStrip } from './ConditionsStrip'
import { GearPanel } from './GearPanel'
import { ObjectSheet } from './ObjectSheet'
import { TargetPlanner } from './TargetPlanner'
import { Tour, useTourSeen, type TourFocus } from './Tour'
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

export function Dashboard({ profile, onEdit }: { profile: PlannerProfile; onEdit: () => void }) {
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
  const [sheetId, setSheetId] = useState<string | null>(null)
  const tourSeen = useTourSeen()
  const [tourOpen, setTourOpen] = useState(false)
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

  const visCtx = useMemo<VisibilityContext>(
    () => ({
      sunAlt: model.sunAlt,
      window: model.window,
      variables: model.variables,
      optics: model.optics,
      imaging: hardware.mode === 'imaging',
      apertureMm: hardware.apertureMm,
      latitude: location.lat,
      moon: { alt: model.moon.alt, illumination: model.moon.illumination },
      hours: model.hours,
      viewingTime,
      tz,
    }),
    [model, hardware.mode, hardware.apertureMm, location.lat, viewingTime, tz],
  )
  const [planId, setPlanId] = useState<string | null>(null)
  const planTarget = planId ? (model.targets.find((t) => t.id === planId) ?? null) : null
  const obs = useMemo(() => makeObserver(location.lat, location.lon), [location.lat, location.lon])
  // The guide's "tap something" step points at one real object that is up now: a bright planet,
  // else tonight's best circled deep-sky target, else the Moon.
  const tourFocus = useMemo<TourFocus | null>(() => {
    const circled = new Set(model.scene.targets.map((t) => t.id))
    const planet = model.targets.filter((t) => t.type === 'planet' && t.altNow > 15 && t.mag < 2.5).sort((a, b) => a.mag - b.mag)[0]
    const dso = model.targets.find((t) => t.type !== 'planet' && t.type !== 'moon' && t.altNow > 25 && circled.has(t.id))
    const moon = model.targets.find((t) => t.type === 'moon' && t.altNow > 8)
    const t = planet ?? dso ?? moon
    if (!t) return null
    return {
      name: t.name,
      kind: t.type === 'moon' ? 'Moon' : t.type === 'planet' ? 'planet' : (TYPE_LABEL[t.type] ?? 'object').toLowerCase(),
      alt: t.altNow,
      az: t.azNow,
      // Aim a little below it so the object sits in the upper part of the view, clear of the guide card.
      reveal: () => skyRef.current?.lookAt(t.altNow - 9, t.azNow, 55),
      locate: () => skyRef.current?.screenPoint(t.altNow, t.azNow) ?? null,
    }
  }, [model.scene.targets, model.targets])
  const sheetTarget = sheetId ? (model.targets.find((t) => t.id === sheetId) ?? null) : null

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
    return Math.max(t.type === 'planet' ? 1.2 : 2, Math.min(60, Math.max(frame, object, t.type === 'moon' ? 2 : 0)))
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
    <div className="relative z-10 mx-auto flex min-h-dvh max-w-[1600px] flex-col gap-3 px-3 pt-12 pb-6 sm:px-5">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="flex h-8 items-center pr-1">
          <BrandLockup />
        </h1>
        <div className="flex min-w-[200px] flex-1 items-center gap-2 text-[13px] text-[var(--sp-text-2)]">
          <MapPin className="size-3.5 shrink-0" aria-hidden />
          <span className="truncate">{location.label}</span>
          <span className="text-[var(--sp-text-3)]" aria-hidden>
            ·
          </span>
          <span className="sp-num shrink-0">Bortle {location.bortle}</span>
          <span className="hidden truncate text-[var(--sp-text-3)] md:inline">· {hardware.label}</span>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className="sp-btn" onClick={() => setTourOpen(true)} aria-label="How this tool works">
            <CircleHelp className="size-3.5" aria-hidden />
            <span className="hidden sm:inline">Guide</span>
          </button>
          <button type="button" className="sp-btn" onClick={onEdit} data-tour="edit">
            <Pencil className="size-3.5" aria-hidden />
            Edit setup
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
          <section aria-label="Sky view" data-tour="sky" className="sp-panel relative h-[62vh] min-h-[360px] overflow-clip p-0 lg:h-[calc(100dvh-366px)] lg:min-h-[480px]">
            <SkyView ref={skyRef} scene={scene} onPick={(id) => {
                if (!id) return
                setSelectedId(id)
                setSheetId(id)
              }}
            />
            <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-2">
              <div className="sp-num pointer-events-auto rounded-lg bg-[color-mix(in_srgb,var(--sp-bg)_72%,transparent)] px-2.5 py-1.5 text-[12px] whitespace-nowrap backdrop-blur-sm">
                <span className="font-medium text-[var(--sp-text)]">{formatDate(viewingTime, tz)}</span>
                <span className="text-[var(--sp-text-2)]"> · {formatTime(viewingTime, tz)}</span>
              </div>
              <div className="pointer-events-auto flex gap-1.5">
                <button type="button" className="sp-btn sp-btn-sm bg-[color-mix(in_srgb,var(--sp-bg)_72%,transparent)] backdrop-blur-sm" aria-pressed={figures} onClick={() => setFigures((f) => !f)} aria-label="Constellations and star names">
                  <Layers className="size-3.5" aria-hidden />
                  <span className="hidden sm:inline">Constellations</span>
                </button>
                <button type="button" className="sp-btn sp-btn-sm bg-[color-mix(in_srgb,var(--sp-bg)_72%,transparent)] backdrop-blur-sm" aria-expanded={drawer} aria-controls="sp-variables" data-tour="simulator" onClick={() => setDrawer((d) => !d)} style={Object.keys(overrides).length ? { borderColor: 'var(--sp-accent)' } : undefined}>
                  <SlidersHorizontal className="size-3.5" aria-hidden />
                  Sky simulator
                </button>
              </div>
            </div>
            <div className="absolute inset-x-3 bottom-10 sm:right-auto sm:w-[min(440px,60%)]">
              <label data-tour="time" className="block rounded-lg bg-[color-mix(in_srgb,var(--sp-bg)_72%,transparent)] px-3 py-1.5 backdrop-blur-sm">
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
          <TargetDetail target={selected} optics={model.optics} tz={tz} onCenter={() => selected && skyRef.current?.lookAt(selected.altNow, selected.azNow, fovFor(selected))} onAbout={() => selected && setSheetId(selected.id)} onPlan={() => selected && setPlanId(selected.id)} />
          {!desktop && <GearPanel hits={hits} />}
          <div className="flex max-h-[520px] min-h-0 flex-1 flex-col lg:max-h-none">
            <TargetsPanel targets={model.targets} selectedId={effectiveId} tz={tz} ctx={visCtx} onSelect={pick} onOpen={(t) => setSheetId(t.id)} />
          </div>
        </div>
      </div>
      {planTarget && (
        <TargetPlanner
          key={planTarget.id}
          target={planTarget}
          optics={model.optics}
          hardware={hardware}
          obs={obs}
          window={model.window}
          viewingTime={viewingTime}
          tz={tz}
          onClose={() => setPlanId(null)}
        />
      )}
      {sheetTarget && (
        <ObjectSheet
          key={sheetTarget.id}
          target={sheetTarget}
          ctx={visCtx}
          onClose={() => setSheetId(null)}
          onCenter={() => skyRef.current?.lookAt(sheetTarget.altNow, sheetTarget.azNow, fovFor(sheetTarget))}
          onPlan={() => setPlanId(sheetTarget.id)}
        />
      )}
      {(tourOpen || tourSeen === false) && <Tour focus={tourFocus} onDone={() => setTourOpen(false)} />}
      <p className="text-center text-[11px] text-[var(--sp-text-3)]">
        Maxon Sky Explorer · Forecasts: Open-Meteo and 7Timer! · Stars and constellations: d3-celestial (BSD) · Ephemeris computed in your browser · Light pollution is an estimate you can adjust
      </p>
    </div>
  )
}
