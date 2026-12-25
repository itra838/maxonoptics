'use client'
// Pick an observing place on a map of light pollution: drag, zoom, tap. The map is drawn here from our
// own files, so no map service learns where the visitor looks.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { glowNow, loadGlow, skyDarknessAt } from '@/lib/sky-planner/sky-glow'

interface Lines {
  coast: number[][]
  borders: number[][]
  states: number[][]
}
let linesOnce: Promise<Lines> | null = null
const loadLines = () =>
  (linesOnce ??= fetch('/data/place-map.json').then((r) => {
    if (!r.ok) throw new Error('map')
    return r.json() as Promise<Lines>
  }).catch((e) => {
    linesOnce = null
    throw e
  }))

/** Cities to find your way by: name, latitude, longitude, and 0 to show from afar. */
const CITIES: readonly (readonly [string, number, number, number])[] = [
  ['New York', 40.7, -74, 0], ['Los Angeles', 34.05, -118.25, 0], ['Chicago', 41.88, -87.63, 0], ['Houston', 29.76, -95.37, 0], ['Miami', 25.77, -80.2, 0], ['Seattle', 47.6, -122.33, 0], ['Denver', 39.74, -104.98, 0],
  ['Phoenix', 33.45, -112.07, 1], ['Philadelphia', 39.95, -75.16, 2], ['San Antonio', 29.42, -98.49, 2], ['San Diego', 32.72, -117.16, 1], ['Dallas', 32.78, -96.8, 1], ['San Francisco', 37.77, -122.42, 1], ['Portland', 45.52, -122.68, 1], ['Las Vegas', 36.17, -115.14, 1], ['Salt Lake City', 40.76, -111.89, 1], ['Albuquerque', 35.08, -106.65, 1], ['Minneapolis', 44.98, -93.27, 1], ['Kansas City', 39.1, -94.58, 1], ['St. Louis', 38.63, -90.2, 1], ['Atlanta', 33.75, -84.39, 1], ['Washington', 38.9, -77.04, 1], ['Boston', 42.36, -71.06, 1], ['Detroit', 42.33, -83.05, 1], ['New Orleans', 29.95, -90.07, 1], ['Nashville', 36.16, -86.78, 1], ['Charlotte', 35.23, -80.84, 2], ['Pittsburgh', 40.44, -80, 2], ['Buffalo', 42.89, -78.88, 2], ['Cleveland', 41.5, -81.69, 2], ['Columbus', 39.96, -83, 2], ['Indianapolis', 39.77, -86.16, 2], ['Milwaukee', 43.04, -87.91, 2], ['Omaha', 41.26, -95.93, 2], ['Oklahoma City', 35.47, -97.52, 2], ['Austin', 30.27, -97.74, 2], ['El Paso', 31.76, -106.49, 1], ['Tucson', 32.22, -110.97, 2], ['Flagstaff', 35.2, -111.65, 2], ['Boise', 43.62, -116.2, 1], ['Spokane', 47.66, -117.43, 2], ['Billings', 45.78, -108.5, 1], ['Cheyenne', 41.14, -104.82, 2], ['Rapid City', 44.08, -103.23, 2], ['Fargo', 46.88, -96.79, 2], ['Tampa', 27.95, -82.46, 2], ['Jacksonville', 30.33, -81.66, 2], ['Raleigh', 35.78, -78.64, 2], ['Reno', 39.53, -119.81, 2], ['Sacramento', 38.58, -121.49, 2], ['Fresno', 36.74, -119.79, 2], ['Anchorage', 61.22, -149.9, 0], ['Honolulu', 21.31, -157.86, 0], ['Memphis', 35.15, -90.05, 2], ['Portland, ME', 43.66, -70.26, 2],
  ['Toronto', 43.65, -79.38, 1], ['Montreal', 45.5, -73.57, 1], ['Vancouver', 49.28, -123.12, 1], ['Calgary', 51.05, -114.07, 1], ['Mexico City', 19.43, -99.13, 0], ['Monterrey', 25.67, -100.31, 1], ['Bogotá', 4.71, -74.07, 0], ['Lima', -12.05, -77.04, 0], ['Santiago', -33.45, -70.67, 0], ['Buenos Aires', -34.6, -58.38, 0], ['São Paulo', -23.55, -46.63, 0],
  ['London', 51.51, -0.13, 0], ['Paris', 48.86, 2.35, 0], ['Madrid', 40.42, -3.7, 0], ['Rome', 41.9, 12.5, 0], ['Berlin', 52.52, 13.4, 0], ['Warsaw', 52.23, 21.01, 1], ['Stockholm', 59.33, 18.07, 0], ['Oslo', 59.91, 10.75, 1], ['Helsinki', 60.17, 24.94, 1], ['Tallinn', 59.44, 24.75, 2], ['Athens', 37.98, 23.73, 1], ['Istanbul', 41.01, 28.98, 0], ['Dublin', 53.35, -6.26, 1], ['Lisbon', 38.72, -9.14, 1], ['Vienna', 48.21, 16.37, 1],
  ['Cairo', 30.04, 31.24, 0], ['Lagos', 6.52, 3.38, 0], ['Nairobi', -1.29, 36.82, 0], ['Cape Town', -33.92, 18.42, 0], ['Johannesburg', -26.2, 28.05, 1], ['Dubai', 25.2, 55.27, 0], ['Delhi', 28.61, 77.21, 0], ['Mumbai', 19.08, 72.88, 1], ['Bangkok', 13.76, 100.5, 0], ['Singapore', 1.35, 103.82, 1], ['Beijing', 39.9, 116.4, 0], ['Shanghai', 31.23, 121.47, 1], ['Seoul', 37.57, 126.98, 1], ['Tokyo', 35.68, 139.69, 0], ['Manila', 14.6, 120.98, 1], ['Jakarta', -6.2, 106.85, 1], ['Perth', -31.95, 115.86, 0], ['Sydney', -33.87, 151.21, 0], ['Melbourne', -37.81, 144.96, 1], ['Brisbane', -27.47, 153.03, 1], ['Auckland', -36.85, 174.76, 0],
]

const R = Math.PI / 180
const mercator = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (Math.max(-84, Math.min(84, lat)) * R) / 2)) / R
const unmercator = (y: number) => (2 * Math.atan(Math.exp(y * R)) - Math.PI / 2) / R
const wrap = (lon: number) => ((((lon + 180) % 360) + 360) % 360) - 180
/** Widest and closest view, degrees of longitude across. */
const WIDE = 120
const CLOSE = 0.6

interface View {
  lon: number
  /** Mercator, degrees */
  y: number
  /** degrees of longitude across the map */
  span: number
}

export function PlaceMap({ value, onPick }: { value: { lat: number; lon: number } | null; onPick: (p: { lat: number; lon: number }) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [view, setView] = useState<View>(() => (value ? { lon: value.lon, y: mercator(value.lat), span: 12 } : { lon: -97, y: mercator(38.5), span: 58 }))
  const [mark, setMark] = useState(value)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [lines, setLines] = useState<Lines | null>(null)
  const [failed, setFailed] = useState(false)
  const [glowTick, setGlowTick] = useState(0)
  const [dark, setDark] = useState<{ sqm: number; bortle: number } | null>(null)

  useEffect(() => {
    loadLines().then(setLines, () => setFailed(true))
  }, [])
  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  useEffect(() => {
    if (!mark) return
    let stale = false
    void skyDarknessAt(mark.lat, mark.lon).then((d) => !stale && setDark(d))
    return () => {
      stale = true
    }
  }, [mark])

  const scale = size.w / view.span
  const halfY = size.w ? size.h / 2 / scale : 0
  // Light pollution for the part in view, fetched once the view rests.
  useEffect(() => {
    if (!size.w) return
    const id = setTimeout(() => {
      void loadGlow(unmercator(view.y - halfY), unmercator(view.y + halfY), view.lon - view.span / 2, view.lon + view.span / 2).then(() => setGlowTick((t) => t + 1))
    }, 180)
    return () => clearTimeout(id)
  }, [view, size.w, halfY])

  const at = useCallback((px: number, py: number, v: View) => {
    const s = size.w / v.span
    return { lon: v.lon + (px - size.w / 2) / s, y: v.y - (py - size.h / 2) / s }
  }, [size])

  useEffect(() => {
    const el = canvas.current
    const g = el?.getContext('2d')
    if (!el || !g || !size.w) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    el.width = Math.round(size.w * dpr)
    el.height = Math.round(size.h * dpr)
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.fillStyle = '#060913'
    g.fillRect(0, 0, size.w, size.h)
    // Sky glow, sampled every third pixel and smoothed.
    const step = 3
    const gw = Math.ceil(size.w / step)
    const gh = Math.ceil(size.h / step)
    const img = new ImageData(gw, gh)
    for (let j = 0; j < gh; j++) {
      const lat = unmercator(at(0, (j + 0.5) * step, view).y)
      for (let i = 0; i < gw; i++) {
        const sqm = glowNow(lat, wrap(at((i + 0.5) * step, 0, view).lon))
        const k = sqm == null ? 0 : Math.max(0, Math.min(1, (21.9 - sqm) / 4.2))
        const o = (j * gw + i) * 4
        img.data[o] = 6 + 249 * k
        img.data[o + 1] = 9 + 205 * k
        img.data[o + 2] = 19 + 110 * k
        img.data[o + 3] = 255
      }
    }
    const off = document.createElement('canvas')
    off.width = gw
    off.height = gh
    off.getContext('2d')!.putImageData(img, 0, 0)
    g.imageSmoothingEnabled = true
    g.drawImage(off, 0, 0, gw * step, gh * step)

    const X = (lon: number) => size.w / 2 + (((((lon - view.lon + 180) % 360) + 360) % 360) - 180) * scale
    const Y = (lat: number) => size.h / 2 - (mercator(lat) - view.y) * scale
    if (lines) {
      const draw = (set: number[][], color: string, width: number) => {
        g.beginPath()
        for (const l of set) {
          let px = NaN
          for (let i = 0; i < l.length; i += 2) {
            const x = X(l[i] / 100)
            const y = Y(l[i + 1] / 100)
            // A jump across the far side of the world is not a line.
            if (i === 0 || Math.abs(x - px) > 180 * scale) g.moveTo(x, y)
            else g.lineTo(x, y)
            px = x
          }
        }
        g.strokeStyle = color
        g.lineWidth = width
        g.stroke()
      }
      draw(lines.states, 'rgb(148 163 190 / 0.4)', 0.8)
      draw(lines.borders, 'rgb(148 163 190 / 0.65)', 1)
      draw(lines.coast, 'rgb(160 178 210 / 0.8)', 1)
    }
    g.font = '11px ui-sans-serif, system-ui, sans-serif'
    g.textBaseline = 'middle'
    const level = view.span > 70 ? 0 : view.span > 26 ? 1 : 2
    const taken: [number, number, number][] = []
    for (const [name, lat, lon, from] of CITIES) {
      if (from > level) continue
      const x = X(lon)
      const y = Y(lat)
      const w = g.measureText(name).width
      if (x < 0 || x > size.w - 10 || y < 8 || y > size.h - 8) continue
      const left = x + w + 10 > size.w
      const x0 = left ? x - w - 5 : x
      if (taken.some(([a, b, c]) => Math.abs(b - y) < 14 && x0 < a + c + 14 && a < x0 + w + 14)) continue
      taken.push([x0, y, w])
      g.fillStyle = '#e6ecf7'
      g.beginPath()
      g.arc(x, y, 1.8, 0, 7)
      g.fill()
      g.lineWidth = 3
      g.strokeStyle = 'rgb(6 9 19 / 0.85)'
      g.textAlign = left ? 'right' : 'left'
      g.strokeText(name, x + (left ? -5 : 5), y)
      g.fillText(name, x + (left ? -5 : 5), y)
    }
    if (mark) {
      const x = X(mark.lon)
      const y = Y(mark.lat)
      g.lineWidth = 4
      g.strokeStyle = 'rgb(6 9 19 / 0.9)'
      g.beginPath()
      g.arc(x, y, 8, 0, 7)
      g.stroke()
      g.lineWidth = 2
      g.strokeStyle = '#6d9bff'
      g.stroke()
      g.fillStyle = '#fff'
      g.beginPath()
      g.arc(x, y, 2.5, 0, 7)
      g.fill()
    }
  }, [view, size, lines, glowTick, mark, scale, at])

  const zoom = useCallback((f: number, px?: number, py?: number) => {
    setView((v) => {
      const span = Math.max(CLOSE, Math.min(WIDE, v.span * f))
      const p = at(px ?? size.w / 2, py ?? size.h / 2, v)
      const k = span / v.span
      return { lon: wrap(p.lon + (v.lon - p.lon) * k), y: Math.max(-90, Math.min(140, p.y + (v.y - p.y) * k)), span }
    })
  }, [at, size])
  // The page must not scroll while the wheel zooms the map, which needs a listener that may say no.
  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.005), e.clientX - r.left, e.clientY - r.top)
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [zoom])

  const fingers = useRef(new Map<number, { x: number; y: number }>())
  const moved = useRef(0)
  const place = useCallback((lat: number, lon: number) => {
    const p = { lat: Math.round(Math.max(-89.9, Math.min(89.9, lat)) * 1000) / 1000, lon: Math.round(wrap(lon) * 1000) / 1000 }
    setDark(null)
    setMark(p)
  }, [])
  const typed = useMemo(() => (mark ? [String(mark.lat), String(mark.lon)] : ['', '']), [mark])
  const [draft, setDraft] = useState<{ lat?: string; lon?: string }>({})
  const commit = () => {
    if (draft.lat == null && draft.lon == null) return
    const read = (s: string) => Number(s.trim().replace(/[−–]/g, '-').replace(',', '.'))
    const lat = read(draft.lat ?? typed[0])
    const lon = read(draft.lon ?? typed[1])
    if ((draft.lat ?? typed[0]).trim() && (draft.lon ?? typed[1]).trim() && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      place(lat, lon)
      setView((v) => ({ ...v, lon: wrap(lon), y: mercator(lat) }))
      setDraft({})
    }
  }

  return (
    <div>
      <div className="relative">
        <canvas
          ref={canvas}
          role="img"
          aria-label="Map of light pollution. Type a latitude and longitude below to choose a place without the map."
          className="block h-[300px] w-full cursor-crosshair touch-none rounded-xl border border-[var(--sp-border)] bg-[#060913] select-none"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
            moved.current = fingers.current.size > 1 ? 99 : 0
          }}
          onPointerMove={(e) => {
            const f = fingers.current
            const was = f.get(e.pointerId)
            if (!was) return
            const now = { x: e.clientX, y: e.clientY }
            const other = [...f].find(([id]) => id !== e.pointerId)?.[1]
            f.set(e.pointerId, now)
            moved.current += Math.hypot(now.x - was.x, now.y - was.y)
            const share = other ? 0.5 : 1
            const [dx, dy] = [(now.x - was.x) * share, (now.y - was.y) * share]
            if (moved.current > 5) setView((v) => ({ ...v, lon: wrap(v.lon - (dx * v.span) / size.w), y: Math.max(-90, Math.min(140, v.y + (dy * v.span) / size.w)) }))
            if (other) {
              const r = e.currentTarget.getBoundingClientRect()
              const d0 = Math.hypot(was.x - other.x, was.y - other.y)
              const d1 = Math.hypot(now.x - other.x, now.y - other.y)
              if (d0 > 10 && d1 > 10) zoom(d0 / d1, (now.x + other.x) / 2 - r.left, (now.y + other.y) / 2 - r.top)
            }
          }}
          onPointerUp={(e) => {
            const tap = fingers.current.size === 1 && moved.current <= 5
            fingers.current.delete(e.pointerId)
            if (!tap) return
            const r = e.currentTarget.getBoundingClientRect()
            const p = at(e.clientX - r.left, e.clientY - r.top, view)
            place(unmercator(p.y), p.lon)
          }}
          onPointerCancel={(e) => fingers.current.delete(e.pointerId)}
        />
        <div className="absolute top-2 right-2 flex flex-col gap-1">
          <button type="button" className="sp-btn sp-btn-icon" aria-label="Zoom in" onClick={() => zoom(0.5)}><Plus className="size-4" aria-hidden /></button>
          <button type="button" className="sp-btn sp-btn-icon" aria-label="Zoom out" onClick={() => zoom(2)}><Minus className="size-4" aria-hidden /></button>
        </div>
      </div>
      <p className="mt-1.5 text-[12px] text-pretty text-[var(--sp-text-3)]">
        {failed ? 'The border lines could not load. ' : ''}Bright means more light pollution. Drag to move, zoom in, then tap where you observe.
      </p>
      <form
        className="mt-3 flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          commit()
        }}
      >
        {(['lat', 'lon'] as const).map((k, i) => (
          <label key={k} className="block w-[104px]">
            <span className="sp-label">{k === 'lat' ? 'Latitude' : 'Longitude'}</span>
            <input className="sp-input sp-num mt-1" inputMode="text" value={draft[k] ?? typed[i]} placeholder={k === 'lat' ? '40.015' : '-105.27'} onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))} onBlur={commit} />
          </label>
        ))}
        <button type="button" className="sp-btn sp-btn-primary sp-btn-field" disabled={!mark} onClick={() => mark && onPick(mark)}>
          Use this place
        </button>
      </form>
      {mark && dark && (
        <p role="status" className="mt-2 text-[13px] text-[var(--sp-text-2)]">
          Sky here: about <span className="sp-num">Bortle {dark.bortle}</span>, <span className="sp-num">{dark.sqm.toFixed(1)}</span> magnitudes per square arcsecond overhead.
        </p>
      )}
    </div>
  )
}
