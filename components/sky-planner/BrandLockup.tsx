import Image from 'next/image'

/** "MAXON | SKY EXPLORER" lockup: the brand wordmark with the tool name set in wide, light caps to echo its extended letterforms. */
export function BrandLockup({ size = 'sm' }: { size?: 'sm' | 'lg' }) {
  const lg = size === 'lg'
  const h = lg ? 22 : 14
  return (
    <span className="inline-flex items-center" aria-label="Maxon Sky Explorer" role="img">
      <Image src="/brand/maxon-wordmark-white.png" alt="" width={Math.round((h * 1409) / 216)} height={h} priority className="block" style={{ height: h, width: 'auto' }} />
      <span aria-hidden className={`${lg ? 'mx-3.5 h-[22px]' : 'mx-2.5 h-[14px]'} w-px bg-[var(--sp-border-strong)]`} />
      <span aria-hidden className={`${lg ? 'text-[13px]' : 'text-[10.5px]'} font-medium tracking-[0.32em] whitespace-nowrap text-[var(--sp-text-2)] uppercase`}>
        Sky Explorer
      </span>
    </span>
  )
}
