// Every comparable spec, in the order buyers weigh them.
import { DESIGN_LABEL } from './fit'
import { n, threads, type StoreItem } from './item'

const unit = (v: number | undefined, u: string, digits = 1) => (v === undefined ? undefined : `${n(v, digits)} ${u}`)

export const OPTICS_ROWS: [string, (i: StoreItem) => string | undefined][] = [
  ['Design', (i) => (i.x.design ? DESIGN_LABEL[i.x.design] : i.o.mount_drive)],
  ['Aperture', (i) => unit(i.o.aperture_mm, 'mm')],
  ['Focal length', (i) => unit(i.o.focal_length_mm, 'mm')],
  ['Focal ratio', (i) => (i.o.focal_ratio === undefined ? undefined : `f/${n(i.o.focal_ratio)}`)],
  ['Tube weight', (i) => unit(i.o.ota_weight_lbs, 'lb')],
  ['Image circle', (i) => unit(i.x.imageCircle, 'mm')],
  ['Dovetail', (i) => i.x.dovetail?.join(', ')],
  ['Carries without a counterweight', (i) => unit(i.o.payload_no_cw_lbs, 'lb')],
  ['Carries with a counterweight', (i) => unit(i.o.payload_with_cw_lbs, 'lb')],
  ['Head weight', (i) => unit(i.o.head_weight_lbs, 'lb')],
  ['Saddle', (i) => i.x.saddle?.join(', ')],
  ['Sensor', (i) => i.o.sensor_model],
  ['Sensor type', (i) => i.o.camera_type],
  ['Sensor size', (i) => (i.x.sensor ? `${n(i.x.sensor[0])} × ${n(i.x.sensor[1])} mm` : undefined)],
  ['Pixel size', (i) => unit(i.o.pixel_size_um, 'µm', 2)],
  ['Cooling', (i) => i.o.cooling],
  ['Backfocus used', (i) => unit(i.o.flange_distance_mm, 'mm')],
  ['Backfocus required', (i) => (i.o.backfocus_required_mm ? (/^[\d.]+$/.test(i.o.backfocus_required_mm) ? `${i.o.backfocus_required_mm} mm` : i.o.backfocus_required_mm) : undefined)],
  ['Length in the light path', (i) => unit(i.o.optical_path_length_mm, 'mm')],
  ['Threads', (i) => threads(i).join(', ') || undefined],
  ['Filter sizes', (i) => i.x.filterSizes?.join(', ')],
  ['Bandpass', (i) => unit(i.o.bandpass_nm, 'nm')],
  ['Glass thickness', (i) => unit(i.o.filter_thickness_mm, 'mm', 2)],
  ['Magnification', (i) => (i.x.magnification ? `${i.x.magnification}×` : undefined)],
  ['Solar light', (i) => i.o.solar_wavelength],
  ['Safe on', (i) => i.o.compatible_optics],
  ['Battery', (i) => unit(i.o.battery_capacity_wh, 'Wh')],
  ['12 V output', (i) => unit(i.x.supplyAmps, 'A')],
]
