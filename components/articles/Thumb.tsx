/** An article's picture. On cards the title says what it is about, so it stays silent for screen readers unless given an alt. */
export function Thumb({ slug, sizes, alt = '', eager = false, className = '' }: { slug: string; sizes: string; alt?: string; eager?: boolean; className?: string }) {
  const url = `/articles/${slug}.webp`, small = `/articles/${slug}-s.webp`
  return (
    // eslint-disable-next-line @next/next/no-img-element -- the static build has no image optimizer, so both sizes ship ready-made
    <img src={url} srcSet={`${small} 640w, ${url} 1200w`} sizes={eager ? sizes : `auto, ${sizes}`} alt={alt} width={1200} height={675} loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : undefined} decoding="async" className={`aspect-video w-full object-cover ${className}`} />
  )
}
