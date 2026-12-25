// How far to turn the camera so the next photo matches the planned frame.

/** The last photo with a known sky position, as "Check my photo" remembers it on this device. */
export interface SolvedPhoto {
  /** degrees, J2000 */
  ra: number
  dec: number
  /** the photo's up direction, degrees from north through east */
  pa: number
  /** field, degrees */
  w: number
  h: number
  /** the photo is a mirror image of the sky */
  mirrored: boolean
  name: string
  at: string
}
export const LAST_PHOTO_KEY = 'maxon.photoCheck.last.v1'

export function parseSolvedPhoto(raw: string | null): SolvedPhoto | null {
  try {
    const p = JSON.parse(raw ?? 'null') as Partial<SolvedPhoto> | null
    if (!p || ![p.ra, p.dec, p.pa, p.w, p.h].every((v) => typeof v === 'number' && Number.isFinite(v)) || Math.abs(p.dec!) > 90) return null
    return { ra: p.ra!, dec: p.dec!, pa: p.pa!, w: p.w!, h: p.h!, mirrored: p.mirrored === true, name: typeof p.name === 'string' ? p.name.slice(0, 80) : '', at: typeof p.at === 'string' && Number.isFinite(Date.parse(p.at)) ? p.at : '' }
  } catch {
    return null
  }
}

export interface Turn {
  /** degrees to turn, 0 to 90 */
  deg: number
  /** seen from behind the camera, looking the way it looks */
  way: 'clockwise' | 'counterclockwise' | null
}

/** Closer than this looks the same in the photo. */
export const ANGLE_OK = 1

/**
 * A frame turned by 180° covers the same sky, so the shorter way is never more than a quarter turn.
 * Looking out at the sky with north up, east is to the left: a growing angle turns counterclockwise.
 * A mirrored view (a star diagonal, an off-axis mirror) turns the other way.
 */
export function cameraTurn(photoPa: number, plannedPa: number, mirrored: boolean): Turn {
  const d = ((((plannedPa - photoPa + 90) % 180) + 180) % 180) - 90
  const deg = Math.abs(d)
  if (deg < ANGLE_OK) return { deg, way: null }
  return { deg, way: d > 0 !== mirrored ? 'counterclockwise' : 'clockwise' }
}
