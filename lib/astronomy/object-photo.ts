// Real pictures of deep-sky objects for the Sky Explorer's main view: small survey cutouts from CDS
// (hips2fits), north up and east left, faded at the edges so they melt into the sky. Asked for only
// once an object is big enough on screen to be recognised, a few at a time, and kept for the visit.
import { defaultSurvey, SURVEYS } from '@/lib/sky-planner/aladin'

/** Side of the cutout, as a multiple of the object's longest side. */
export const CUTOUT = 1.7
/** Smallest field worth asking for, degrees: closer in, the surveys only show a blur. */
const MIN_FIELD = 2.5 / 60
/** Field of an object's picture across its shorter side, degrees. */
export const cutoutField = (sizeDeg: number) => Math.max(MIN_FIELD, sizeDeg * CUTOUT)
const PIXELS = 480
const AT_ONCE = 3
const KEEP = 60

/** The picture's address and the credit that has to be shown with it. */
export function cutout(raHours: number, decDeg: number, sizeDeg: number, type: string | null, mag?: number | null, [w, h]: readonly [number, number] = [PIXELS, PIXELS]): { url: string; credit: string } {
  const side = cutoutField(sizeDeg)
  const survey = SURVEYS[defaultSurvey(decDeg, { type, sizeDeg, frameDeg: side, mag })]
  // The service takes the field across the longer side.
  const fov = (side * Math.max(w, h)) / Math.min(w, h)
  const q = new URLSearchParams({ hips: survey.id, width: String(w), height: String(h), fov: fov.toFixed(5), projection: 'TAN', coordsys: 'icrs', ra: (raHours * 15).toFixed(5), dec: decDeg.toFixed(5), format: 'jpg' })
  return { url: `https://alasky.cds.unistra.fr/hips-image-services/hips2fits?${q}`, credit: `${survey.credit}, via CDS` }
}
export const cutoutUrl = (...of: Parameters<typeof cutout>) => cutout(...of).url

type Entry = { canvas: HTMLCanvasElement | null; state: 'waiting' | 'loading' | 'done' | 'failed' }

export class ObjectPhotos {
  private all = new Map<string, Entry>()
  private queue: { id: string; url: string }[] = []
  private busy = 0

  constructor(private onLoad: () => void) {}

  /** The object's picture, or null while it is on its way (or can't be had). */
  get(id: string, raHours: number, decDeg: number, sizeDeg: number, type: string | null, mag?: number | null): HTMLCanvasElement | null {
    const e = this.all.get(id)
    if (e) {
      // Most recently used last, so the oldest is dropped first.
      this.all.delete(id)
      this.all.set(id, e)
      return e.canvas
    }
    this.all.set(id, { canvas: null, state: 'waiting' })
    this.queue.push({ id, url: cutoutUrl(raHours, decDeg, sizeDeg, type, mag) })
    this.next()
    return null
  }

  private next() {
    while (this.busy < AT_ONCE && this.queue.length) {
      const job = this.queue.pop()! // latest first: it is the one on screen
      const e = this.all.get(job.id)
      if (!e) continue
      e.state = 'loading'
      this.busy++
      const img = new Image()
      const end = (canvas: HTMLCanvasElement | null) => {
        this.busy--
        e.canvas = canvas
        e.state = canvas ? 'done' : 'failed'
        for (const [id, x] of this.all) {
          if (this.all.size <= KEEP) break
          if (x.state === 'done') this.all.delete(id)
        }
        if (canvas) this.onLoad()
        this.next()
      }
      img.onload = () => end(feather(img))
      img.onerror = () => end(null)
      img.src = job.url
    }
  }
}

function feather(img: HTMLImageElement): HTMLCanvasElement | null {
  const c = document.createElement('canvas')
  c.width = c.height = PIXELS
  const ctx = c.getContext('2d')
  if (!ctx) return null
  ctx.drawImage(img, 0, 0, PIXELS, PIXELS)
  const r = PIXELS / 2
  const g = ctx.createRadialGradient(r, r, r * 0.55, r, r, r)
  g.addColorStop(0, 'rgba(0,0,0,1)')
  g.addColorStop(0.6, 'rgba(0,0,0,0.45)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.globalCompositeOperation = 'destination-in'
  ctx.fillStyle = g
  ctx.fillRect(0, 0, PIXELS, PIXELS)
  return c
}
