// One set of gear for the whole site: turns what Sky Explorer knows into My rig entries, and a rig or a product
// back into what Sky Explorer plans with. Nothing moves until the visitor presses a button.
import type { Hardware } from '@/lib/astronomy/types'
import { TELESCOPES } from '@/lib/astronomy/catalog'
import { boxEyepieces } from '@/lib/store/box'
import { isCooled, isMono, n, type Design, type StoreItem } from '@/lib/store/item'
import { ownGear, type OwnGear } from '@/lib/store/own'

const DESIGN: [prefix: string, design: Design][] = [['frac-61', 'flat-field'], ['flat', 'flat-field'], ['frac', 'refractor'], ['dob', 'dobsonian'], ['newt', 'newtonian'], ['sct', 'sct'], ['mak', 'maksutov'], ['rc', 'rc']]
const PREFIX: Record<Design, string> = { 'flat-field': 'flat', refractor: 'frac', dobsonian: 'dob', newtonian: 'newt', sct: 'sct', 'flat-sct': 'sct', maksutov: 'mak', rc: 'rc' }

export interface ToRig { handles: string[]; own: OwnGear[]; /** Something Sky Explorer has that My rig can't check */ left: string | null }

/** Sky Explorer's gear as My rig entries. A telescope sold here is recognized by its name. */
export function rigFromHardware(h: Hardware, items: StoreItem[], have: StoreItem[] = []): ToRig {
  const out: ToRig = { handles: [], own: [], left: null }
  if (h.mode === 'naked-eye' || h.apertureMm <= 0) return out
  const sold = items.filter((i) => ['scope', 'smart', 'camera', 'eyepiece'].includes(i.kind) && h.label.split(' · ').includes(i.title))
  const taken = (kind: StoreItem['kind']) => sold.some((i) => i.kind === kind)
  out.handles = sold.map((i) => i.handle).filter((x) => !have.some((i) => i.handle === x))
  const id = h.telescopeId ?? ''
  const stamp = [h.apertureMm, h.focalLengthMm].map((v) => Math.round(v)).join('x')
  const name = TELESCOPES.find((t) => t.id === id)?.name ?? h.label.split(' · ')[0]
  const add = (g: OwnGear) => { if (!have.some((i) => i.handle === g.handle)) out.own.push(g) }
  const optics = { aperture_mm: Math.round(h.apertureMm), focal_length_mm: Math.round(h.focalLengthMm), focal_ratio: Math.round((h.focalLengthMm / h.apertureMm) * 10) / 10 }
  if (id.startsWith('smart')) {
    if (!taken('smart')) add(ownGear({ handle: `own-smart-${stamp}`, title: name, kind: 'smart', o: optics, x: {} }))
    return out
  }
  if (id.startsWith('lens')) return { ...out, left: 'Camera lenses stay in Sky Explorer. My rig checks telescopes.' }
  if (!taken('scope')) add(ownGear({ handle: `own-scope-${stamp}`, title: name, kind: 'scope', o: optics, x: { design: DESIGN.find(([p]) => id.startsWith(p))?.[1] } }))
  if (h.mode === 'visual') {
    // An eyepiece that came in the telescope's box is already counted with the telescope.
    const boxed = sold.some((i) => boxEyepieces(i).includes(h.eyepieceFocalMm))
    if (!taken('eyepiece') && !boxed && h.eyepieceFocalMm > 0) add(ownGear({ handle: `own-eyepiece-${n(h.eyepieceFocalMm)}`, title: `${n(h.eyepieceFocalMm)} mm eyepiece`, kind: 'eyepiece', o: {}, x: { eyepieces: [h.eyepieceFocalMm], apparentField: h.eyepieceAfovDeg || undefined } }))
    return out
  }
  if (taken('camera')) return out
  const cam = h.cameraId ?? ''
  const cooled = /^(osc|mono)/.test(cam)
  if (!cooled && !cam.startsWith('planetary')) return { ...out, left: 'My rig checks astronomy cameras, so this camera stays in Sky Explorer. You can describe a cooled one in My rig.' }
  const mm = (px: number) => Math.round(px * h.pixelUm / 100) / 10
  add(ownGear({
    handle: `own-camera-${cam}-${h.sensorWidthPx}`, title: h.label.split(' · ')[1] ?? 'My camera', kind: 'camera',
    o: { cooling: cooled ? 'TEC cooled' : 'Uncooled', camera_type: cam.startsWith('mono') ? 'Mono' : 'Color', pixel_size_um: h.pixelUm }, x: { sensor: [mm(h.sensorWidthPx), mm(h.sensorHeightPx)] },
  }))
  return out
}

/** Built-in cameras list a sensor but no size. */
const SENSOR_PX: Record<string, [number, number]> = { IMX462: [1920, 1080], IMX662: [1920, 1080], IMX585: [3840, 2160], IMX678: [3840, 2160], IMX533: [3008, 3008], IMX571: [6248, 4176] }

/** What Sky Explorer needs to plan with these parts, or null when there is no telescope with published optics. */
export function hardwareFromItems(items: StoreItem[]): Hardware | null {
  const scope = items.find((i) => i.kind === 'scope' && i.o.aperture_mm && i.o.focal_length_mm) ?? items.find((i) => i.kind === 'smart' && i.o.aperture_mm && i.o.focal_length_mm)
  if (!scope) return null
  const aperture = scope.o.aperture_mm!
  const base = { consideringFirstScope: false, apertureMm: aperture, focalLengthMm: scope.o.focal_length_mm!, eyepieceId: null, eyepieceFocalMm: 0, eyepieceAfovDeg: 0, cameraId: null, pixelUm: 0, sensorWidthPx: 0, sensorHeightPx: 0 }
  if (scope.kind === 'smart') {
    const um = scope.o.pixel_size_um ?? 2.9
    const [w, h] = scope.x.sensor ? scope.x.sensor.map((v) => Math.round((v * 1000) / um)) : SENSOR_PX[scope.o.sensor_model ?? ''] ?? SENSOR_PX.IMX462
    return { ...base, mode: 'imaging', telescopeId: 'smart-store', cameraId: 'smart-store', pixelUm: um, sensorWidthPx: w, sensorHeightPx: h, label: scope.title }
  }
  const telescopeId = scope.x.design ? `${PREFIX[scope.x.design]}-store` : null
  const usable = items.filter((i) => i.kind === 'camera' && i.x.sensor && i.o.pixel_size_um)
  const cam = usable.find(isCooled) ?? usable[0]
  const eyes = items.filter((i) => i.kind === 'eyepiece' && i.x.eyepieces?.length)
  const boxed = boxEyepieces(scope)
  if (cam && (isCooled(cam) || (!eyes.length && !boxed.length))) {
    const power = items.find((i) => i.kind === 'corrector')?.x.magnification ?? 1
    const px = (mm: number) => Math.round((mm * 1000) / cam.o.pixel_size_um!)
    return {
      ...base, mode: 'imaging', telescopeId, focalLengthMm: Math.round(base.focalLengthMm * power), cameraId: `${isMono(cam) ? 'mono' : isCooled(cam) ? 'osc' : 'planetary'}-store`,
      pixelUm: cam.o.pixel_size_um!, sensorWidthPx: px(cam.x.sensor![0]), sensorHeightPx: px(cam.x.sensor![1]), label: `${scope.title} · ${cam.title}`,
    }
  }
  // The longest eyepiece finds things; that is where a night starts.
  const eye = eyes[0]
  const mm = eye ? Math.max(...eye.x.eyepieces!) : boxed[0] ?? 25
  return { ...base, mode: 'visual', telescopeId, eyepieceFocalMm: mm, eyepieceAfovDeg: (eye ? eye.x.apparentField : undefined) ?? 52, label: `${scope.title} · ${eye && (eye.x.eyepieces!.length === 1) ? eye.title : `${n(mm)} mm eyepiece`}` }
}
