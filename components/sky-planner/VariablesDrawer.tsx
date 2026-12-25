'use client'
import { RotateCcw, X } from 'lucide-react'
import { VARIABLE_META, levelToBortle } from '@/lib/astronomy/sky-variables'
import type { SkyVariableKey, SkyVariables } from '@/lib/astronomy/types'

const ORDER: SkyVariableKey[] = ['cloudinessLevel', 'lightPollutionLevel', 'seeingLevel', 'moonGlowLevel', 'transparencyLevel', 'humidityHazeLevel']

interface Preset {
  label: string
  /** only for people with a camera */
  camera?: boolean
  apply: (v: SkyVariables) => Partial<SkyVariables>
}

const PRESETS: Preset[] = [
  { label: 'Drive to Bortle 2', apply: () => ({ lightPollutionLevel: 2.1 }) },
  // A dual-band filter passes Hα/OIII and rejects most skyglow and moonlight for emission targets.
  { label: 'With a dual-band filter', camera: true, apply: (v) => ({ lightPollutionLevel: Math.max(1, v.lightPollutionLevel * 0.35), moonGlowLevel: Math.max(1, v.moonGlowLevel * 0.4) }) },
  { label: 'Clear night', apply: () => ({ cloudinessLevel: 1, humidityHazeLevel: 2, transparencyLevel: 9 }) },
  { label: 'Full Moon', apply: () => ({ moonGlowLevel: 10 }) },
]

export function VariablesDrawer({
  open,
  imaging,
  auto,
  values,
  overrides,
  onChange,
  onReset,
  onClose,
}: {
  open: boolean
  /** filters only help cameras */
  imaging: boolean
  auto: SkyVariables
  values: SkyVariables
  overrides: Partial<SkyVariables>
  onChange: (p: Partial<SkyVariables>) => void
  onReset: () => void
  onClose: () => void
}) {
  const changed = Object.keys(overrides).length > 0
  return (
    <aside
      id="sp-variables"
      aria-label="Sky simulator variables"
      data-open={open}
      inert={!open}
      className="sp-drawer absolute right-3 bottom-3 left-3 z-20 max-h-[60%] overflow-y-auto overscroll-contain rounded-xl border border-[var(--sp-border-strong)] bg-[color-mix(in_srgb,var(--sp-panel)_94%,transparent)] px-4 pb-4 shadow-[0_18px_40px_-12px_rgb(0_0_0_/_0.8)] backdrop-blur-md md:top-14 md:bottom-3 md:left-auto md:max-h-none md:w-[320px]"
    >
      <div className="sticky top-0 z-10 -mx-4 flex items-center justify-between bg-[var(--sp-panel)] px-4 pt-3 pb-1">
        <h2 className="text-[14px] font-semibold">Sky simulator</h2>
        <div className="flex items-center gap-1">
          <button type="button" className="sp-btn sp-btn-ghost sp-btn-sm" onClick={onReset} disabled={!changed}>
            <RotateCcw className="size-3.5" aria-hidden />
            Live values
          </button>
          <button type="button" className="sp-btn sp-btn-ghost sp-btn-icon" onClick={onClose} aria-label="Close simulator">
            <X className="size-4" aria-hidden />
          </button>
        </div>
      </div>
      <p className="mt-1 text-[12px] text-[var(--sp-text-3)] max-md:hidden">Each scale runs 1–10 and redraws the sky instantly. Target ranking follows.</p>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {PRESETS.filter((p) => imaging || !p.camera).map((p) => (
          <button key={p.label} type="button" className="sp-btn sp-btn-sm" onClick={() => onChange(p.apply(values))}>
            {p.label}
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-3.5">
        {ORDER.map((key) => {
          const meta = VARIABLE_META[key]
          const v = values[key]
          const isOverride = key in overrides
          return (
            <label key={key} className="block">
              <span className="flex items-baseline justify-between gap-2">
                <span className="text-[13px] font-medium">{meta.label}</span>
                <span className="sp-num text-[12px] text-[var(--sp-text-2)]">
                  {key === 'lightPollutionLevel' && <span className="text-[var(--sp-text-3)]">Bortle {levelToBortle(v)} · </span>}
                  {v.toFixed(1)}
                  {isOverride && <span className="text-[var(--sp-text-3)]"> (live {auto[key].toFixed(1)})</span>}
                </span>
              </span>
              <input
                type="range"
                className="sp-range mt-1"
                min={1}
                max={10}
                step={0.1}
                value={v}
                style={{ '--fill': `${((v - 1) / 9) * 100}%` } as React.CSSProperties}
                onChange={(e) => onChange({ [key]: Number(e.target.value) })}
                aria-valuetext={`${meta.label} ${v.toFixed(1)} of 10`}
              />
              <span className="flex justify-between text-[11px] text-[var(--sp-text-3)]">
                <span>{meta.low}</span>
                <span>{meta.high}</span>
              </span>
            </label>
          )
        })}
      </div>
    </aside>
  )
}
