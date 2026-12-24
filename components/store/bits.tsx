// Small shared pieces: verdict label, stock line, price, product card, owner note.
import Link from 'next/link'
import { Check, CircleHelp, Star, Wrench, X } from 'lucide-react'
import { JsonLd } from '@/components/seo/JsonLd'
import { breadcrumbLd, type Crumb } from '@/lib/seo/breadcrumb'
import { FIT_LABEL, type Fit } from '@/lib/store/fit'
import { cardFacts } from '@/lib/store/browse'
import { usd, type StoreItem, type Stock } from '@/lib/store/item'
import type { ReviewSummary } from '@/lib/store/reviews'
import { CardFit, CompareToggle, QuickAdd } from './actions'
import { Drawing } from './Drawing'

const ICON = { fits: Check, needs: Wrench, no: X, unknown: CircleHelp }

export function FitLabel({ fit, children }: { fit: Fit; children?: React.ReactNode }) {
  const Icon = ICON[fit]
  return <span className={`fit fit-${fit}`}><Icon strokeWidth={2.25} aria-hidden />{children ?? FIT_LABEL[fit]}</span>
}

export const StockLine = ({ stock, detail = false }: { stock: Stock; detail?: boolean }) => (
  <span className={`stock stock-${stock.mode}`}>{stock.label}{detail && stock.detail ? `. ${stock.detail}` : ''}</span>
)

export function Price({ item }: { item: StoreItem }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-2">
      <span className="price">{item.priceMax > item.price && <span className="small font-[500]">From </span>}{usd(item.price)}</span>
      {item.was !== null && item.was > item.price && <span className="small dim"><span className="sr">Was </span><s>{usd(item.was)}</s></span>}
    </p>
  )
}

export function Stars({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <span className="relative inline-flex shrink-0" role="img" aria-label={`${value.toFixed(1)} out of 5`}>
      {[0, 1, 2, 3, 4].map((k) => <Star key={k} width={size} height={size} fill="#d5dbe8" stroke="none" aria-hidden />)}
      <span className="absolute inset-0 flex overflow-hidden" style={{ width: `${(value / 5) * 100}%` }}>{[0, 1, 2, 3, 4].map((k) => <Star key={k} width={size} height={size} fill="#b26a00" stroke="none" className="shrink-0" aria-hidden />)}</span>
    </span>
  )
}

export function ProductCard({ item, rating }: { item: StoreItem; rating?: ReviewSummary }) {
  const facts = cardFacts(item)
  return (
    <article className="card">
      <div className="plate"><Drawing item={item} /></div>
      <div className="card-body">
        <h3 className="card-title !font-stretch-normal !tracking-normal"><Link href={`/products/${item.handle}`}>{item.title}</Link></h3>
        {rating && <p className="flex flex-wrap items-center gap-x-1.5 small dim"><Stars value={rating.average} />{rating.average.toFixed(1)} ({rating.count} sample)</p>}
        {item.blurb && <p className="card-line">{item.blurb}</p>}
        {facts.length > 0 && <p className="small dim">{facts.join(', ')}</p>}
        <CardFit item={item} />
        <div className="mt-auto grid gap-1 pt-1">
          <Price item={item} />
          <StockLine stock={item.stock} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <QuickAdd item={item} />
          <CompareToggle handle={item.handle} title={item.title} />
        </div>
      </div>
    </article>
  )
}

/** Visible under `next dev` only: tells the owner what a blank spot is waiting for. */
export function OwnerNote({ children }: { children: React.ReactNode }) {
  if (process.env.NODE_ENV === 'production') return null
  return <p className="small rounded-md border border-dashed border-[var(--line-2)] px-3 py-2 dim"><b className="font-[650] text-[var(--ink)]">Owner note, not shown to customers.</b> {children}</p>
}

/** Also tells search engines where the page sits, unless the page does that itself (`data={false}`). */
export function Crumbs({ trail, data = true }: { trail: Crumb[]; data?: boolean }) {
  return (
    <nav aria-label="Breadcrumb" className="small dim py-3">
      {data && <JsonLd data={breadcrumbLd(trail)} />}
      <ol className="flex flex-wrap gap-x-2">
        {trail.map((t, k) => <li key={t.label} className="flex gap-x-2">{k > 0 && <span aria-hidden>/</span>}{t.href ? <Link href={t.href} className="tlink inline-flex min-h-6 items-center">{t.label}</Link> : <span aria-current="page" className="inline-flex min-h-6 items-center">{t.label}</span>}</li>)}
      </ol>
    </nav>
  )
}
