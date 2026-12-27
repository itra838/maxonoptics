'use client'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Camera, Crosshair, Eye, Loader2, LocateFixed, MapPin, Mountain, Search } from 'lucide-react'
import { CAMERAS, EYEPIECES, TELESCOPES } from '@/lib/astronomy/catalog'
import { defaultViewingTime, makeObserver } from '@/lib/astronomy/ephemeris'
import { tonightNoon, formatDate, formatTime, fromLocalInputValue, isValidTimeZone, toLocalInputValue } from '@/lib/astronomy/time'
import type { Hardware, PlannerLocation, PlannerProfile } from '@/lib/astronomy/types'
import { skyDarknessAt } from '@/lib/sky-planner/sky-glow'
import { unnamed } from '@/lib/sky-planner/setups'
import { useFeature } from '@/lib/sky-planner/features'
import { IntroVideo } from '@/components/suite/IntroVideo'
import { BrandLockup } from './BrandLockup'
import { HorizonEditor } from './HorizonEditor'
import { PlaceMap } from './PlaceMap'
import { CUSTOM, DEFAULT_DRAFT, draftFromHardware, hardwareFromDraft, type HardwareDraft } from '@/lib/sky-planner/hardware'

interface GeoResult {
  label: string
  lat: number
  lon: number
  timezone: string | null
  bortleEstimate: number
}

const BORTLE: Record<number, string> = {
  1: 'Excellent dark site',
  2: 'Truly dark rural',
  3: 'Rural',
  4: 'Rural / suburban edge',
  5: 'Suburban',
  6: 'Bright suburban',
  7: 'Suburban / urban edge',
  8: 'City',
  9: 'Inner city',
}

type Method = 'zip' | 'city' | 'gps' | 'map'

export function Onboarding({
  initial,
  sent = null,
  about,
  initialStep = 0,
  onDone,
  onCancel,
}: {
  initial: PlannerProfile | null
  /** Gear chosen in the store, filled in on a first visit */
  sent?: Hardware | null
  /** What the tool does, shown on the first visit */
  about: string
  /** 0 location, 1 date & time, 2 hardware */
  initialStep?: number
  onDone: (p: PlannerProfile) => void
  onCancel?: () => void
}) {
  const [step, setStep] = useState(initial ? initialStep : 0)
  const [location, setLocation] = useState<PlannerLocation | null>(initial?.location ?? null)
  const [viewing, setViewing] = useState<string | null>(initial?.viewingTime ?? null)
  const [draft, setDraft] = useState<HardwareDraft>(initial ? draftFromHardware(initial.hardware) : sent ? draftFromHardware(sent) : DEFAULT_DRAFT)

  const steps = ['Location', 'Date & time', 'Hardware']
  const canNext = step === 0 ? !!location : true

  const finish = () => {
    if (!location) return
    onDone({ version: 1, location, viewingTime: viewing, hardware: hardwareFromDraft(draft), updatedAt: new Date().toISOString() })
  }

  return (
    <div className="relative z-10 flex min-h-dvh items-start justify-center px-4 pt-[max(56px,10vh)] pb-10">
      <div className="w-full max-w-[520px]">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-y-3">
          <BrandLockup size="lg" />
          {onCancel && (
            <button type="button" className="sp-btn sp-btn-ghost sp-btn-sm" onClick={onCancel}>
              Cancel
            </button>
          )}
        </div>

        {sent && step < 2 && <p className="mb-5 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-panel)] px-3.5 py-3 text-[13.5px] text-[var(--sp-text-2)]">Your gear from the store is filled in: <b className="font-medium text-[var(--sp-text)]">{sent.label}</b>. We only need your place and time.</p>}
        <ol className="mb-5 flex gap-1.5" aria-label="Setup progress">
          {steps.map((s, i) => (
            <li key={s} className="flex-1">
              <button
                type="button"
                disabled={i > step && !canNext}
                onClick={() => (i <= step || (i === step + 1 && canNext) ? setStep(i) : undefined)}
                className="w-full text-left pointer-coarse:pb-2.5"
                aria-current={i === step ? 'step' : undefined}
              >
                <span
                  className="block h-[3px] rounded-full transition-colors duration-300"
                  style={{ background: i <= step ? 'var(--sp-accent)' : 'var(--sp-border-strong)' }}
                />
                <span className={`mt-2 block text-[12px] font-medium ${i === step ? 'text-[var(--sp-text)]' : 'text-[var(--sp-text-3)]'}`}>
                  {i + 1}. {s}
                </span>
              </button>
            </li>
          ))}
        </ol>

        <div className="sp-panel p-5 shadow-[0_24px_60px_-20px_rgb(0_0_0_/_0.8)] sm:p-7">
          <div key={step} className="sp-step">
            {step === 0 && <LocationStep value={location} onChange={setLocation} />}
            {step === 1 && location && <TimeStep location={location} value={viewing} onChange={setViewing} />}
            {step === 2 && <HardwareStep draft={draft} onChange={setDraft} />}
          </div>
          <div className="mt-7 flex items-center justify-between gap-3">
            <button type="button" className="sp-btn sp-btn-ghost" onClick={() => setStep((s) => s - 1)} disabled={step === 0}>
              Back
            </button>
            {step < 2 ? (
              <button type="button" className="sp-btn sp-btn-primary sp-btn-lg" disabled={!canNext} onClick={() => setStep((s) => s + 1)}>
                Continue
              </button>
            ) : (
              <button type="button" className="sp-btn sp-btn-primary sp-btn-lg" onClick={finish}>
                Show tonight’s sky
              </button>
            )}
          </div>
        </div>
        <p className="mt-4 text-center text-[12px] text-[var(--sp-text-3)]">Saved on this device only. You can edit it any time.</p>
        {!initial && step === 0 && (
          <section className="mt-8 border-t border-[var(--sp-border)] pt-5" aria-labelledby="sp-about-h">
            <h2 id="sp-about-h" className="text-[14px] font-semibold">What Sky Explorer shows you</h2>
            <div className="mt-3 mb-4"><IntroVideo /></div>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-[var(--sp-text-2)]">{about} It is free, with no account.</p>
          </section>
        )}
      </div>
    </div>
  )
}

function StepHeading({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="mb-5">
      <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-balance">{title}</h1>
      <p className="mt-1.5 text-[14px] text-[var(--sp-text-2)]">{sub}</p>
    </div>
  )
}

function LocationStep({ value, onChange }: { value: PlannerLocation | null; onChange: (l: PlannerLocation | null) => void }) {
  const [method, setMethod] = useState<Method>('zip')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<GeoResult[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [drawing, setDrawing] = useState(false)
  const canDraw = useFeature('my-horizon')
  /** typing a name for a place that only has coordinates */
  const [naming, setNaming] = useState(false)
  // How dark the sky is here, from the light pollution map, once a place is chosen.
  useEffect(() => {
    if (!value || value.bortleSource !== 'estimate' || value.sqm != null) return
    let stale = false
    void skyDarknessAt(value.lat, value.lon).then((d) => {
      if (d && !stale) onChange({ ...value, ...d })
    })
    return () => {
      stale = true
    }
  }, [value, onChange])

  const choose = (r: GeoResult) => {
    const tz = r.timezone && isValidTimeZone(r.timezone) ? r.timezone : Intl.DateTimeFormat().resolvedOptions().timeZone
    onChange({ label: r.label, lat: r.lat, lon: r.lon, timezone: tz, bortle: r.bortleEstimate, bortleSource: 'estimate' })
    setResults([])
  }

  const lookup = async (params: string) => {
    setBusy(true)
    setError(null)
    setResults([])
    try {
      const res = await fetch(`/api/geocode?${params}`)
      // A server in trouble may answer with a page instead of data.
      const j = (await res.json().catch(() => null)) as { results?: GeoResult[]; error?: string } | null
      if (!j) throw new Error('Lookup failed. Try again.')
      if (!res.ok) throw new Error(j.error ?? 'Lookup failed. Try again.')
      const list = j.results ?? []
      if (!list.length) setError(method === 'zip' ? 'No match for that ZIP code. Check the digits, or search by city.' : 'No places matched. Try a nearby larger town.')
      else if (list.length === 1) choose(list[0])
      else setResults(list)
    } catch (e) {
      setError(e instanceof Error && !(e instanceof TypeError) ? e.message : 'Lookup failed. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const submit = () => {
    const q = query.trim()
    if (method === 'zip') {
      if (!/^\d{5}$/.test(q)) return setError('Enter a 5-digit US ZIP code.')
      void lookup(`zip=${q}`)
    } else {
      if (q.length < 2) return setError('Type at least 2 characters.')
      void lookup(`q=${encodeURIComponent(q)}`)
    }
  }

  const gps = () => {
    if (!('geolocation' in navigator)) return setError('This browser can’t share its location. Use ZIP or city instead.')
    setBusy(true)
    setError(null)
    navigator.geolocation.getCurrentPosition(
      (pos) => void lookup(`lat=${pos.coords.latitude.toFixed(3)}&lon=${pos.coords.longitude.toFixed(3)}`).then(() => undefined),
      (err) => {
        setBusy(false)
        setError(err.code === err.PERMISSION_DENIED ? 'Location permission was declined. Use ZIP or city instead.' : 'Couldn’t get your position. Try again or use ZIP.')
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 },
    )
  }

  return (
    <div>
      <StepHeading title="Where are you observing?" sub="Weather, twilight and what’s above your horizon all depend on it." />
      <div className="sp-seg mb-4" role="radiogroup" aria-label="Find location by">
        {(
          [
            ['zip', 'US ZIP'],
            ['city', 'City'],
            ['gps', 'My location'],
            ['map', 'Map'],
          ] as const
        ).map(([m, label]) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={method === m}
            onClick={() => {
              setMethod(m)
              setError(null)
              setResults([])
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {method === 'map' ? (
        <PlaceMap value={value} onPick={(p) => void lookup(`lat=${p.lat.toFixed(3)}&lon=${p.lon.toFixed(3)}`)} />
      ) : method === 'gps' ? (
        <button type="button" className="sp-btn w-full sp-btn-lg" onClick={gps} disabled={busy}>
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <LocateFixed className="size-4" aria-hidden />}
          Use this device’s location
        </button>
      ) : (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <label className="sr-only" htmlFor="sp-loc">
            {method === 'zip' ? 'ZIP code' : 'City'}
          </label>
          <input
            id="sp-loc"
            className="sp-input"
            inputMode={method === 'zip' ? 'numeric' : 'text'}
            autoComplete={method === 'zip' ? 'postal-code' : 'address-level2'}
            maxLength={method === 'zip' ? 5 : 80}
            placeholder={method === 'zip' ? 'e.g. 80301' : 'e.g. Flagstaff'}
            value={query}
            onChange={(e) => setQuery(method === 'zip' ? e.target.value.replace(/\D/g, '') : e.target.value)}
          />
          <button type="submit" className="sp-btn sp-btn-primary sp-btn-field shrink-0" disabled={busy}>
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Search className="size-4" aria-hidden />}
            Find
          </button>
        </form>
      )}

      {error && (
        <p role="alert" className="mt-3 text-[13px] text-[var(--sp-bad)]">
          {error}
        </p>
      )}

      {results.length > 1 && (
        <ul className="mt-3 max-h-52 overflow-auto rounded-lg border border-[var(--sp-border)]" aria-label="Matching places">
          {results.map((r) => (
            <li key={`${r.lat},${r.lon}`}>
              <button type="button" className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-[var(--sp-panel-2)]" onClick={() => choose(r)}>
                <span className="min-w-0 sm:truncate">{r.label}</span>
                <span className="sp-num hidden shrink-0 text-[12px] sm:inline text-[var(--sp-text-3)]">
                  {r.lat.toFixed(2)}, {r.lon.toFixed(2)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {value && (
        <div className="sp-fade-in mt-5 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-bg)] p-4">
          <div className="flex items-start gap-3">
            <MapPin className="mt-0.5 size-4 shrink-0 text-[var(--sp-accent-hi)]" aria-hidden />
            <div className="min-w-0 flex-1">
              {unnamed(value.label) || naming ? (
                <input key={`${value.lat},${value.lon}`} className="sp-input" aria-label="Name this place" placeholder="Name this place" maxLength={60} defaultValue={unnamed(value.label) ? '' : value.label} onFocus={() => setNaming(true)} onBlur={(e) => { setNaming(false); if (e.target.value.trim()) onChange({ ...value, label: e.target.value.trim() }) }} />
              ) : (
                <div className="font-medium sm:truncate">{value.label}</div>
              )}
              <div className="sp-num mt-0.5 text-[12px] text-[var(--sp-text-3)]">
                {value.lat.toFixed(3)}°, {value.lon.toFixed(3)}° · {value.timezone}
              </div>
            </div>
          </div>
          <label className="mt-4 block">
            <span className="sp-label">Sky brightness{value.bortleSource === 'estimate' ? ' (estimated, adjust if you know it)' : ''}</span>
            <select
              className="sp-select mt-1.5"
              value={value.bortle}
              onChange={(e) => onChange({ ...value, bortle: Number(e.target.value), bortleSource: 'user', sqm: undefined })}
            >
              {Object.entries(BORTLE).map(([b, label]) => (
                <option key={b} value={b}>
                  Bortle {b}: {label}
                </option>
              ))}
            </select>
          </label>
          <p className="mt-1.5 text-[12px] text-[var(--sp-text-3)]">
            {value.bortleSource === 'user' ? (
              <button type="button" className="underline underline-offset-2" onClick={() => onChange({ ...value, bortleSource: 'estimate', sqm: undefined })}>
                Use the light pollution map’s estimate instead
              </button>
            ) : value.sqm != null ? (
              <>From a world map of light pollution: about <span className="sp-num">{value.sqm.toFixed(1)}</span> magnitudes per square arcsecond overhead. It is usually within one class.</>
            ) : (
              'A rough guess until the light pollution map loads.'
            )}
          </p>
          {canDraw && <button type="button" className="sp-btn sp-btn-sm mt-3" onClick={() => setDrawing(true)}>
            <Mountain className="size-3.5" aria-hidden />
            {value.horizon ? 'Change my horizon' : 'Draw my horizon: trees and roofs'}
          </button>}
        </div>
      )}
      {drawing && value && <HorizonEditor value={value.horizon ?? null} place={value.label} onSave={(h) => onChange({ ...value, horizon: h ?? undefined })} onClose={() => setDrawing(false)} />}
    </div>
  )
}

function TimeStep({ location, value, onChange }: { location: PlannerLocation; value: string | null; onChange: (v: string | null) => void }) {
  const tz = location.timezone
  const now = useMemo(() => new Date(), [])
  const dusk = useMemo(() => defaultViewingTime(tonightNoon(now, tz), makeObserver(location.lat, location.lon)), [now, tz, location.lat, location.lon])
  const custom = value !== null
  const customDate = value ? new Date(value) : dusk
  return (
    <div>
      <StepHeading title="When will you be out?" sub="Most observers start at astronomical dusk, when the sky is fully dark." />
      <div className="grid gap-2.5" role="radiogroup" aria-label="Viewing time">
        <button type="button" role="radio" aria-checked={!custom} className="sp-choice" onClick={() => onChange(null)}>
          <span className="min-w-0">
            <span className="block font-medium">Tonight at astronomical dusk</span>
            <span className="sp-num mt-0.5 block text-[13px] text-[var(--sp-text-2)]">
              {formatDate(dusk, tz)} · {formatTime(dusk, tz)}
            </span>
          </span>
        </button>
        <button type="button" role="radio" aria-checked={custom} className="sp-choice" onClick={() => onChange(dusk.toISOString())}>
          <span className="block font-medium">Pick a date and time</span>
        </button>
      </div>
      {custom && (
        <label className="sp-fade-in mt-4 block">
          <span className="sp-label">Local time at {location.label}</span>
          <input
            type="datetime-local"
            className="sp-input sp-num mt-1.5"
            value={toLocalInputValue(customDate, tz)}
            min={toLocalInputValue(new Date(now.getTime() - 86400000), tz)}
            onChange={(e) => {
              const d = fromLocalInputValue(e.target.value, tz)
              if (d) onChange(d.toISOString())
            }}
          />
          <span className="mt-1.5 block text-[12px] text-[var(--sp-text-3)]">Live forecasts reach about 3 days for seeing and 7 days for clouds.</span>
        </label>
      )}
    </div>
  )
}

function Choice({ checked, onSelect, icon, title, sub }: { checked: boolean; onSelect: () => void; icon: ReactNode; title: string; sub: string }) {
  return (
    <button type="button" role="radio" aria-checked={checked} className="sp-choice" onClick={onSelect}>
      <span className="mt-0.5 text-[var(--sp-accent-hi)]">{icon}</span>
      <span>
        <span className="block font-medium">{title}</span>
        <span className="mt-0.5 block text-[13px] text-[var(--sp-text-2)]">{sub}</span>
      </span>
    </button>
  )
}

function NumField({ label, unit, value, onChange, step = 1 }: { label: string; unit: string; value: number; onChange: (n: number) => void; step?: number }) {
  return (
    <label className="block">
      <span className="sp-label">{label}</span>
      <span className="relative mt-1.5 block">
        <input type="number" inputMode="decimal" min={0} step={step} className="sp-input sp-num pr-12" value={Number.isFinite(value) ? value : ''} onChange={(e) => onChange(Number(e.target.value))} />
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[12px] text-[var(--sp-text-3)]">{unit}</span>
      </span>
    </label>
  )
}

function HardwareStep({ draft, onChange }: { draft: HardwareDraft; onChange: (d: HardwareDraft) => void }) {
  const set = (p: Partial<HardwareDraft>) => onChange({ ...draft, ...p })
  const scope = TELESCOPES.find((t) => t.id === draft.telescopeId)
  const smart = !!scope?.integratedCameraId
  return (
    <div>
      <StepHeading title="What will you observe with?" sub="We use it for magnification, framing and which targets your gear can really show." />
      <div className="grid gap-2.5" role="radiogroup" aria-label="Observing mode">
        <Choice checked={draft.kind === 'visual'} onSelect={() => set({ kind: 'visual', telescopeId: smart ? 'dob-203' : draft.telescopeId })} icon={<Eye className="size-4" />} title="Telescope, visual" sub="Looking through an eyepiece" />
        <Choice checked={draft.kind === 'imaging'} onSelect={() => set({ kind: 'imaging' })} icon={<Camera className="size-4" />} title="Telescope, astrophotography" sub="Camera, smart telescope or lens on a tracker" />
        <Choice checked={draft.kind === 'none'} onSelect={() => set({ kind: 'none' })} icon={<Crosshair className="size-4" />} title="No gear yet" sub="Naked eye, or considering a first telescope" />
      </div>

      {draft.kind !== 'none' && (
        <div className="sp-fade-in mt-5 grid gap-4">
          <label className="block">
            <span className="sp-label">Telescope or lens</span>
            <select className="sp-select mt-1.5" value={draft.telescopeId} onChange={(e) => set({ telescopeId: e.target.value })}>
              {TELESCOPES.filter((t) => draft.kind === 'imaging' || !t.integratedCameraId).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.detail})
                </option>
              ))}
              <option value={CUSTOM}>{draft.from ? draft.from.label.split(' · ')[0] : 'Custom aperture and focal length…'}</option>
            </select>
          </label>
          {draft.telescopeId === CUSTOM && (
            <div className="grid grid-cols-2 gap-3">
              <NumField label="Aperture" unit="mm" value={draft.apertureMm} onChange={(n) => set({ apertureMm: n })} />
              <NumField label="Focal length" unit="mm" value={draft.focalLengthMm} onChange={(n) => set({ focalLengthMm: n })} />
            </div>
          )}
          {draft.kind === 'visual' && (
            <label className="block">
              <span className="sp-label">Eyepiece</span>
              <select className="sp-select mt-1.5" value={draft.eyepieceId} onChange={(e) => set({ eyepieceId: e.target.value })}>
                {EYEPIECES.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} ({e.afovDeg}° apparent field)
                  </option>
                ))}
              </select>
            </label>
          )}
          {draft.kind === 'imaging' && !smart && (
            <>
              <label className="block">
                <span className="sp-label">Camera</span>
                <select className="sp-select mt-1.5" value={draft.cameraId} onChange={(e) => set({ cameraId: e.target.value })}>
                  {CAMERAS.filter((c) => !c.builtIn).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.detail})
                    </option>
                  ))}
                  <option value={CUSTOM}>{(draft.from?.mode === 'imaging' && draft.from.label.split(' · ')[1]) || 'Custom pixel size and resolution…'}</option>
                </select>
              </label>
              {draft.cameraId === CUSTOM && (
                <div className="grid grid-cols-3 gap-3">
                  <NumField label="Pixel size" unit="µm" step={0.01} value={draft.pixelUm} onChange={(n) => set({ pixelUm: n })} />
                  <NumField label="Width" unit="px" value={draft.sensorWidthPx} onChange={(n) => set({ sensorWidthPx: n })} />
                  <NumField label="Height" unit="px" value={draft.sensorHeightPx} onChange={(n) => set({ sensorHeightPx: n })} />
                </div>
              )}
            </>
          )}
          {smart && draft.kind === 'imaging' && <p className="text-[13px] text-[var(--sp-text-2)]">Built-in camera: 2.9 µm pixels, 1920 × 1080.</p>}
        </div>
      )}
    </div>
  )
}
