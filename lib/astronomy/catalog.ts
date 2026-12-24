// Typed access to the planner's static astronomy data (targets + generic hardware classes).
// Store products never live here: gear recommendations resolve through @/lib/commerce only.
import catalogJson from '@/data/astronomy/dso-catalog.json'
import gearJson from '@/data/astronomy/gear-presets.json'
import type {
  CameraPreset,
  DeepSkyObject,
  EyepiecePreset,
  SolarSystemEntry,
  TelescopePreset,
} from './types'

export const DEEP_SKY: readonly DeepSkyObject[] = catalogJson.deepSky as DeepSkyObject[]
export const SOLAR_SYSTEM: readonly SolarSystemEntry[] = catalogJson.solarSystem as SolarSystemEntry[]

export const TELESCOPES: readonly TelescopePreset[] = gearJson.telescopes
export const CAMERAS: readonly CameraPreset[] = gearJson.cameras
export const EYEPIECES: readonly EyepiecePreset[] = gearJson.eyepieces

export const TYPE_LABEL: Record<string, string> = {
  galaxy: 'Galaxy',
  emission: 'Emission nebula',
  planetary: 'Planetary nebula',
  reflection: 'Reflection nebula',
  snr: 'Supernova remnant',
  'open-cluster': 'Open cluster',
  globular: 'Globular cluster',
  'star-cloud': 'Star cloud',
  'double-star': 'Double star',
  nebula: 'Nebula',
  'dark-nebula': 'Dark nebula',
  planet: 'Planet',
  moon: 'Moon',
}

/** The designation to show next to a name: "M42", "NGC 7331" (catalogue ids carry an "ngc:" prefix). */
export const displayId = (id: string) => (id.startsWith('ngc:') ? id.slice(4) : id)
