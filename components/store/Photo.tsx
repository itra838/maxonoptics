import type { Photo as PhotoData } from '@/lib/store/photos'

/** A pre-sized local photo that fills its box. Lazy ones let the browser pick the file from the space they really take. */
export function Photo({ photo: p, eager = false, sizes = '(min-width: 1240px) 320px, (min-width: 760px) 33vw, 50vw', className = '', decorative = false }: { photo: PhotoData; eager?: boolean; sizes?: string; className?: string; decorative?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- the static build has no image optimizer, so both sizes ship ready-made
    <img src={p.url} srcSet={`${p.small} 480w, ${p.url} ${p.width}w`} sizes={eager ? sizes : `auto, ${sizes}`} alt={decorative ? '' : p.alt} width={p.width} height={p.height} loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : undefined} decoding="async" className={`size-full object-cover ${className}`} />
  )
}
