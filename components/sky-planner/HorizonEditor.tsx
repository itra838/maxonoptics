'use client'
// "My horizon": draw how high the trees, roofs and hills around you reach, or load a horizon file.
// Lists, best times, charts and the sky view then only count what clears it.
import { useEffect, useRef, useState } from 'react'
import { Download, FolderOpen, RotateCcw, X } from 'lucide-react'
import { fromBins, horizonBins, horizonFile, parseHorizonFile, type HorizonPoint } from '@/lib/astronomy/horizon'

const N = 120
const STEP = 360 / N
const TOP = 80
const W = 720
const H = 240
const PAD = { l: 34, r: 8, t: 8, b: 24 }
const AX = (az: number) => PAD.l + (az / 360) * (W - PAD.l - PAD.r)
const Y = (alt: number) => PAD.t + (1 - Math.min(TOP, alt) / TOP) * (H - PAD.t - PAD.b)
const DIRS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']

export function HorizonEditor({ value, place, onSave, onClose }: { value: HorizonPoint[] | null; place: string; onSave: (h: HorizonPoint[] | null) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const last = useRef<{ i: number; alt: number } | null>(null)
  const [bins, setBins] = useState(() => horizonBins(value, N))
  /** a loaded file is kept as it came until something is drawn over it */
  const [exact, setExact] = useState<HorizonPoint[] | null>(value)
  const [note, setNote] = useState<{ bad: boolean; text: string } | null>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])

  const edit = (next: (b: number[]) => number[]) => {
    setExact(null)
    setNote(null)
    setBins(next)
  }
  const draw = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect()
    const az = (((e.clientX - r.left) / r.width) * W - PAD.l) / (W - PAD.l - PAD.r)
    const up = 1 - (((e.clientY - r.top) / r.height) * H - PAD.t) / (H - PAD.t - PAD.b)
    const i = Math.max(0, Math.min(N - 1, Math.floor(az * N)))
    const alt = Math.round(Math.max(0, Math.min(1, up)) * TOP)
    const from = last.current ?? { i, alt }
    last.current = { i, alt }
    edit((b) => {
      const out = [...b]
      const n = Math.abs(i - from.i)
      for (let k = 0; k <= n; k++) out[from.i + Math.sign(i - from.i) * k] = n ? Math.round(from.alt + ((alt - from.alt) * k) / n) : alt
      return out
    })
  }
  const load = async (f: File | undefined) => {
    if (!f) return
    if (f.size > 2_000_000) return setNote({ bad: true, text: 'This file is far too big for a horizon file.' })
    const got = parseHorizonFile(await f.text())
    if (!got.ok) return setNote({ bad: true, text: got.error })
    setExact(got.points)
    setBins(horizonBins(got.points, N))
    setNote({ bad: false, text: `Loaded ${got.points.length} directions from ${f.name}.` })
  }
  const current = exact ?? fromBins(bins)
  const save = () => {
    const url = URL.createObjectURL(new Blob([horizonFile(current ?? [[0, 0]])], { type: 'text/plain' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'my-horizon.hrz'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }
  // Every direction field covers the piece of sky halfway to its neighbours.
  const span = (d: number) => Array.from({ length: N }, (_, i) => i).filter((i) => Math.abs(((((i + 0.5) * STEP - d * 22.5) % 360) + 540) % 360 - 180) <= 11.25)
  const outline = `M${AX(0)},${Y(0)}` + bins.map((b, i) => `L${AX(i * STEP).toFixed(1)},${Y(b).toFixed(1)}`).join('') + `L${AX(360)},${Y(bins[0]).toFixed(1)}L${AX(360)},${Y(0)}Z`

  return (
    <dialog
      ref={ref}
      aria-labelledby="sp-hz-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
      className="sp-sheet m-auto w-[min(820px,calc(100vw-24px))] rounded-2xl border border-[var(--sp-border-strong)] bg-[var(--sp-panel)] p-0 text-[var(--sp-text)] shadow-[0_30px_80px_-20px_rgb(0_0_0_/_0.9)]"
    >
      <header className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-[var(--sp-border)] bg-[var(--sp-panel)] px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <h2 id="sp-hz-title" className="text-[18px] font-semibold tracking-[-0.01em]">My horizon</h2>
          <p className="text-[12.5px] text-[var(--sp-text-3)]">{place}</p>
        </div>
        <button type="button" onClick={() => ref.current?.close()} aria-label="Close" className="sp-btn sp-btn-icon shrink-0">
          <X className="size-4" aria-hidden />
        </button>
      </header>
      <div className="p-4 sm:p-5">
        <p className="text-[13.5px] text-pretty text-[var(--sp-text-2)]">
          Draw the tops of the trees, roofs and hills around you. Targets then count only once they clear them: in the lists, best times and charts, and in the sky view. A fist held at arm’s length is about 10° tall.
        </p>
        <div className="relative mt-3">
        <svg
          ref={svg}
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="block h-[240px] w-full cursor-crosshair touch-none rounded-xl border border-[var(--sp-border)] bg-[var(--sp-bg)] select-none"
          aria-hidden
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            last.current = null
            draw(e)
          }}
          onPointerMove={(e) => e.buttons && last.current && draw(e)}
          onPointerUp={() => (last.current = null)}
          onPointerCancel={() => (last.current = null)}
        >
          {[0, 20, 40, 60, 80].map((a) => (
            <line key={a} x1={PAD.l} x2={W - PAD.r} y1={Y(a)} y2={Y(a)} stroke="var(--sp-border)" vectorEffect="non-scaling-stroke" />
          ))}
          {[0, 90, 180, 270, 360].map((a) => (
            <line key={a} x1={AX(a)} x2={AX(a)} y1={PAD.t} y2={H - PAD.b} stroke="var(--sp-border)" vectorEffect="non-scaling-stroke" />
          ))}
          <path d={outline} fill="color-mix(in srgb, #4f86f7 26%, var(--sp-panel-2))" stroke="#4f86f7" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </svg>
          {/* Names outside the drawing, so they keep their shape when it stretches. */}
          {[0, 20, 40, 60].map((a) => (
            <span key={a} aria-hidden className="sp-num pointer-events-none absolute left-1.5 -translate-y-1/2 text-[10.5px] text-[var(--sp-text-3)]" style={{ top: Y(a) }}>{a}°</span>
          ))}
        </div>
        <div className="sp-num flex justify-between pr-1 pl-[4%] text-[11.5px] text-[var(--sp-text-2)]" aria-hidden>
          {['North', 'East', 'South', 'West', 'North'].map((d, i) => (
            <span key={i}>{d}</span>
          ))}
        </div>
        <p className="mt-1 text-[11.5px] text-[var(--sp-text-3)]">Drag along the skyline from left to right.</p>

        <details className="mt-3">
          <summary className="cursor-pointer text-[13px] text-[var(--sp-text-2)]">Type the heights instead</summary>
          <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-8">
            {DIRS.map((d, k) => {
              const own = span(k)
              const top = Math.round(Math.max(...own.map((i) => bins[i])))
              return (
                <label key={d} className="block">
                  <span className="sp-label">{d}</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={90}
                    className="sp-input sp-num mt-1"
                    value={top}
                    aria-label={`Height to the ${d}, degrees`}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => {
                      const v = Math.max(0, Math.min(90, Math.round(Number(e.target.value) || 0)))
                      edit((b) => b.map((x, i) => (own.includes(i) ? v : x)))
                    }}
                  />
                </label>
              )
            })}
          </div>
        </details>

        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className="sp-btn sp-btn-sm" onClick={() => file.current?.click()}>
            <FolderOpen className="size-3.5" aria-hidden /> Load a horizon file
          </button>
          <button type="button" className="sp-btn sp-btn-sm" onClick={save} disabled={!current}>
            <Download className="size-3.5" aria-hidden /> Save as a file
          </button>
          <button type="button" className="sp-btn sp-btn-sm" onClick={() => edit(() => Array<number>(N).fill(0))} disabled={!current}>
            <RotateCcw className="size-3.5" aria-hidden /> Clear
          </button>
          <input
            ref={file}
            type="file"
            accept=".hrz,.hzn,.txt,.csv,text/plain"
            className="hidden"
            onChange={(e) => {
              void load(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </div>
        <p className="mt-2 text-[11.5px] text-[var(--sp-text-3)]">The file is plain text with a direction and a height on each line, the layout N.I.N.A. uses for custom horizons. It stays on this device.</p>
        {note && (
          <p role={note.bad ? 'alert' : 'status'} className="mt-2 text-[12.5px]" style={{ color: note.bad ? 'var(--sp-bad)' : 'var(--sp-text-2)' }}>
            {note.text}
          </p>
        )}
        <div className="mt-4 flex justify-end gap-2 border-t border-[var(--sp-border)] pt-4">
          <button type="button" className="sp-btn" onClick={() => ref.current?.close()}>
            Cancel
          </button>
          <button
            type="button"
            className="sp-btn sp-btn-primary"
            onClick={() => {
              onSave(current)
              ref.current?.close()
            }}
          >
            Use this horizon
          </button>
        </div>
      </div>
    </dialog>
  )
}
