'use client'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { useDeferredValue, useRef, useState } from 'react'
import { ChevronDown, LayoutGrid, Rows3, SlidersHorizontal, X } from 'lucide-react'
import { applyFacets, facetCounts, facetsFor, readSelection, SORTS, sortItems, type FacetValue, type Facet } from '@/lib/store/facets'
import { search } from '@/lib/store/search'
import { HELP, TILES } from '@/lib/store/browse'
import { photo } from '@/lib/store/photos'
import { checkRig, worst } from '@/lib/store/fit'
import { keySpecs, usd, type StoreItem } from '@/lib/store/item'
import type { ReviewSummary } from '@/lib/store/reviews'
import { Photo } from './Photo'
import { ProductCard, StockLine } from './bits'
import { CompareToggle, QuickAdd } from './actions'
import { useCompare, useRig } from './client'

interface Props { collection: string; items: StoreItem[]; ratings: Record<string, ReviewSummary> }

const PAGE = 24

function Facets({ groups, onToggle, prefix }: { groups: { facet: Facet; values: FacetValue[] }[]; onToggle: (facet: string, slug: string) => void; prefix: string }) {
  const main = groups.filter((g) => !g.facet.expert)
  const expert = groups.filter((g) => g.facet.expert)
  const one = ({ facet, values }: (typeof groups)[number], open: boolean) => (
    <details key={facet.id} className="facet" open={open || values.some((v) => v.on)}>
      <summary>{facet.label}<ChevronDown className="size-4" strokeWidth={1.75} aria-hidden /></summary>
      <div role="group" aria-label={facet.label} className="pb-3">
        {values.map((v) => (
          <label key={v.slug} htmlFor={`${prefix}-${facet.id}-${v.slug}`}>
            <input id={`${prefix}-${facet.id}-${v.slug}`} type="checkbox" className="check" checked={v.on} disabled={!v.count && !v.on} onChange={() => onToggle(facet.id, v.slug)} />
            <span>{v.value}</span><span>{v.count}</span>
          </label>
        ))}
      </div>
    </details>
  )
  return (
    <>
      {main.map((g, k) => one(g, k < 3))}
      {expert.length > 0 && (
        <details className="more-filters" open={expert.some((g) => g.values.some((v) => v.on))}>
          <summary>More filters, by spec<ChevronDown className="size-4" strokeWidth={1.75} aria-hidden /></summary>
          <div className="border-l border-[var(--line)] pl-3">{expert.map((g) => one(g, false))}</div>
        </details>
      )}
    </>
  )
}

/** Shop by interest. Each tile is a filter, and pressing the one in use clears it. */
function Tiles({ collection, items, facets, params }: { collection: string; items: StoreItem[]; facets: Facet[]; params: URLSearchParams }) {
  const tiles = (TILES[collection] ?? []).filter((t) => applyFacets(items, facets, readSelection(facets, new URLSearchParams(t.params))).length > 0)
  // The photos belong to the invented products, so a catalog of real ones shows none.
  if (tiles.length < 2 || !items[0]?.placeholder) return null
  const now = facets.flatMap((f) => params.getAll(f.id).map((v) => `${f.id}=${v}`)).sort().join('&')
  return (
    <nav aria-label="Shop by interest" className="tiles mb-7">
      {tiles.map((t) => {
        const on = now === t.params.split('&').sort().join('&')
        return <Link key={t.label} href={`/collections/${collection}${on ? '' : `?${t.params}`}`} scroll={false} className="tile" aria-current={on || undefined}><span className="plate"><Photo photo={photo(t.photo)} decorative sizes="220px" /></span><span>{t.label}</span></Link>
      })}
    </nav>
  )
}

function Help({ collection }: { collection: string }) {
  const h = HELP[collection]
  if (!h) return null
  return (
    <aside className="mt-10 grid items-center gap-x-10 gap-y-4 rounded-lg bg-[var(--wash)] p-5 sm:p-6 md:grid-cols-[1fr_auto]">
      <div><h2 className="h-sub">{h.title}</h2><p className="prose mt-1.5">{h.text}</p></div>
      <Link href={h.href} className="btn btn-line">{h.link}</Link>
    </aside>
  )
}

function SpecTable({ items }: { items: StoreItem[] }) {
  // One table per category, so every column means the same thing for every row.
  const kinds = [...new Set(items.map((i) => i.kind))]
  return kinds.map((kind) => {
    const rows = items.filter((i) => i.kind === kind)
    const cols = [...new Set(rows.flatMap((i) => keySpecs(i).map(([k]) => k)))]
    return (
      <div key={kind} className="scroll-x mb-8" tabIndex={0} role="region" aria-label={`${rows[0].type} specifications`}>
        <table className="tbl tbl-tight">
          <thead><tr><th scope="col"><span className="sr">Compare</span></th><th scope="col">Product</th>{cols.map((c) => <th scope="col" key={c}>{c}</th>)}<th scope="col">Availability</th><th scope="col">Price</th><th scope="col"><span className="sr">Actions</span></th></tr></thead>
          <tbody>
            {rows.map((i) => {
              const spec = new Map(keySpecs(i))
              return (
                <tr key={i.handle}>
                  <td><CompareToggle handle={i.handle} title={i.title} bare /></td>
                  <th scope="row" className="min-w-44"><Link href={`/products/${i.handle}`} className="link">{i.title}</Link></th>
                  {cols.map((c) => <td key={c} className="whitespace-nowrap">{spec.get(c) ?? <span className="dim">Not published</span>}</td>)}
                  <td className="whitespace-nowrap"><StockLine stock={i.stock} /></td>
                  <td className="whitespace-nowrap font-[650]">{i.priceMax > i.price && 'From '}{usd(i.price)}</td>
                  <td><span className="whitespace-nowrap"><QuickAdd item={i} /></span></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    )
  })
}

export function CompareBar() {
  const { list, clear } = useCompare()
  if (!list.length) return null
  return (
    <div className="stickybar on"><div className="wrap flex items-center justify-between gap-3">
      <p className="font-[600]">{list.length} of 4 to compare</p>
      <div className="flex gap-2"><button type="button" className="btn btn-line btn-sm" onClick={clear}>Clear</button><Link href="/compare" className="btn btn-act btn-sm">Compare</Link></div>
    </div></div>
  )
}

function View({ collection, items, ratings, query, push }: Props & { query: string; push?: (q: URLSearchParams) => void }) {
  const params = new URLSearchParams(query)
  const facets = facetsFor(collection)
  const q = params.get('q') ?? ''
  const found = collection === 'search' ? search(items, q) : null
  const pool = found?.items ?? items
  const selection = readSelection(facets, params)
  const rig = useRig()
  const rigOnly = params.get('rig') === '1'
  const usual = collection === 'search' ? 'match' : collection === 'sale' ? 'saving' : 'featured'
  const sort = params.get('sort') ?? usual
  const table = params.get('view') === 'table'
  const [more, setMore] = useState({ query, count: PAGE })
  const count = more.query === query ? more.count : PAGE
  const dialog = useRef<HTMLDialogElement>(null)

  let list = applyFacets(pool, facets, selection)
  if (rigOnly && rig.items.length) list = list.filter((i) => { const f = worst(checkRig(i, rig.items)); return f === 'fits' || f === 'needs' })
  if (sort !== 'match') list = sortItems(list, sort)
  // A search that found no product has nothing to filter or sort.
  const bare = collection === 'search' && pool.length === 0
  const groups = facetCounts(pool, facets, selection)
  const active = groups.flatMap((g) => g.values.filter((v) => v.on).map((v) => ({ ...v, facet: g.facet })))

  const change = (fn: (p: URLSearchParams) => void) => { const p = new URLSearchParams(push ? window.location.search : query); fn(p); push?.(p) }
  const toggle = (id: string, s: string) => change((p) => {
    const now = p.getAll(id)
    p.delete(id)
    for (const v of now.includes(s) ? now.filter((x) => x !== s) : [...now, s]) p.append(id, v)
  })
  const clear = () => change((p) => { for (const f of facets) p.delete(f.id); p.delete('rig') })
  const set = (k: string, v: string | null) => change((p) => (v === null ? p.delete(k) : p.set(k, v)))

  const rigSwitch = (id: string) => rig.count > 0 ? (
    <label htmlFor={id} className="mb-2 flex min-h-11 items-center gap-2.5 rounded-md bg-[var(--wash)] px-3 font-[600]"><input id={id} type="checkbox" className="check" checked={rigOnly} onChange={(e) => set('rig', e.target.checked ? '1' : null)} />Only what works with my rig</label>
  ) : (
    <p className="mt-4 small dim">Already own some gear? <Link href="/rig" className="link">Add it</Link> and every product here shows whether it fits.</p>
  )

  if (collection === 'search' && !q.trim()) return <div className="pb-16"><p className="dim pb-5">Type what you are looking for in the box above, or start with one of these.</p><Tiles collection="all" items={items} facets={facetsFor('all')} params={new URLSearchParams()} /></div>
  return (
    <>
    <Tiles collection={collection} items={items} facets={facets} params={params} />
    <div className={bare ? 'pb-16' : 'shop pb-16'}>
      <aside className="side" aria-label="Filters" hidden={bare}>{rig.count > 0 && rigSwitch('rig-side')}<Facets groups={groups} onToggle={toggle} prefix="s" />{rig.count === 0 && rigSwitch('rig-side')}</aside>
      <div className="min-w-0">
        <div className={bare ? 'hidden' : 'mb-3 flex flex-wrap items-center gap-2'}>
          <button type="button" className="btn btn-line filters-btn" onClick={() => dialog.current?.showModal()}><SlidersHorizontal className="size-4" strokeWidth={1.75} aria-hidden />Filters{active.length > 0 && ` (${active.length})`}</button>
          <p role="status" className="mr-auto font-[600] max-sm:order-last max-sm:w-full">{list.length} {list.length === 1 ? 'product' : 'products'}</p>
          <label className="flex items-center gap-2"><span className="small dim max-sm:sr-only">Sort</span>
            <select className="field !w-auto !min-h-[42px] !text-[14px] max-sm:!max-w-[146px]" aria-label="Sort products" value={sort} onChange={(e) => set('sort', e.target.value === usual ? null : e.target.value)}>
              {collection === 'search' && <option value="match">Best match</option>}
              {SORTS.filter((s) => collection !== 'search' || s.id !== 'featured').map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </label>
          <div className="seg" role="group" aria-label="Layout">
            <button type="button" aria-pressed={!table} aria-label="Grid" onClick={() => set('view', null)}><LayoutGrid className="size-[18px]" strokeWidth={1.75} aria-hidden /></button>
            <button type="button" aria-pressed={table} aria-label="Spec table" onClick={() => set('view', 'table')}><Rows3 className="size-[18px]" strokeWidth={1.75} aria-hidden /></button>
          </div>
        </div>
        {found?.note && !bare && <p className="mb-4 rounded-md bg-[var(--wash)] px-3.5 py-2.5">{found.note}</p>}
        {active.length > 0 && (
          <div className="mb-4 flex flex-wrap items-center gap-2">
            {active.map((v) => <button key={v.facet.id + v.slug} type="button" className="pill" onClick={() => toggle(v.facet.id, v.slug)} aria-label={`Remove filter ${v.facet.label}: ${v.value}`}>{v.value}<X className="size-3.5" strokeWidth={2.25} aria-hidden /></button>)}
            <button type="button" className="link min-h-8 small" onClick={clear}>Clear all</button>
          </div>
        )}
        {list.length === 0 ? (
          <div className="grid justify-items-start gap-3 border-t border-[var(--line)] py-12">
            <p className="h-sub font-[650]">{collection === 'search' ? `No products match “${q}”` : 'Nothing matches all of those filters'}</p>
            <p className="dim">{rigOnly ? 'Your rig may rule everything out. Turn that switch off to see the rest.' : collection === 'search' ? 'Try a plain word such as telescope, Moon or eyepiece, or a price such as “telescope under 300”. Anything else we found is on this page too.' : 'Remove one to widen the list.'}</p>
            {collection === 'search' && <Link href="/choose" className="btn btn-line">Help me choose</Link>}
            {(active.length > 0 || rigOnly) && <button type="button" className="btn btn-line" onClick={clear}>Clear filters</button>}
          </div>
        ) : table ? <SpecTable items={list} /> : (
          <>
            <h2 className="sr">Products</h2>
            <div className="grid-cards">{list.slice(0, count).map((i) => <ProductCard key={i.handle} item={i} rating={ratings[i.handle]} />)}</div>
            {list.length > count && <div className="grid justify-items-center gap-2 pt-8"><p className="small dim">Showing {count} of {list.length}</p><button type="button" className="btn btn-line" onClick={() => setMore({ query, count: count + PAGE })}>Show {Math.min(PAGE, list.length - count)} more</button></div>}
          </>
        )}
        <Help collection={collection} />
      </div>
      <dialog ref={dialog} className="drawer left" aria-label="Filters" onClick={(e) => { if (e.target === dialog.current) dialog.current.close() }}>
        <div className="drawer-in">
          <div className="flex items-center justify-between border-b border-[var(--line)] py-2 pl-4 pr-2"><p className="h-sub font-[650]">Filters</p><button type="button" className="grid size-11 place-items-center" aria-label="Close filters" onClick={() => dialog.current?.close()}><X className="size-5" strokeWidth={1.75} aria-hidden /></button></div>
          <div className="flex-1 overflow-y-auto px-4 pt-3">{rig.count > 0 && rigSwitch('rig-drawer')}<Facets groups={groups} onToggle={toggle} prefix="d" />{rig.count === 0 && rigSwitch('rig-drawer')}</div>
          <div className="grid grid-cols-2 gap-2 border-t border-[var(--line)] p-4"><button type="button" className="btn btn-line" onClick={clear}>Clear</button><button type="button" className="btn btn-act" onClick={() => dialog.current?.close()}>Show {list.length}</button></div>
        </div>
      </dialog>
      <CompareBar />
    </div>
    </>
  )
}

/** What the server prerenders: the unfiltered list, in the same layout. */
export const CollectionStatic = (p: Props) => <View {...p} query="" />

export function CollectionLive(p: Props) {
  const params = useSearchParams()
  const path = usePathname()
  // Straight into the address: the router takes a moment, and a second click in that moment would undo the first.
  // Filtering keeps up with fast clicks: the list may lag a frame behind the checkbox, never block it.
  const query = useDeferredValue(params.toString())
  return <View {...p} query={query} push={(q) => window.history.replaceState(null, '', q.size ? `?${q}` : path)} />
}
