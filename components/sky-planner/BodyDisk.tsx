'use client'
// The Moon or a planet as a photo disk centred on the origin of an SVG, never wider than the radius
// given: the photo turned to the body's real tilt, the unlit part shaded, Saturn's rings opened to
// their real angle. `hd` picks the sharper photos. Used by the framing view and the Moon phase glyph.
import { useId } from 'react'
import { BODY_PHOTO, RING_PHOTO, RING_PHOTO_HD } from '@/lib/astronomy/body-photos'
import { SATURN_RING_RATIO, type SolarView } from '@/lib/astronomy/framing'

const D = Math.PI / 180

export type DiskView = Pick<SolarView, 'body' | 'phaseFraction' | 'brightLimbPa' | 'northPa' | 'ringTilt'>

/** Outline of the unlit part of a disk of radius r whose bright limb points along +x. */
export function shadePath(r: number, lit: number): string {
  const rx = Math.abs(1 - 2 * lit) * r
  return `M 0 ${-r} A ${r} ${r} 0 0 0 0 ${r} A ${rx} ${r} 0 0 ${lit > 0.5 ? 1 : 0} 0 ${-r} Z`
}

export function BodyDisk({ body, r, hd = false }: { body: DiskView; r: number; hd?: boolean }) {
  const id = useId()
  const photo = BODY_PHOTO[body.body]
  // North is up (−y) and east is left (−x), so a position angle turns counterclockwise from up.
  const limb = -90 - body.brightLimbPa + body.northPa
  const ry = body.ringTilt != null ? r * SATURN_RING_RATIO * Math.max(0.012, Math.abs(Math.sin(body.ringTilt * D))) : 0
  const rx = r * SATURN_RING_RATIO
  // We see the rings' north face at positive tilt: their near half then passes south of the centre.
  const nearSouth = (body.ringTilt ?? 0) >= 0
  const ring = (half: 'near' | 'far') => (
    <g clipPath={`url(#${id}-${half})`}>
      <image href={hd ? RING_PHOTO_HD : RING_PHOTO} x={-rx} y={-rx} width={rx * 2} height={rx * 2} transform={`scale(1 ${ry / rx})`} preserveAspectRatio="none" />
    </g>
  )
  return (
    <g transform={`rotate(${-body.northPa})`}>
      <defs>
        <clipPath id={`${id}-disk`}>
          <circle r={r} />
        </clipPath>
        {ry > 0 && (
          <>
            <clipPath id={`${id}-near`}>
              <rect x={-rx} y={nearSouth ? 0 : -rx} width={rx * 2} height={rx} />
            </clipPath>
            <clipPath id={`${id}-far`}>
              <rect x={-rx} y={nearSouth ? -rx : 0} width={rx * 2} height={rx} />
            </clipPath>
          </>
        )}
      </defs>
      {ry > 0 && ring('far')}
      <g transform={`scale(1 ${photo.flat})`}>
        <g clipPath={`url(#${id}-disk)`}>
          <circle r={r} fill="#2a2d36" />
          <image href={hd ? photo.hd : photo.src} x={-r} y={-r} width={r * 2} height={r * 2} />
          {body.phaseFraction < 0.998 && <path d={shadePath(r, body.phaseFraction)} fill="#070a12" opacity="0.93" transform={`rotate(${limb})`} />}
        </g>
      </g>
      {ry > 0 && ring('near')}
    </g>
  )
}
