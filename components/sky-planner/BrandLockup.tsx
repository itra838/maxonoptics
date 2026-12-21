import Image from 'next/image'
import Link from 'next/link'

/** "MAXON | SKY EXPLORER" lockup (or another suite tool name via label): the brand wordmark with the tool name set in wide, light caps to echo its extended letterforms. Links to the suite menu unless href says otherwise. */
export function BrandLockup({ size = 'sm', label = 'Sky Explorer', href = '/tools' }: { size?: 'sm' | 'lg'; label?: string; href?: '/tools' | '/' }) {
  const lg = size === 'lg'
  const h = lg ? 22 : 14
  return (
    <Link href={href} className="-my-2 inline-flex w-fit items-center py-2" aria-label={`Maxon ${label}, ${href === '/' ? 'back to store' : 'all tools'}`}>
      <Image src="/brand/maxon-wordmark-white.png" alt="" width={Math.round((h * 1409) / 216)} height={h} priority className="block" style={{ height: h, width: 'auto' }} />
      <span aria-hidden className={`${lg ? 'mx-3.5 h-[22px]' : 'mx-2.5 h-[14px]'} w-px bg-[var(--sp-border-strong)]`} />
      <span aria-hidden className={`${lg ? 'text-[13px]' : 'text-[10.5px]'} font-medium tracking-[0.32em] whitespace-nowrap text-[var(--sp-text-2)] uppercase`}>
        {label}
      </span>
    </Link>
  )
}
