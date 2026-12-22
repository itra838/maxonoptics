import { Camera } from 'lucide-react'
import { summarize, type Review } from '@/lib/store/reviews'
import { OwnerNote, Stars } from './bits'

const EASE = ['', 'Hard to fit', 'Took some work', 'Average', 'Easy', 'Dropped straight in']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** ISO date to "Nov 9, 2026" with no time zone involved */
const day = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return `${MONTHS[m - 1]} ${d}, ${y}` }

export function Reviews({ reviews, title, placeholder }: { reviews: Review[]; title: string; placeholder: boolean }) {
  const s = summarize(reviews)
  if (!s) {
    return (
      <div className="grid gap-3">
        <p className="dim prose">No reviews yet. When owners write one, we ask for the rest of their rig and how hard this was to fit, because that is what helps the next person.</p>
        {!placeholder && <OwnerNote>Real products never show sample reviews. Connect a review app to collect them here from verified buyers.</OwnerNote>}
      </div>
    )
  }
  return (
    <div className="grid gap-8 lg:grid-cols-[260px_1fr] lg:gap-14">
      <div>
        <p className="tint-needs mb-4 rounded-md px-3 py-2 small font-[600] text-[var(--warn)]">Sample reviews. Invented text on an invented product, to show the layout.</p>
        <p className="flex items-center gap-3"><span className="text-[34px] font-[700] leading-none">{s.average.toFixed(1)}</span><span><Stars value={s.average} size={17} /><span className="small dim block">{s.count} sample {s.count === 1 ? 'review' : 'reviews'}</span></span></p>
        <table className="mt-4 w-full small"><caption className="sr">Ratings by number of stars</caption><tbody>
          {[5, 4, 3, 2, 1].map((k) => { const c = s.spread[k - 1]; return <tr key={k}><th scope="row" className="w-14 py-1 text-left font-[500]">{k} star</th><td><span className="block h-2 bg-[var(--unk-bg)]" aria-hidden><span className="block h-full bg-[#b26a00]" style={{ width: `${(c / s.count) * 100}%` }} /></span></td><td className="w-7 text-right">{c}</td></tr> })}
        </tbody></table>
        <p className="mt-4 border-t border-[var(--line)] pt-3 small"><b className="font-[650]">Ease of fitting: {s.ease.toFixed(1)} of 5</b></p>
      </div>
      <ul aria-label={`Sample reviews of ${title}`}>
        {reviews.map((r) => (
          <li key={r.name + r.date} className="border-t border-[var(--line)] py-5 first:border-t-0 first:pt-0">
            <article>
              <p className="flex flex-wrap items-center gap-x-3 small"><Stars value={r.rating} /><span className="dim">{r.name}, {day(r.date)}</span><span className="rounded bg-[var(--warn-bg)] px-1.5 text-[12px] font-[600] text-[var(--warn)]">Sample</span></p>
              <h3 className="mt-1.5 text-[16px]">{r.title}</h3>
              <p className="prose mt-1">{r.body}</p>
              <dl className="mt-3 grid gap-1 small [&>div]:grid [&>div]:grid-cols-[110px_1fr] [&_dt]:text-[var(--ink-2)]">
                <div><dt>Used with</dt><dd>{r.setup.join(', ')}</dd></div>
                <div><dt>Problem solved</dt><dd>{r.solved}</dd></div>
                <div><dt>Fitting it</dt><dd>{EASE[r.ease]}</dd></div>
              </dl>
              {r.photo && <p className="mt-3 inline-flex items-center gap-2 rounded bg-[var(--plate)] px-3 py-2 small"><Camera className="size-4" strokeWidth={1.75} aria-hidden />Photo spot: {r.photo}</p>}
            </article>
          </li>
        ))}
      </ul>
    </div>
  )
}
