'use client'
// Which lines and names the sky map draws, remembered on this device.
import { deviceStore } from './device-store'

export interface MapLayers {
  /** constellation figures, their names and star names */
  figures: boolean
  borders: boolean
  /** right ascension and declination, for the date of the map (J2000) */
  equatorial: boolean
  /** height above the horizon and compass direction */
  altaz: boolean
  /** rings and names of tonight's targets and catalogue objects */
  objects: boolean
  /** the Sun, comets and bright asteroids */
  wanderers: boolean
  satellites: boolean
  /** the visitor's own horizon instead of the open meadow */
  horizon: boolean
}

export const DEFAULT_LAYERS: MapLayers = { figures: true, borders: false, equatorial: false, altaz: false, objects: true, wanderers: true, satellites: true, horizon: true }

export const LAYER_INFO: readonly { id: keyof MapLayers; label: string; hint: string }[] = [
  { id: 'figures', label: 'Constellations', hint: 'Lines and names' },
  { id: 'borders', label: 'Constellation borders', hint: 'The official edges' },
  { id: 'objects', label: 'Target rings', hint: 'Rings and names' },
  { id: 'equatorial', label: 'Star chart grid', hint: 'Right ascension, declination' },
  { id: 'altaz', label: 'Compass grid', hint: 'Height and direction' },
  { id: 'wanderers', label: 'Sun, comets, asteroids', hint: 'The Sun shows only while it is up' },
  { id: 'satellites', label: 'Satellites', hint: 'Bright ones, with their path' },
  { id: 'horizon', label: 'My horizon', hint: 'Your trees and roofs' },
]

export function parseLayers(raw: unknown): MapLayers {
  const out = { ...DEFAULT_LAYERS }
  if (raw && typeof raw === 'object') {
    for (const k of Object.keys(out) as (keyof MapLayers)[]) {
      const v = (raw as Record<string, unknown>)[k]
      if (typeof v === 'boolean') out[k] = v
    }
  }
  return out
}

export const mapLayers = deviceStore<MapLayers>('maxon.skyPlanner.layers.v1', parseLayers, DEFAULT_LAYERS)
