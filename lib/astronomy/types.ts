// Shared types for the Sky Explorer planner. Pure data shapes, safe on server and client.

export type DsoType =
  | 'galaxy'
  | 'emission'
  | 'planetary'
  | 'reflection'
  | 'snr'
  | 'open-cluster'
  | 'globular'
  | 'star-cloud'
  | 'double-star'
  | 'nebula'
  | 'dark-nebula'

export type TargetType = DsoType | 'planet' | 'moon'

export interface DeepSkyObject {
  id: string
  name: string
  type: DsoType
  /** J2000 right ascension, hours */
  ra: number
  /** J2000 declination, degrees */
  dec: number
  mag: number
  /** major, minor axis in arcminutes */
  size: [number, number]
  constellation: string
  /** position angle of the major axis, degrees north through east (OpenNGC), for elongated objects */
  pa?: number
  /** finer catalogue label ("Galaxy pair", "Stellar association"), when it differs from the type */
  label?: string
  /** "ngc": from the full OpenNGC list rather than the curated showpieces; mag null = not catalogued */
  source?: 'ngc'
  magKnown?: boolean
  /** false when the catalogue lists no size (size is then only a field to aim at) */
  sizeKnown?: boolean
  /** a Messier object from the full list: ranked with the showpieces */
  showpiece?: boolean
}

export type SolarBodyName = 'Moon' | 'Mercury' | 'Venus' | 'Mars' | 'Jupiter' | 'Saturn' | 'Uranus' | 'Neptune'

export interface SolarSystemEntry {
  id: string
  name: string
  type: 'planet' | 'moon'
  body: SolarBodyName
}

export interface TelescopePreset {
  id: string
  name: string
  detail: string
  apertureMm: number
  focalLengthMm: number
  integratedCameraId?: string
}

export interface CameraPreset {
  id: string
  name: string
  detail: string
  pixelUm: number
  widthPx: number
  heightPx: number
  builtIn?: boolean
}

export interface EyepiecePreset {
  id: string
  name: string
  focalLengthMm: number
  afovDeg: number
}

export type ObservingMode = 'visual' | 'imaging' | 'naked-eye'

/** What the user owns (or is considering). Stored in the profile. */
export interface Hardware {
  mode: ObservingMode
  /** true for the "Considering my first scope" path */
  consideringFirstScope: boolean
  telescopeId: string | null
  apertureMm: number
  focalLengthMm: number
  eyepieceId: string | null
  eyepieceFocalMm: number
  eyepieceAfovDeg: number
  cameraId: string | null
  pixelUm: number
  sensorWidthPx: number
  sensorHeightPx: number
  label: string
}

export interface PlannerLocation {
  label: string
  lat: number
  lon: number
  timezone: string
  /** Bortle class 1–9, either estimated or chosen by the user */
  bortle: number
  bortleSource: 'estimate' | 'user'
  /** estimated zenith brightness from the light pollution map, mag per square arcsecond; dropped when the user picks a class */
  sqm?: number
  /** the visitor's own horizon: [azimuth, altitude] in degrees */
  horizon?: [number, number][]
}

export interface PlannerProfile {
  version: 1
  location: PlannerLocation
  /** ISO string for the chosen viewing instant, or null for "tonight at astronomical dusk" */
  viewingTime: string | null
  hardware: Hardware
  updatedAt: string
}

/** Normalized rendering variables. Every value is 1–10; see sky-variables.ts for the meaning of each end. */
export interface SkyVariables {
  cloudinessLevel: number
  lightPollutionLevel: number
  seeingLevel: number
  transparencyLevel: number
  moonGlowLevel: number
  humidityHazeLevel: number
}

export type SkyVariableKey = keyof SkyVariables
