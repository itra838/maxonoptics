'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, ChevronDown, LayoutGrid, ListChecks, MapPin, Orbit, Pencil, RotateCcw, Search, SlidersHorizontal, Telescope } from 'lucide-react'
import { BuiltBy } from '@/components/BuiltBy'
import { defaultViewingTime, eqjVector, horToAltAz, makeObserver, rotate, type NightWindow } from '@/lib/astronomy/ephemeris'
import { ASTERISMS, CONSTELLATION_FACTS, starFacts } from '@/lib/astronomy/sky-index'
import { STARS } from '@/lib/astronomy/star-catalog'
import { DEEP_SKY, TYPE_LABEL } from '@/lib/astronomy/catalog'
import type { VisibilityContext } from '@/lib/astronomy/insights'
import type { ScoredTarget } from '@/lib/astronomy/scoring'
import { dateKeyIn, formatDate, formatTime, inText, nightWord, tonightNoon } from '@/lib/astronomy/time'
import type { PlannerProfile, SkyVariables } from '@/lib/astronomy/types'
import type { SkyConditionsPayload } from '@/lib/astronomy/weather'
import { buildSkyModel } from '@/lib/sky-planner/sky-model'
import { BrandLockup } from './BrandLockup'
import { FeatureMenu } from './FeatureMenu'
import { useHiddenFeatures } from '@/lib/sky-planner/features'
import { ConditionsStrip } from './ConditionsStrip'
import type { SkyInput } from '@/lib/suggest/sky'
import { GearPanel } from './GearPanel'
import { BodySheet } from './BodySheet'
import { ObjectSheet } from './ObjectSheet'
import { SkyInfoSheet, type SkyInfoContext } from './SkyInfoSheet'
import { SkySearch } from './SkySearch'
import { TargetPlanner } from './TargetPlanner'
import { NightPlan } from './NightPlan'
import { CROPS, frameOptions, withBarlow, withScope } from '@/lib/astronomy/framing'
import { quickTarget, refit, subjectOf } from '@/lib/sky-planner/saved-subject'
import { decodePlanLink, newUid, saveTarget, useNightPlan, type SavedTarget } from '@/lib/sky-planner/target-list'
import { useVisibleTabs } from '@/lib/sky-planner/features'
import { hasPhotoStep, isPlannerStep, outsideLabel, planSteps, type PlannerStep, type StepId } from '@/lib/sky-planner/plan-path'
import { AfterSheet } from './AfterSheet'
import { PathBar, PathContext, type PathState } from './PlanPath'
import { bodySubject, isBodyId, placeForNight } from '@/lib/astronomy/bodies-tonight'
import { useSmallBodies } from './use-small-bodies'
import { planSubject } from '@/lib/astronomy/plan-subject'
import { coordFromId } from '@/lib/astronomy/coords'
import { loadNgcTargets, ngcById } from '@/lib/astronomy/openngc'
import type { DeepSkyObject } from '@/lib/astronomy/types'
import { Tour, useTourSeen, type TourFocus, type TourFocuses, type TourSky } from './Tour'
import { SkyView, type SkyViewHandle } from './SkyView'
import { SOLAR_TABS, SolarSystemSheet, type SolarTab } from './SolarSystemSheet'
import { TargetDetail } from './TargetDetail'
import { TelescopeSheet, useTelescopeTabs } from './TelescopeSheet'
import { NightPicker } from './NightPicker'
import { cloudyFrom } from '@/lib/sky-planner/plan-list'
import { TargetsPanel } from './TargetsPanel'
import { reachOf } from './SmallBodies'
import { useVisitors } from './use-visitors'
import { VariablesDrawer } from './VariablesDrawer'
import { LayersMenu } from './LayersMenu'
import { HorizonEditor } from './HorizonEditor'
import { loadBorders, type BorderLines } from '@/lib/astronomy/borders'
import { bortleToSqm, skyDarknessAt } from '@/lib/sky-planner/sky-glow'
import { mapLayers } from '@/lib/sky-planner/map-layers'
import { saveProfile } from '@/lib/sky-planner/profile-store'
import { photoFrame } from '@/lib/sky-planner/photo-frame'
import { useMedia } from './use-media'

const STEP = 10 * 60000

/** The target last worked on in this visit. */
let lastTarget: string | null = null

export function Dashboard({ profile, onEdit, onSwitch }: { profile: PlannerProfile; onEdit: () => void; onSwitch: () => void }) {
  const { location, hardware } = profile
  const tz = location.timezone
  const [now] = useState(() => Date.now())
  const baseTime = useMemo(() => {
    if (profile.viewingTime) return new Date(profile.viewingTime)
    return defaultViewingTime(tonightNoon(new Date(now), tz), makeObserver(location.lat, location.lon))
  }, [profile.viewingTime, now, tz, location.lat, location.lon])

  const tonight = useMemo(() => tonightNoon(new Date(now), tz), [now, tz])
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
  // Only a live forecast may rule hours out: the stand-in values are always fair weather.
  const hourly = conditions?.sources.openMeteo === 'live' ? conditions.hourly : null
  const cloudyIn = useCallback((w: NightWindow) => (hourly ? cloudyFrom(hourly, w) : null), [hourly])
  const loading = cond?.key !== condKey

  const [overrides, setOverrides] = useState<Partial<SkyVariables>>({})
  // Changing the gear or the place takes the visitor away from here and back: the target stays.
  const [selectedId, setSelectedId] = useState<string | null>(() => lastTarget)
  useEffect(() => {
    lastTarget = selectedId
  }, [selectedId])
  const layers = mapLayers.use()
  const figures = layers.figures
  const [borders, setBorders] = useState<BorderLines | null>(null)
  useEffect(() => {
    if (layers.borders && !borders) void loadBorders().then(setBorders)
  }, [layers.borders, borders])
  const [horizonOpen, setHorizonOpen] = useState(false)
  // Setups saved before the light pollution map came, or while it could not be read, get its estimate
  // now. A sky the visitor chose themselves stays as it is.
  useEffect(() => {
    if (location.bortleSource !== 'estimate' || location.sqm != null) return
    let stale = false
    void skyDarknessAt(location.lat, location.lon).then((d) => {
      if (d && !stale) saveProfile({ ...profile, location: { ...location, ...d } })
    })
    return () => {
      stale = true
    }
  }, [profile, location])
  const [drawer, setDrawer] = useState(false)
  const [sheetId, setSheetId] = useState<string | null>(null)
  // Star ("star:<HIP>"), constellation ("con:Ori") or star pattern ("ast:<id>") card
  const [infoId, setInfoId] = useState<string | null>(null)
  /** the Sun, a comet, an asteroid or a satellite whose card is open */
  const [bodyCard, setBodyCard] = useState<string | null>(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const telescopeTabs = useTelescopeTabs(hardware)
  const solarTabs = useVisibleTabs(SOLAR_TABS)
  const [sheet, setSheet] = useState<'telescope' | 'solar' | null>(null)
  const [solarAt, setSolarAt] = useState<{ tab?: SolarTab; body?: string }>({})
  const openSolar = (tab?: SolarTab, body?: string) => {
    setSolarAt({ tab, body })
    setSheet('solar')
  }
  // What stays emphasised in the sky: the last star, constellation or pattern opened, until the user
  // taps empty sky or opens something else (so "Center in sky" leaves it marked).
  const [markId, setMarkId] = useState<string | null>(null)
  const tourSeen = useTourSeen()
  const hiddenParts = useHiddenFeatures()
  const shows = (id: string) => !hiddenParts.has(id)
  const [featuresOpen, setFeaturesOpen] = useState(false)
  const [tourOpen, setTourOpen] = useState(false)
  const skyRef = useRef<SkyViewHandle>(null)
  const skySection = useRef<HTMLElement>(null)
  const desktop = useMedia('(min-width: 1024px)', true)

  // The full NGC/IC catalogue loads after the page, then joins the lists, the sky and the cards.
  const [ngcList, setNgcList] = useState<readonly DeepSkyObject[] | undefined>(undefined)
  useEffect(() => {
    let stale = false
    loadNgcTargets(DEEP_SKY.map((d) => d.id)).then(
      (l) => {
        if (!stale) setNgcList(l)
      },
      () => {},
    )
    return () => {
      stale = true
    }
  }, [])
  const model = useMemo(
    () => buildSkyModel({ profile, conditions, viewingTime, overrides, selectedId, showFigures: figures, extraDeepSky: ngcList }),
    [profile, conditions, viewingTime, overrides, selectedId, figures, ngcList],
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
  // The open star, constellation or pattern card is drawn emphasised in the sky.
  const highlight = useMemo(() => {
    if (!markId) return null
    const [kind, key] = markId.split(':', 2)
    if (kind === 'con') {
      const c = CONSTELLATION_FACTS.get(key)
      return c ? { lines: c.lines } : null
    }
    if (kind === 'ast') {
      const a = ASTERISMS.find((x) => x.id === key)
      return a ? { lines: a.lines } : null
    }
    const f = kind === 'star' ? starFacts(Number(key)) : null
    return f ? { lines: [], point: [f.star.ra, f.star.dec] as const, name: f.display } : null
  }, [markId])
  const obs = useMemo(() => makeObserver(location.lat, location.lon), [location.lat, location.lon])
  const visitors = useVisitors(viewingTime, obs, reachOf(model.optics), layers)
  const scene = useMemo(
    () => ({ ...model.scene, selectedId: selectedId ? model.scene.selectedId : effectiveId, highlight, layers, borders: layers.borders ? borders : null, horizon: layers.horizon ? location.horizon : null, visitors, marked: markId }),
    [model.scene, selectedId, effectiveId, highlight, layers, borders, location.horizon, visitors, markId],
  )

  // The sky view turns with what the visitor picked. Something we only suggest doesn't hold it.
  const follow = useMemo(() => {
    const seen = markId ? visitors.find((v) => v.id === markId) : null
    if (markId && seen) return { id: markId, alt: seen.alt, az: seen.az }
    if (markId && highlight?.point) return { id: markId, ...horToAltAz(rotate(model.scene.eqjToHor, eqjVector(...highlight.point))) }
    const t = selectedId ? model.targets.find((x) => x.id === selectedId) : null
    return t ? { id: t.id, alt: t.altNow, az: t.azNow } : null
  }, [markId, visitors, highlight, model, selectedId])

  // The map's reading, unless the visitor set the sky themselves or tries another one.
  const sqm = overrides.lightPollutionLevel == null && location.sqm != null ? location.sqm : bortleToSqm(model.effectiveBortle)
  const cloudy = useMemo(() => cloudyIn(model.window), [cloudyIn, model.window])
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
      forecast: model.forecastCovered && !!hourly,
      sqm,
      setup: { hardware, optics: model.optics, sqm },
    }),
    [model, hardware, location.lat, viewingTime, tz, hourly, sqm],
  )
  const [planId, setPlanId] = useState<string | null>(null)
  const [planStep, setPlanStep] = useState<PlannerStep>('frame')
  // The target the planning steps are about: the last one framed (with its place on the list), until
  // another is picked. Without one, it is the selected target.
  const [planned, setPlanned] = useState<{ id: string; uid: string | null } | null>(null)
  const workId = planId ?? planned?.id ?? effectiveId
  // A framing left without saving, so the way back finds it. It belongs to the gear it was made with.
  const gearKey = JSON.stringify(hardware)
  const [draft, setDraft] = useState<{ gear: string; target: SavedTarget } | null>(null)
  const [timedId, setTimedId] = useState<string | null>(null)
  // "My list": which saved target the planner has open, and any list that came with the address.
  const stored = useNightPlan()
  // Shown and sent out with the gear set up now, not the gear a target was saved with.
  const bodies = useSmallBodies(sheet === 'solar' || [workId, bodyCard].some((x) => x != null && isBodyId(x)) || stored.targets.some((t) => isBodyId(t.id)))
  const list = useMemo(() => {
    const plain = frameOptions(hardware, model.optics)
    const options = (barlow = 1, crop = -1) => {
      if (barlow === 1 && !CROPS[crop]) return plain
      const x = withBarlow(hardware, model.optics, barlow, CROPS[crop] ?? null)
      return withScope(plain, x.hardware, x.optics)
    }
    return { ...stored, targets: placeForNight(stored.targets, bodies?.bodies, model.window, obs, formatDate(model.window.darkStart, tz)).map((t) => refit(t, options)) }
  }, [stored, bodies, model.window, obs, tz, hardware, model.optics])
  const [listOpen, setListOpen] = useState(false)
  const [afterOpen, setAfterOpen] = useState(false)
  // A photo from Check my photo, framed where it was taken; the address says where.
  const [photo, setPhoto] = useState<SavedTarget | null>(null)
  useEffect(() => {
    const p = photoFrame(window.location.search)
    if (!p) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address is only known in the browser
    setPhoto(p)
    setPlanId(p.id)
    setPlanned({ id: p.id, uid: null })
    window.history.replaceState(null, '', window.location.pathname + window.location.hash)
  }, [])
  const [incoming, setIncoming] = useState<SavedTarget[] | null>(null)
  useEffect(() => {
    const read = () => {
      const got = decodePlanLink(window.location.hash)
      if (!got) return
      setIncoming(got)
      setListOpen(true)
    }
    read()
    window.addEventListener('hashchange', read)
    return () => window.removeEventListener('hashchange', read)
  }, [])
  const onList = workId ? (list.targets.find((t) => t.uid === planned?.uid) ?? list.targets.find((t) => t.id === workId) ?? null) : null
  const photoNow = photo && photo.id === workId ? photo : null
  const kept = !photoNow && draft?.gear === gearKey && draft.target.id === workId && (!onList || onList.uid === draft.target.uid) ? draft.target : null
  const saved = useMemo(() => photoNow ?? (kept && onList ? { ...kept, name: onList.name, shots: onList.shots, note: onList.note } : (kept ?? onList)), [photoNow, kept, onList])
  const placed = (id: string) => bodySubject(id, bodies?.bodies, model.window, obs, formatDate(model.window.darkStart, tz))
  const work = useMemo(
    () => (!workId ? null : isBodyId(workId) ? bodySubject(workId, bodies?.bodies, model.window, obs, formatDate(model.window.darkStart, tz)) : saved ? subjectOf(saved, model.targets) : planSubject(workId, model.targets)),
    [saved, workId, model.targets, model.window, bodies, obs, tz],
  )
  const planTarget = planId ? work : null
  const frame = (id: string, uid: string | null = null, step: PlannerStep = 'frame') => {
    setPhoto(null)
    setPlanned({ id, uid })
    setPlanId(id)
    setPlanStep(step)
    if (step === 'time') setTimedId(id)
    // The sky, the panel beside it and the telescope tools follow the target being planned.
    if (model.targets.some((t) => t.id === id)) setSelectedId(id)
  }
  const closePlanner = () => {
    setPhoto(null)
    setPlanId(null)
  }
  const choose = (id: string) => {
    setSelectedId(id)
    setPlanned((p) => (p?.id === id ? p : null))
  }
  /** Plan another night; the target being worked on stays. */
  const onNight = (noon: Date) => {
    if (selectedId === null && effectiveId) setSelectedId(effectiveId)
    const same = noon.getTime() === tonight.getTime()
    saveProfile({ ...profile, viewingTime: same ? null : defaultViewingTime(noon, obs).toISOString() })
  }
  const isListed = (id: string) => list.targets.some((t) => t.id === id)
  /** Add with the usual framing, or open the list when it is already there (or full). */
  const toList = (id: string) => {
    const s = isListed(id) ? null : isBodyId(id) ? placed(id) : planSubject(id, model.targets)
    if (!s || !saveTarget(quickTarget(s, frameOptions(hardware, model.optics)))) setListOpen(true)
  }
  const starters = useMemo(() => model.targets.filter((t) => t.type !== 'moon' && t.type !== 'planet' && t.hoursUp > 1).slice(0, 3), [model.targets])
  const lowC = useMemo(() => {
    const c = (conditions?.hourly ?? []).filter((h) => h.t >= model.window.darkStart.getTime() && h.t <= model.window.darkEnd.getTime() && Number.isFinite(h.temperature)).map((h) => h.temperature)
    return c.length ? Math.min(...c) : null
  }, [conditions, model.window])
  // What the guide points at, all really up now and apart from each other: an object (a bright
  // planet, else tonight's best circled deep-sky target, else the Moon), a bright named star and a
  // well-known constellation's name. Plain positions here; the sky-turning callbacks are added below.
  type Pick = TourFocus
  const tourFocus = useMemo<TourFocuses>(() => {
    // By day only the Moon can be pointed at.
    const day = model.sunAlt > -4
    const circled = new Set(model.scene.targets.map((t) => t.id))
    const planet = day ? undefined : model.targets.filter((t) => t.type === 'planet' && t.altNow > 15 && t.mag < 2.5).sort((a, b) => a.mag - b.mag)[0]
    const dso = day ? undefined : model.targets.find((t) => t.type !== 'planet' && t.type !== 'moon' && t.altNow > 25 && circled.has(t.id))
    const moon = model.targets.find((t) => t.type === 'moon' && t.altNow > 8)
    const t = planet ?? dso ?? moon
    // Aim a little below each so it sits in the upper part of the view, clear of the guide card.
    const object: Pick | null = t
      ? { name: t.name, kind: t.type === 'moon' ? 'Moon' : t.type === 'planet' ? 'planet' : (TYPE_LABEL[t.type] ?? 'object').toLowerCase(), alt: t.altNow, az: t.azNow, fov: 55, drop: 9 }
      : null
    const m = model.scene.eqjToHor
    const at = (ra: number, dec: number) => horToAltAz(rotate(m, eqjVector(ra, dec)))
    const far = (p: { alt: number; az: number }, q: Pick | null) => {
      if (!q) return true
      const r = Math.PI / 180
      const c = Math.sin(p.alt * r) * Math.sin(q.alt * r) + Math.cos(p.alt * r) * Math.cos(q.alt * r) * Math.cos((p.az - q.az) * r)
      return Math.acos(Math.min(1, c)) / r > 12
    }
    let star: Pick | null = null
    for (const s of STARS) {
      if (s.mag > 1.6) break
      if (!s.name || !s.hip) continue
      const p = at(s.ra, s.dec)
      if (p.alt > 25 && p.alt < 75 && far(p, object)) {
        star = { name: s.name, kind: 'star', ...p, fov: 55, drop: 9 }
        break
      }
    }
    let con: Pick | null = null
    for (const id of ['Ori', 'UMa', 'Cas', 'Cyg', 'Sco', 'Leo', 'Tau', 'Gem', 'Lyr', 'Peg', 'Sgr', 'Aql', 'Boo', 'Per', 'Aur', 'And', 'CMa', 'Cru', 'Cen', 'Vir']) {
      const c = CONSTELLATION_FACTS.get(id)
      if (!c) continue
      const p = at(c.label[0], c.label[1])
      if (p.alt > 22 && p.alt < 78 && far(p, object) && far(p, star)) {
        con = { name: c.name, kind: 'constellation', ...p, fov: 75, drop: 12 }
        break
      }
    }
    return day ? { object, star: null, con: null } : { object, star, con }
  }, [model.sunAlt, model.scene.targets, model.targets, model.scene.eqjToHor])
  const tourSky: TourSky = {
    reveal: (f) => skyRef.current?.lookAt(f.alt - f.drop, f.az, f.fov),
    locate: (f) => skyRef.current?.screenPoint(f.alt, f.az) ?? null,
  }
  const sheetTarget = sheetId ? (model.targets.find((t) => t.id === sheetId) ?? null) : null
  const infoCtx = useMemo<SkyInfoContext>(
    () => ({ obs, window: model.window, tz, latitude: location.lat, viewingTime, hardware, optics: model.optics, horizon: location.horizon }),
    [obs, model.window, tz, location.lat, viewingTime, hardware, model.optics, location.horizon],
  )
  /** Open the right card for any id: catalogue targets get the object card, the rest the sky card. */
  const openAny = (id: string) => {
    if (id === 'sun' || /^(sat|comet|asteroid):/.test(id)) {
      setMarkId(id)
      setBodyCard(id)
      return
    }
    if (id.startsWith('ngc:') && model.targets.some((t) => t.id === id)) {
      setMarkId(null)
      choose(id)
      setSheetId(id)
      return
    }
    const n = id.startsWith('ngc:') ? ngcById(id) : null
    const c = coordFromId(id) ?? (n ? { ra: n.ra, dec: n.dec } : null)
    if (c) {
      const { alt } = horToAltAz(rotate(model.scene.eqjToHor, eqjVector(c.ra, c.dec)))
      if (alt > -2) lookAtRaDec(c.ra, c.dec, 20)
      frame(id)
      return
    }
    if (id.includes(':')) {
      setInfoId(id)
      setMarkId(id)
      return
    }
    setMarkId(null)
    choose(id)
    setSheetId(id)
  }
  const lookAtRaDec = (ra: number, dec: number, fov: number) => {
    const { alt, az } = horToAltAz(rotate(model.scene.eqjToHor, eqjVector(ra, dec)))
    skyRef.current?.lookAt(alt, az, fov)
  }
  // "/" or Ctrl/⌘+K opens search, unless the user is typing somewhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return
      if (document.querySelector('dialog[open]')) return
      if (e.key === '/' || (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey))) {
        e.preventDefault()
        setSearchOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  /** From search: turn the sky to it if it is up, then open its card. */
  const goTo = (id: string) => {
    const t = model.targets.find((x) => x.id === id)
    if (t) {
      if (t.altNow > -2) skyRef.current?.lookAt(t.altNow, t.azNow, fovFor(t))
      openAny(id)
      return
    }
    const v = visitors.find((x) => x.id === id)
    if (v) skyRef.current?.lookAt(v.alt, v.az, 30)
    const [kind, key] = id.split(':', 2)
    let pos: { ra: number; dec: number; fov: number } | null = null
    if (kind === 'star') {
      const f = starFacts(Number(key))
      if (f) pos = { ra: f.star.ra, dec: f.star.dec, fov: 30 }
    } else {
      const lines = kind === 'con' ? CONSTELLATION_FACTS.get(key)?.lines : ASTERISMS.find((a) => a.id === key)?.lines
      if (lines) {
        const pts = lines.flat()
        const ra = Math.atan2(pts.reduce((a, p) => a + Math.sin(p[0] * 0.2618), 0), pts.reduce((a, p) => a + Math.cos(p[0] * 0.2618), 0)) / 0.2618
        pos = { ra: (ra + 24) % 24, dec: pts.reduce((a, p) => a + p[1], 0) / pts.length, fov: 70 }
      }
    }
    if (pos) {
      const { alt } = horToAltAz(rotate(model.scene.eqjToHor, eqjVector(pos.ra, pos.dec)))
      if (alt > -2) lookAtRaDec(pos.ra, pos.dec, pos.fov)
    }
    openAny(id)
  }

  const gear = useMemo<SkyInput>(
    () => ({
      bortle: model.effectiveBortle,
      moon: { illumination: model.moon.illumination, up: model.moon.alt > 0 },
      dewSpread: model.dew.spread,
      hardware,
      optics: model.optics,
      target: selected,
    }),
    [model, hardware, selected],
  )

  // Zoom so the instrument frame fills about a third of the view, and closer in on a small object:
  // at the frame's scale a planetary nebula or a far galaxy is only a dot in a ring.
  const fovFor = (t: ScoredTarget) => {
    const size = t.sizeArcmin[0] / 60
    if (t.type === 'planet') return size * 7
    const frame = model.scene.frame ? Math.max(model.scene.frame.w, model.scene.frame.h) * 3 : 0
    const wide = Math.max(frame, size * 2.5, 2)
    return t.type === 'moon' || t.type === 'double-star' ? wide : Math.max(0.5, Math.min(60, wide, size * 7))
  }
  const pick = (t: ScoredTarget) => {
    choose(t.id)
    if (t.altNow > -5) skyRef.current?.lookAt(t.altNow, t.azNow, fovFor(t))
    // In the one-column layout the sky and the details are far above the list, so open the card.
    if (!desktop) setSheetId(t.id)
  }
  /** "Center in sky": in the one-column layout the sky may be scrolled away, so bring it back. */
  const showSky = () => {
    if (desktop) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    // After the card has closed: the page can't scroll while one is open.
    requestAnimationFrame(() => skySection.current?.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' }))
  }

  /** From a feature sheet: close it and turn the sky to a point. */
  const showPoint = (ra: number, dec: number) => {
    setSheet(null)
    lookAtRaDec(ra, dec, 30)
    showSky()
  }

  /** Go to a planning step: whatever window is open makes way for it. */
  const go = (id: StepId) => {
    if (isPlannerStep(id) && planId) {
      setPlanStep(id)
      if (id === 'time') setTimedId(planId)
      return
    }
    closePlanner()
    setBodyCard(null)
    setListOpen(id === 'list')
    setAfterOpen(id === 'after')
    setSheet(id === 'telescope' ? 'telescope' : null)
    if (isPlannerStep(id) && workId) frame(workId, planned?.uid ?? null, id)
    if (id !== 'target') return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    requestAnimationFrame(() => document.querySelector('[data-tour="targets"]')?.scrollIntoView({ block: desktop ? 'nearest' : 'start', behavior: reduce ? 'auto' : 'smooth' }))
  }
  const workName = work?.name ?? null
  const path: PathState | null = shows('plan-path')
    ? {
        steps: planSteps({ photos: hasPhotoStep(work, hardware, shows), telescope: telescopeTabs.length > 0, shows, outside: outsideLabel(hardware) }),
        done: new Set<StepId>([...(onList ? (['target', 'frame'] as const) : []), ...(timedId && timedId === workId ? (['time'] as const) : []), ...(onList?.shots.length ? (['photos'] as const) : []), ...(list.targets.length ? (['list'] as const) : [])]),
        target: workName,
        listed: list.targets.length,
        go,
      }
    : null
  /** From the main page: frame the target, or once that is saved, look at the whole night. */
  const nextStep = onList && shows('my-list') ? ({ id: 'list', label: 'See the whole night' } as const) : ({ id: 'frame', label: `Frame ${workName ? inText(workName) : 'it'}` } as const)

  const w = model.window
  const minT = Math.floor((w.darkStart.getTime() - 3600000) / STEP) * STEP
  const maxT = Math.ceil((w.darkEnd.getTime() + 3600000) / STEP) * STEP
  const setTime = (t: number) => setScrub({ base: baseTime.getTime(), t })

  return (
    <PathContext value={path}>
    <div className="relative z-10 mx-auto flex min-h-dvh max-w-[1600px] flex-col gap-3 px-3 pt-12 pb-6 sm:px-5">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="flex h-8 items-center pr-1">
          <BrandLockup />
        </h1>
        <button type="button" onClick={onSwitch} data-tour="setups" title="My gear and places" className="group flex min-h-8 min-w-[200px] flex-1 items-center gap-2 text-left text-[13px] text-[var(--sp-text-2)] hover:text-[var(--sp-text)] pointer-coarse:min-h-11">
          <MapPin className="size-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 sm:truncate">{location.label}</span>
          <span className="text-[var(--sp-text-3)]" aria-hidden>
            ·
          </span>
          <span className="sp-num shrink-0">Bortle {location.bortle}</span>
          <span className="hidden truncate text-[var(--sp-text-3)] md:inline">· {hardware.label}</span>
          <ChevronDown className="size-3.5 shrink-0" aria-hidden />
          <span className="sr-only">Switch gear or place</span>
        </button>
        <div className="flex max-w-full flex-wrap items-center gap-x-1 gap-y-2 min-[380px]:gap-x-1.5 sm:gap-x-2">
          {!path && shows('my-list') && <button type="button" className="sp-btn" onClick={() => setListOpen(true)} data-tour="list">
            <ListChecks className="size-3.5" aria-hidden />
            My list{list.targets.length ? <span className="sp-num"> {list.targets.length}</span> : null}
          </button>}
          {!path && telescopeTabs.length > 0 && (
            <button type="button" className="sp-btn" onClick={() => setSheet('telescope')} data-tour="telescope">
              <Telescope className="size-3.5" aria-hidden />
              {outsideLabel(hardware)}
            </button>
          )}
          {solarTabs.length > 0 && (
            <button type="button" className="sp-btn max-sm:order-1" onClick={() => openSolar()} data-tour="solar">
              <Orbit className="size-3.5" aria-hidden />
              {solarTabs.length > 1 ? <span>Sun, comets<span className="max-sm:sr-only">, satellites</span></span> : solarTabs[0].label}
            </button>
          )}
          <button type="button" className="sp-btn" onClick={() => setTourOpen(true)} data-tour="replay" aria-label="Replay guide">
            <RotateCcw className="size-3.5" aria-hidden />
            <span className="max-sm:hidden">Replay guide</span>
          </button>
          <button type="button" className="sp-btn max-sm:order-1" onClick={onEdit} data-tour="edit">
            <Pencil className="size-3.5" aria-hidden />
            Edit setup
          </button>
          <button type="button" className="sp-btn max-sm:order-1" onClick={() => setFeaturesOpen(true)} data-tour="features" aria-label={hiddenParts.size ? 'Show or hide parts, some are hidden' : 'Show or hide parts'} title="Show or hide parts" style={hiddenParts.size ? { borderColor: 'var(--sp-accent)' } : undefined}>
            <LayoutGrid className="size-3.5" aria-hidden />
            <span className="max-sm:hidden">Show or hide</span>
          </button>
        </div>
      </header>

      {path && (
        <div className="sp-panel flex items-center gap-3 px-2 py-1.5" data-tour="path">
          <PathBar current="target" className="flex-1" />
          <div className="shrink-0 max-lg:hidden"><button type="button" className="sp-btn sp-btn-sm sp-btn-primary max-w-[260px]" onClick={() => go(nextStep.id)} disabled={!workId}>
            <span className="truncate">{nextStep.label}</span>
            <ArrowRight className="size-3.5 shrink-0" aria-hidden />
          </button></div>
        </div>
      )}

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
        simulated={overrides.cloudinessLevel != null}
        viewingTime={viewingTime}
        onPickHour={(t) => setTime(t.getTime())}
        showHours={shows('conditions')}
        telescope={hardware.mode !== 'naked-eye'}
      />

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex min-w-0 flex-col gap-3">
          <section ref={skySection} aria-label="Sky view" data-tour="sky" className={`sp-panel relative h-[62svh] min-h-[min(360px,78svh)] overflow-clip p-0 ${path ? 'lg:h-[calc(100dvh-424px)]' : 'lg:h-[calc(100dvh-366px)]'} lg:min-h-[480px]`}>
            <SkyView ref={skyRef} scene={scene} follow={follow} onPick={(id) => (id ? openAny(id) : setMarkId(null))} />
            <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-start justify-between gap-2">
              <div data-tour="night" className="pointer-events-auto rounded-lg bg-[color-mix(in_srgb,var(--sp-bg)_72%,transparent)] backdrop-blur-sm">
                <NightPicker viewingTime={viewingTime} tz={tz} tonight={tonight} onNight={onNight} />
              </div>
              <div className="pointer-events-auto ml-auto flex gap-1.5">
                <button type="button" className="sp-btn sp-btn-sm bg-[color-mix(in_srgb,var(--sp-bg)_72%,transparent)] backdrop-blur-sm" onClick={() => setSearchOpen(true)} aria-label="Search the sky" aria-keyshortcuts="/ Control+K" data-tour="search">
                  <Search className="size-3.5" aria-hidden />
                  <span className="hidden sm:inline">Search</span>
                </button>
                {shows('layers') && <LayersMenu hidden={[...(shows('sun') || shows('comets') ? [] : ['wanderers' as const]), ...(shows('satellites') ? [] : ['satellites' as const])]} hasHorizon={!!location.horizon} onHorizon={shows('my-horizon') ? () => setHorizonOpen(true) : null} />}
                {shows('simulator') && <button type="button" className="sp-btn sp-btn-sm bg-[color-mix(in_srgb,var(--sp-bg)_72%,transparent)] backdrop-blur-sm" aria-label="Sky simulator" aria-expanded={drawer} aria-controls="sp-variables" data-tour="simulator" onClick={() => setDrawer((d) => !d)} style={Object.keys(overrides).length ? { borderColor: 'var(--sp-accent)' } : undefined}>
                  <SlidersHorizontal className="size-3.5" aria-hidden />
                  <span className="hidden sm:inline">Sky simulator</span>
                </button>}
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
              imaging={hardware.mode === 'imaging'}
              auto={model.autoVariables}
              values={model.variables}
              overrides={overrides}
              onChange={(p) => setOverrides((o) => ({ ...o, ...p }))}
              onReset={() => setOverrides({})}
              onClose={() => setDrawer(false)}
            />
          </section>
          {desktop && shows('help') && <GearPanel input={gear} night={nightWord(model.window.darkStart, tz)} />}
        </div>

        <div className="group/side flex min-h-0 min-w-0 flex-col gap-3 lg:not-has-[:is(#sp-more-filters,[data-terms][open])]:max-h-[calc(100dvh-170px)]">
          <TargetDetail night={model.window.darkStart} variables={model.variables} target={selected} optics={model.optics} hardware={hardware} tz={tz} onCenter={() => {
              if (!selected) return
              skyRef.current?.lookAt(selected.altNow, selected.azNow, fovFor(selected))
              showSky()
            }} onAbout={() => selected && setSheetId(selected.id)} onPlan={() => selected && frame(selected.id)} listed={!!selected && isListed(selected.id)} onList={shows('my-list') ? () => selected && toList(selected.id) : undefined} />
          {!desktop && shows('help') && <GearPanel input={gear} night={nightWord(model.window.darkStart, tz)} />}
          {/* With its filters or an explanation open the column grows, so the results stay in view below them. */}
          <div className="flex max-h-[520px] min-h-0 flex-1 flex-col has-[#sp-more-filters]:max-h-none has-[#sp-more-filters]:flex-none lg:max-h-none lg:group-has-[[data-terms][open]]/side:not-has-[#sp-more-filters]:max-h-[520px]">
            <TargetsPanel targets={model.targets} selectedId={effectiveId} tz={tz} ctx={visCtx} obs={obs} reach={reachOf(model.optics)} onVisitor={openAny} onSelect={pick} onOpen={(t) => setSheetId(t.id)} />
          </div>
        </div>
      </div>
      {horizonOpen && (
        <HorizonEditor
          value={location.horizon ?? null}
          place={location.label}
          onSave={(h) => {
            saveProfile({ ...profile, location: { ...location, horizon: h ?? undefined } })
            if (h && !layers.horizon) mapLayers.set({ ...layers, horizon: true })
          }}
          onClose={() => setHorizonOpen(false)}
        />
      )}
      {listOpen && (
        <NightPlan
          doc={list}
          incoming={incoming}
          onIncomingDone={() => {
            setIncoming(null)
            window.history.replaceState(null, '', window.location.pathname + window.location.search)
          }}
          window={model.window}
          obs={obs}
          sqm={sqm}
          tz={tz}
          place={location.label}
          hardware={hardware}
          moonIllum={model.moon.illumination}
          lowC={lowC}
          horizon={location.horizon}
          cloudy={cloudy}
          suggestions={starters.map((t) => t.name)}
          pending={work && !onList ? { name: work.name, onAdd: () => (kept ? saveTarget({ ...kept, uid: newUid() }) && setDraft(null) : toList(work.id)) } : null}
          onAddSuggestions={() => starters.forEach((t) => !isListed(t.id) && toList(t.id))}
          onOpen={(t) => frame(t.id, t.uid)}
          onOpenId={(id) => frame(id)}
          onClose={() => setListOpen(false)}
        />
      )}
      {planTarget && (
        <TargetPlanner
          key={`plan:${planned?.uid ?? planTarget.id}`}
          saved={saved}
          fresh={!!saved && !onList}
          dirty={!!kept && !!onList}
          step={planStep}
          onDraft={(t) => setDraft(t && { gear: gearKey, target: t })}
          subject={planTarget}
          optics={model.optics}
          hardware={hardware}
          obs={obs}
          window={model.window}
          viewingTime={viewingTime}
          tz={tz}
          bortle={model.effectiveBortle}
          sqm={sqm}
          cloudy={cloudy}
          list={list}
          night={{ tonight, onNight }}
          horizon={location.horizon}
          onClose={closePlanner}
          onFrame={frame}
          gear={gear}
        />
      )}
      {sheetTarget && (
        <ObjectSheet
          key={sheetTarget.id}
          target={sheetTarget}
          ctx={visCtx}
          onClose={() => setSheetId(null)}
          onCenter={() => {
            skyRef.current?.lookAt(sheetTarget.altNow, sheetTarget.azNow, fovFor(sheetTarget))
            showSky()
          }}
          onPlan={() => frame(sheetTarget.id)}
          listed={isListed(sheetTarget.id)}
          onList={shows('my-list') ? () => toList(sheetTarget.id) : undefined}
        />
      )}
      {bodyCard && (
        <BodySheet
          key={bodyCard}
          id={bodyCard}
          window={model.window}
          viewingTime={viewingTime}
          obs={obs}
          horizon={location.horizon}
          optics={model.optics}
          tz={tz}
          listed={isListed(bodyCard)}
          onList={shows('my-list') ? () => toList(bodyCard) : undefined}
          onPlan={() => frame(bodyCard)}
          onCenter={(alt, az) => {
            skyRef.current?.lookAt(alt, az, 30)
            showSky()
          }}
          onMore={
            bodyCard === 'sun'
              ? shows('sun') ? () => openSolar('sun') : undefined
              : bodyCard.startsWith('sat:')
                ? shows('satellites') ? () => openSolar('satellites') : undefined
                : shows('comets') ? () => openSolar('comets', bodyCard) : undefined
          }
          onClose={() => setBodyCard((cur) => (cur === bodyCard ? null : cur))}
        />
      )}
      {infoId && (
        <SkyInfoSheet
          key={infoId}
          id={infoId}
          ctx={infoCtx}
          onOpen={openAny}
          onCenter={(ra, dec, fov) => {
            lookAtRaDec(ra, dec, fov)
            showSky()
          }}
          onPlan={(pid) => frame(pid)}
          onClose={() => setInfoId((cur) => (cur === infoId ? null : cur))}
        />
      )}
      {sheet === 'telescope' && <TelescopeSheet sqm={sqm} target={work ? { id: work.id, name: work.name, ra: work.ra ?? undefined, dec: work.dec ?? undefined } : selected} obs={obs} horizon={location.horizon} viewingTime={viewingTime} window={model.window} cloudyIn={cloudyIn} tz={tz} hardware={hardware} list={list} bodies={bodies?.bodies} onShow={showPoint} onClose={() => setSheet(null)} />}
      {sheet === 'solar' && (
        <SolarSystemSheet
          initialTab={solarAt.tab}
          initialBody={solarAt.body}
          target={selected}
          obs={obs}
          horizon={location.horizon}
          window={model.window}
          viewingTime={viewingTime}
          optics={model.optics}
          hardware={hardware}
          tz={tz}
          isListed={isListed}
          onList={shows('my-list') ? toList : undefined}
          onShow={showPoint}
          onFrame={frame}
          onClose={() => setSheet(null)}
        />
      )}
      {afterOpen && (
        <AfterSheet
          targets={list.targets}
          today={dateKeyIn(new Date(), tz)}
          imaging={hardware.mode === 'imaging'}
          onOpen={(id) => frame(id)}
          onClose={() => setAfterOpen(false)}
        />
      )}
      {featuresOpen && <FeatureMenu onClose={() => setFeaturesOpen(false)} />}
      {searchOpen && <SkySearch time={viewingTime} obs={obs} targets={model.targets} eqjToHor={model.scene.eqjToHor} onGo={goTo} onClose={() => setSearchOpen(false)} />}
      {(tourOpen || tourSeen === false) && <Tour focus={tourFocus} sky={tourSky} onDone={() => setTourOpen(false)} onMore={() => setTourOpen(true)} />}
      <p className="text-center text-[11px] text-[var(--sp-text-3)]">
        Maxon Sky Explorer · Forecasts: Open-Meteo and 7Timer! · Stars, constellations and borders: d3-celestial (BSD) · NGC/IC objects and shapes: <a href="https://github.com/mattiaverga/OpenNGC" target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">OpenNGC</a> by Mattia Verga (<a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">CC BY-SA 4.0</a>) · More nebulae: Sharpless 1959, Barnard 1927, Lynds 1962 and van den Bergh 1966, via <a href="https://vizier.cds.unistra.fr/" target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">VizieR</a> (CDS) · Moon and planet photos: <a href="https://images.nasa.gov/" target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">NASA</a>, credited on each card · Asteroid images: <a href="https://www.eso.org/public/images/eso2114a/" target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">ESO/M. Kornmesser/Vernazza et al./MISTRAL algorithm (ONERA/CNRS)</a>, and shapes from <a href="https://damit.cuni.cz/" target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">DAMIT</a>, both <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">CC BY 4.0</a> · Comet photos: <a href="https://irsa.ipac.caltech.edu/Missions/ztf.html" target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">Zwicky Transient Facility</a>, via NASA/IPAC IRSA · Object photos when zoomed in, brighter than the eye sees them: Digitized Sky Survey (STScI/NASA, from Palomar and UK Schmidt Telescope plates, colored by CDS, <a href="https://archive.stsci.edu/dss/copyright.html" target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">CC BY-NC-SA 4.0</a>) and Pan-STARRS1 (STScI/MAST), via <a href="https://aladin.cds.unistra.fr/" target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">CDS, Strasbourg</a> · Faint stars: Tycho-2 (ESA), compiled by Big Sky · Comets and asteroids: <a href="https://ssd.jpl.nasa.gov/" target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">NASA/JPL Small-Body Database</a> · Satellite orbits: <a href="https://celestrak.org/" target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">CelesTrak</a>, computed with satellite.js (MIT) · Ephemeris computed in your browser · Light pollution, an estimate you can adjust: <a href="https://doi.org/10.5281/zenodo.23757708" target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">Hotham 2026</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">CC BY 4.0</a>), rescaled to match Globe at Night readings · Place map: Natural Earth and US Census Bureau (public domain)
      </p>
      <footer className="flex justify-center text-[11px] text-[var(--sp-text-3)]"><BuiltBy quiet /></footer>
    </div>
    </PathContext>
  )
}
