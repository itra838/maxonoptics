// Keeps the chosen target in view while the time moves: the sky view turns by as much as the target does.
export interface SkyPoint { alt: number; az: number }

const turn = (from: number, to: number) => ((((to - from) % 360) + 540) % 360) - 180

/** Where the view points, measured from the target. */
export const offsetOf = (cam: SkyPoint, target: SkyPoint): SkyPoint => ({ alt: cam.alt - target.alt, az: turn(target.az, cam.az) })

/**
 * The view that shows the target in the same place as before, or null while it is below the horizon:
 * then the view stays where it is and finds the target again when it rises. The azimuth continues from
 * the present one, so the view takes the short way round.
 */
export function followView(cam: SkyPoint, offset: SkyPoint, target: SkyPoint): SkyPoint | null {
  if (target.alt < 0) return null
  return { alt: target.alt + offset.alt, az: cam.az + turn(cam.az, target.az + offset.az) }
}
