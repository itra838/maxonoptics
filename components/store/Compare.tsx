'use client'
import Link from 'next/link'
import { usd, type StoreItem } from '@/lib/store/item'
import { OPTICS_ROWS } from '@/lib/store/rows'
import { StockLine } from './bits'
import { CardFit, QuickAdd } from './actions'
import { useCatalogue, useCompare } from './client'
import { Drawing } from './Drawing'

export function Compare() {
  const { list, toggle } = useCompare()
  const all = useCatalogue(list.length > 0)
  if (!list.length) return <div className="grid justify-items-start gap-4 border-t border-[var(--line)] py-8 pb-16"><p className="h-sub font-[650]">Nothing to compare yet</p><p className="dim">Tick Compare on up to four products and their specs line up here.</p><Link href="/collections/all" className="btn btn-act">Browse all products</Link></div>
  if (!all) return <p className="dim min-h-[60vh] py-8">Loading specs</p>
  const items = list.flatMap((h) => all.find((i) => i.handle === h) ?? [])
  const rows = OPTICS_ROWS.map(([label, get]) => ({ label, values: items.map((i: StoreItem) => get(i)) })).filter((r) => r.values.some(Boolean))
  return (
    <div className="scroll-x pb-16" tabIndex={0} role="region" aria-label="Comparison">
      <table className="tbl" style={{ minWidth: `${160 + items.length * 210}px` }}>
        <thead><tr><td className="w-40" />{items.map((i) => (
          <th key={i.handle} scope="col" className="!whitespace-normal !text-[15px] !text-[var(--ink)]">
            <span className="plate mb-3 aspect-[4/3] max-w-[280px] rounded"><Drawing item={i} /></span>
            <Link href={`/products/${i.handle}`} className="link font-[600]">{i.title}</Link>
            <span className="mt-2 flex flex-wrap items-center gap-2"><QuickAdd item={i} /><button type="button" className="link small min-h-8 font-[500]" onClick={() => toggle(i.handle)}>Remove<span className="sr"> {i.title}</span></button></span>
            <span className="mt-2 block empty:hidden"><CardFit item={i} /></span>
          </th>
        ))}</tr></thead>
        <tbody>
          <tr><th scope="row">Price</th>{items.map((i) => <td key={i.handle} className="price">{i.priceMax > i.price && <span className="small">From </span>}{usd(i.price)}</td>)}</tr>
          <tr><th scope="row">Availability</th>{items.map((i) => <td key={i.handle}><StockLine stock={i.stock} /></td>)}</tr>
          {rows.map((r) => {
            const differs = items.length > 1 && new Set(r.values).size > 1
            return <tr key={r.label}><th scope="row">{r.label}</th>{r.values.map((v, k) => <td key={items[k].handle} className={differs && v ? 'font-[650]' : ''}>{v ?? <span className="dim">Not published</span>}</td>)}</tr>
          })}
        </tbody>
      </table>
      {items.length > 1 && <p className="small dim mt-3">Bold rows are where they differ.</p>}
    </div>
  )
}
