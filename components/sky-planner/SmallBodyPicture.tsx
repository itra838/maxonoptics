'use client'
// The picture of a comet or asteroid with where it comes from, on its card and under the framing view.
import { arcsec, takenOn, ZTF_CREDIT, type AsteroidLook, type CometPhoto } from '@/lib/astronomy/small-body-photos'

type Props = { name: string; earth: number } & ({ comet: CometPhoto; asteroid?: undefined } | { asteroid: AsteroidLook; comet?: undefined })

export function SmallBodyPicture({ name, earth, comet, asteroid }: Props) {
  const credit = comet ? ZTF_CREDIT : asteroid.credit
  if (!comet && !asteroid.src) return null
  const size = asteroid ? arcsec(asteroid.km, earth) : 0
  return (
    <figure className="flex items-start gap-3 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-panel-2)] p-3">
      {/* eslint-disable-next-line @next/next/no-img-element -- small static file, no resizing needed */}
      <img
        src={comet ? comet.sky : asteroid.src}
        alt={comet ? `${name} on ${takenOn(comet.date)}, among the stars` : asteroid.pic === 'photo' ? `${name}, seen by a large telescope` : `3D shape of ${name}`}
        width={128}
        height={128}
        loading="lazy"
        className={`size-28 shrink-0 rounded-lg bg-black object-contain sm:size-32 ${comet ? '' : 'p-2'}`}
      />
      <figcaption className="min-w-0 space-y-1 text-[12.5px] leading-snug text-pretty text-[var(--sp-text-2)]">
        {comet ? (
          <>
            <p className="font-medium text-[var(--sp-text)]">Real photo, taken {takenOn(comet.date)}</p>
            <p>North is up; the picture is {Math.round(comet.wide * 60)}′ wide. Comets change from week to week, so expect it to look different on your night.</p>
          </>
        ) : (
          <>
            <p className="font-medium text-[var(--sp-text)]">{asteroid.pic === 'photo' ? 'Real image from a large telescope' : 'Its measured shape, not a photo'}</p>
            <p>
              {asteroid.pic === 'photo' ? '' : 'Worked out from how its light changes as it turns, then drawn by us. '}
              About {asteroid.km.toLocaleString('en-US')} km across. From Earth that is only {size < 0.1 ? size.toFixed(2) : size.toFixed(1)}″, so in your own photo it looks like a star that moves.
            </p>
          </>
        )}
        {credit && (
          <p className="text-[11px] text-[var(--sp-text-3)]">
            {comet ? 'Photo: ' : asteroid.pic === 'photo' ? 'Image: ' : 'Shape: '}
            <a href={credit.href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{credit.text}</a>
            {comet ? '' : <>, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">CC BY 4.0</a>{asteroid.pic === 'photo' ? ', cut out' : ''}</>}
          </p>
        )}
      </figcaption>
    </figure>
  )
}
