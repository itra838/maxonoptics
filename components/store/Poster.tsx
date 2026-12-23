import Link from 'next/link'
import type { ArticleCard } from '@/lib/articles/stops'

export type PosterData = Pick<ArticleCard, 'slug' | 'title' | 'stop' | 'number' | 'numberLabel'>

/** An article shown by its key number, in the color of the place where the light is changed. */
export function Poster({ article: a, small = false, onClick }: { article: PosterData; small?: boolean; onClick?: () => void }) {
  return (
    <Link href={`/articles/${a.slug}`} onClick={onClick} className={`poster poster-${a.stop}`}>
      <span><span className="poster-n">{a.number}</span><span className={`mt-2 block ${small ? 'text-[12.5px]' : 'text-[14px]'} leading-snug`}>{a.numberLabel}</span></span>
      <span className={`poster-t block font-[650] leading-snug ${small ? 'text-[14px]' : 'text-[19px]'}`}>{a.title}</span>
    </Link>
  )
}
