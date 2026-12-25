// Runs the measuring away from the page, so it stays usable while a large photo is worked on.
// Nothing here talks to the network: photos come from the visitor's disk and stay in this tab.
import { readCamera, type CameraProblem, type CameraReading } from './camera'
import { readMask, type MaskReading } from './focus'
import { PhotoError, loadPhoto } from './load'
import { readRing, type RingProblem, type RingReading } from './mirrors'
import type { Frame } from './night'
import { factsOf, measurePlane, noisePlane, type Facts, type Photo, type Plane } from './photo'
import { curvesOf, cut, drawPart, type Picture } from './picture'
import { brightest, centerOn, frameOf, needsBrightening, reportOn, type Report } from './report'
import { saturationOf } from './stars'

export interface StarView { picture: Picture; /** Middle of the view in the photo */ x: number; y: number; /** Half its width, photo pixels */ r: number }
export interface StarPhoto { name: string; width: number; height: number; facts: Facts; picture: Picture }
export interface CameraFile { name: string; facts: Facts; level: number; white: number }
export interface Calls {
  open: { args: { file: File; brighten: boolean | null }; out: { report: Report; brighten: boolean } }
  star: { args: { file: File }; out: StarPhoto }
  mask: { args: { file: File; at: { x: number; y: number } | null }; out: { view: StarView; reading: MaskReading | null } }
  ring: { args: { file: File; at: { x: number; y: number } | null }; out: { view: StarView; reading: RingReading | RingProblem } }
  frame: { args: { file: File }; out: Frame }
  level: { args: { file: File }; out: CameraFile }
  camera: { args: { flats: [File, File]; darks: [File, File]; full: number }; out: CameraReading | CameraProblem }
  loupe: { args: { file: File; brighten: boolean; x: number; y: number; r: number; size: number }; out: StarView }
}
export type Request = { [K in keyof Calls]: { id: number; call: K; args: Calls[K]['args'] } }[keyof Calls]
export type Reply = { id: number; out?: unknown; error?: string }

// The page has several checks open side by side, so each call names its photo. The latest one stays in memory.
let last: { file: File; photo: Photo; plane?: Plane } | null = null

const read = async (file: File) => loadPhoto(file.name, await file.arrayBuffer())
async function opened(file: File) {
  if (last?.file !== file) {
    last = null
    last = { file, photo: await read(file) }
  }
  return last
}
async function measured(file: File): Promise<{ photo: Photo; plane: Plane }> {
  const l = await opened(file)
  return { photo: l.photo, plane: (l.plane ??= measurePlane(l.photo)) }
}
function look(p: Photo, x: number, y: number, r: number, size = 2 * r + 1, brighten = needsBrightening(p)): StarView {
  const w = 2 * r + 1
  const X = Math.round(x), Y = Math.round(y)
  return { picture: drawPart(p, curvesOf(p, brighten), X - r, Y - r, w, w, Math.min(size, 900)), x: X, y: Y, r }
}

const run: { [K in keyof Calls]: (a: Calls[K]['args']) => Promise<Calls[K]['out']> } = {
  async open({ file, brighten }) {
    const l = await opened(file)
    const bright = brighten ?? needsBrightening(l.photo)
    const made = reportOn(l.photo, bright)
    l.plane = made.plane
    return { report: made.report, brighten: bright }
  },
  async star({ file }) {
    const { photo: p } = await opened(file)
    return { name: p.name, width: p.width, height: p.height, facts: factsOf(p.header), picture: drawPart(p, curvesOf(p, needsBrightening(p)), 0, 0, p.width, p.height, Math.min(p.width, 1200)) }
  },
  async mask({ file, at }) {
    const { photo: p, plane: q } = await measured(file)
    const c = at ? centerOn(q, at.x, at.y, 40) : brightest(q)
    const r = Math.min(160, Math.floor(Math.min(c.x, c.y, p.width - 1 - c.x, p.height - 1 - c.y)) - 1)
    if (r < 50) throw new PhotoError('This star is too close to the edge. Its spikes are cut off, so choose another or center it.')
    return { view: look(p, c.x, c.y, r), reading: readMask(cut(q, c.x, c.y, r)!) }
  },
  async ring({ file, at }) {
    const { photo: p, plane: q } = await measured(file)
    let c = at ? centerOn(q, at.x, at.y, 60) : brightest(q)
    const room = () => Math.floor(Math.min(c.x, c.y, p.width - 1 - c.x, p.height - 1 - c.y)) - 1
    let most = room(), centered = false
    if (most < 24) throw new PhotoError('This star is too close to the edge. Center it and take the photo again.')
    // The size of the ring is not known beforehand, so the cut-out grows until the ring fits with room to spare.
    for (let r = Math.min(48, most); ; r = Math.min(most, Math.round(r * 1.6))) {
      let reading = readRing(cut(q, c.x, c.y, r)!)
      if (typeof reading === 'object' && !centered) {
        // The first guess can sit on the brightest side of the ring. Move to the middle of the ring once.
        centered = true
        c = { x: Math.round(c.x) + reading.outer.x - r, y: Math.round(c.y) + reading.outer.y - r }
        most = room()
        r = Math.min(r, most)
        if (r < 24) throw new PhotoError('This star is too close to the edge. Center it and take the photo again.')
        reading = readRing(cut(q, c.x, c.y, r)!)
      }
      const fits = typeof reading === 'object' ? reading.outer.r < r * 0.62 : reading !== 'cut' && r > 100
      if (fits || r === most || r > 700) return { view: look(p, c.x, c.y, r), reading }
    }
  },
  frame: async ({ file }) => frameOf(await read(file)),
  async level({ file }) {
    const p = await read(file), q = noisePlane(p)
    let t = 0, n = 0
    for (let i = 0; i < q.data.length; i += 97) { t += q.data[i]; n++ }
    return { name: p.name, facts: factsOf(p.header), level: t / n, white: Math.min(p.white, saturationOf(q, p.white) / 0.985) }
  },
  async camera({ flats, darks, full }) {
    const q: Plane[] = []
    for (const f of [...flats, ...darks]) q.push(noisePlane(await read(f)))
    return readCamera([q[0], q[1]], [q[2], q[3]], full)
  },
  loupe: async ({ file, brighten, x, y, r, size }) => look((await opened(file)).photo, x, y, r, size, brighten),
}

let queue: Promise<void> = Promise.resolve()
self.onmessage = (e: MessageEvent<Request>) => {
  const { id, call, args } = e.data
  // One after the other: two large photos at once could use up the memory.
  queue = queue.then(async () => {
    const reply: Reply = { id }
    try {
      reply.out = await (run[call] as (a: unknown) => Promise<unknown>)(args)
    } catch (err) {
      reply.error = err instanceof PhotoError ? err.message : err instanceof RangeError ? 'This photo needs more memory than the browser has free. Close other tabs, or save it at half size.' : 'Something went wrong while measuring this photo.'
    }
    self.postMessage(reply)
  })
}
