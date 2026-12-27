// The return promise, in the same words wherever something can be bought. The full terms are on the help page.
import Link from 'next/link'
import { RotateCcw, ShieldCheck } from 'lucide-react'
import { PRICE_DROP_DAYS, PROMISE } from '@/lib/store/site'
import { RIG_RETURN_DAYS } from '@/lib/store/shipping'

const Details = ({ id, of }: { id: string; of: string }) => <Link href={`/help#${id}`} className="link">Details<span className="sr"> about {of}</span></Link>

/** Beside the buy button on a product page. A final sale product keeps the warranty and loses the rest. */
export function BuyPromise({ finalSale }: { finalSale: boolean }) {
  return (
    <div className="grid gap-1.5 rounded-md border border-[var(--line-2)] p-3.5">
      {!finalSale && <>
        <p className="font-[650] text-[var(--ok)]">{PROMISE.title}</p>
        <p className="small">{PROMISE.opened} Changed your mind? You pay only the return label. {RIG_RETURN_DAYS} days on a complete rig. <Details id="returns" of="returns" /></p>
      </>}
      <p className="small"><b className="font-[650]">Two-year warranty</b> from us, not the maker. <Details id="warranty" of="the warranty" /></p>
      {!finalSale && <p className="small"><b className="font-[650]">Fit promise.</b> If we say it fits and it doesn&apos;t, we pay the return both ways.</p>}
      <p className="small"><b className="font-[650]">Price drops within {PRICE_DROP_DAYS} days?</b> We refund the difference.</p>
    </div>
  )
}

/** Beside any other button that puts things in the cart, and in the cart itself. */
export function PromiseLines({ rig = false, finalSale = 'none' }: { /** Earned the complete rig offer */ rig?: boolean; finalSale?: 'none' | 'some' | 'all' }) {
  return (
    <ul className="grid gap-1.5 small">
      {finalSale !== 'all' && <li className="flex gap-2"><RotateCcw className="size-[18px] shrink-0 text-[var(--ok)]" strokeWidth={1.75} aria-hidden /><span><b className="font-[650]">{rig ? PROMISE.rig : PROMISE.short}</b>{finalSale === 'some' && ' Not on items marked Final Sale.'} <Link href="/help#returns" className="link">Returns</Link></span></li>}
      <li className="flex gap-2"><ShieldCheck className="size-[18px] shrink-0 text-[var(--ok)]" strokeWidth={1.75} aria-hidden /><span>{PROMISE.warranty}</span></li>
    </ul>
  )
}
