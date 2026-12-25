'use client'
// What the sky map draws: a small menu over the map, remembered on this device.
import { useEffect, useRef, useState } from 'react'
import { Layers, Mountain } from 'lucide-react'
import { LAYER_INFO, mapLayers, type MapLayers } from '@/lib/sky-planner/map-layers'

export function LayersMenu({ hasHorizon, hidden, onHorizon }: { hasHorizon: boolean; /** layers whose part the visitor switched off */ hidden: readonly (keyof MapLayers)[]; onHorizon: (() => void) | null }) {
  const layers = mapLayers.use()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      button.current?.focus()
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', key)
    }
  }, [open])
  return (
    <div ref={box} className="relative">
      <button ref={button} type="button" className="sp-btn sp-btn-sm bg-[color-mix(in_srgb,var(--sp-bg)_72%,transparent)] backdrop-blur-sm" aria-expanded={open} aria-controls="sp-layers" onClick={() => setOpen((o) => !o)} aria-label="Map layers" data-tour="layers">
        <Layers className="size-3.5" aria-hidden />
        <span className="hidden sm:inline">Layers</span>
      </button>
      {open && (
        <div id="sp-layers" role="group" aria-label="Map layers" className="sp-fade-in absolute top-full right-0 z-20 mt-1.5 max-h-[calc(62svh-118px)] w-[236px] overflow-y-auto rounded-xl border border-[var(--sp-border-strong)] bg-[var(--sp-panel)] p-1.5 shadow-[0_18px_50px_-12px_rgb(0_0_0_/_0.9)] lg:max-h-none">
          {LAYER_INFO.filter((l) => (l.id !== 'horizon' || hasHorizon) && !hidden.includes(l.id)).map((l) => (
            <label key={l.id} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-[var(--sp-panel-2)] pointer-coarse:py-2">
              <input type="checkbox" className="size-4 shrink-0 accent-[var(--sp-accent)]" checked={layers[l.id]} onChange={(e) => mapLayers.set({ ...layers, [l.id]: e.target.checked })} />
              <span className="min-w-0">
                <span className="block text-[13px]">{l.label}</span>
                <span className="block text-[11.5px] text-[var(--sp-text-3)]">{l.hint}</span>
              </span>
            </label>
          ))}
          {onHorizon && <button
            type="button"
            className="mt-1 flex w-full items-center gap-2.5 border-t border-[var(--sp-border)] px-2 pt-2.5 pb-1.5 text-left text-[13px] text-[var(--sp-accent-hi)]"
            onClick={() => {
              setOpen(false)
              onHorizon()
            }}
          >
            <Mountain className="size-4 shrink-0" aria-hidden />
            {hasHorizon ? 'Change my horizon' : 'Draw my horizon'}
          </button>}
        </div>
      )}
    </div>
  )
}
