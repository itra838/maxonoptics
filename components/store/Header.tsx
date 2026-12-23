'use client'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useId, useRef, useState } from 'react'
import { ChevronDown, Menu, Search, ShoppingCart, SlidersHorizontal, X } from 'lucide-react'
import { searchItems } from '@/lib/store/facets'
import { usd } from '@/lib/store/item'
import { TOOLS } from '@/lib/store/site'
import { cartActions, loadCatalogue, useCart, useCatalogue, useRig } from './client'
import { Drawing } from './Drawing'

export interface MenuPillar { handle: string; title: string; line: string; count: number; groups: { title: string; links: { label: string; params: string; count: number }[] }[] }

const href = (handle: string, params?: string) => `/collections/${handle}${params ? `?${params}` : ''}`

function SearchBox() {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(-1)
  const router = useRouter()
  const id = useId()
  const box = useRef<HTMLFormElement>(null)
  const items = useCatalogue(open)
  const hits = open && items && q.trim().length > 1 ? searchItems(items, q, 7) : []
  const show = open && q.trim().length > 1 && items !== null

  useEffect(() => {
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [])

  const go = (url: string) => { setOpen(false); setAt(-1); (document.activeElement as HTMLElement | null)?.blur(); router.push(url) }

  return (
    <form ref={box} role="search" action="/search" className="relative" onSubmit={(e) => { e.preventDefault(); if (at >= 0 && hits[at]) go(`/products/${hits[at].handle}`); else if (q.trim()) go(`/search?q=${encodeURIComponent(q.trim())}`) }}>
      <label htmlFor={`${id}-q`} className="sr">Search products, threads and specs</label>
      <input
        id={`${id}-q`} name="q" type="search" autoComplete="off" value={q} placeholder="Search a product, thread or spec" className="field !border-transparent !bg-white !text-[#0c1324] pr-12"
        role="combobox" aria-expanded={show} aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={at >= 0 ? `${id}-${at}` : undefined}
        onFocus={() => { setOpen(true); void loadCatalogue().catch(() => {}) }}
        onChange={(e) => { setQ(e.target.value); setAt(-1); setOpen(true) }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') { setOpen(false); setAt(-1) }
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (hits.length) setAt((at + (e.key === 'ArrowDown' ? 1 : at < 0 ? hits.length : hits.length - 1)) % hits.length) }
          if (e.key === 'Tab') setOpen(false)
        }}
      />
      <button type="submit" aria-label="Search" className="absolute inset-y-0 right-0 grid w-12 place-items-center text-[#46516b]"><Search className="size-5" strokeWidth={1.75} aria-hidden /></button>
      <div id={`${id}-list`} role="listbox" aria-label="Matching products" className="suggest" hidden={!show}>
        {hits.map((i, k) => (
          <div key={i.handle} id={`${id}-${k}`} role="option" aria-selected={k === at} onPointerDown={(e) => e.preventDefault()} onClick={() => go(`/products/${i.handle}`)} className="cursor-pointer">
            <span className="plate block h-12 w-16 rounded"><Drawing item={i} /></span>
            <span className="min-w-0"><span className="block truncate font-[600]">{i.title}</span><span className="small dim">{i.stock.label}</span></span>
            <span className="font-[650]">{usd(i.price)}</span>
          </div>
        ))}
        {show && !hits.length && <p className="px-3 py-4 small dim">Nothing matches “{q.trim()}”. Try a thread such as M48, a sensor such as IMX571, or a type such as Dobsonian.</p>}
      </div>
      <p className="sr" role="status">{show ? `${hits.length} matching products` : ''}</p>
    </form>
  )
}

function MobileMenu({ pillars }: { pillars: MenuPillar[] }) {
  const ref = useRef<HTMLDialogElement>(null)
  const path = usePathname()
  useEffect(() => { ref.current?.close() }, [path])
  const close = () => ref.current?.close()
  return (
    <>
      <button type="button" className="icon-btn menu-btn" aria-label="Open menu" onClick={() => ref.current?.showModal()}><Menu className="size-6" strokeWidth={1.75} aria-hidden /></button>
      <dialog ref={ref} className="drawer left" aria-label="Menu" onClick={(e) => { if (e.target === ref.current) close() }}>
        <div className="drawer-in">
          <div className="flex items-center justify-between border-b border-[var(--line)] py-2 pl-4 pr-2"><p className="h-sub font-[650]">Shop</p><button type="button" className="grid size-11 place-items-center" aria-label="Close menu" onClick={close}><X className="size-5" strokeWidth={1.75} aria-hidden /></button></div>
          <nav aria-label="Menu" className="flex-1 overflow-y-auto px-4 pb-8">
            {pillars.map((p) => (
              <details key={p.handle} className="facet" name="shop-menu">
                <summary className="!min-h-[52px] !text-base">{p.title}<ChevronDown className="size-4" strokeWidth={1.75} aria-hidden /></summary>
                <ul className="pb-3">
                  <li><Link href={href(p.handle)} onClick={close} className="link flex min-h-11 items-center font-[600]">All {p.title.toLowerCase()} ({p.count})</Link></li>
                  {p.groups.flatMap((g) => g.links).map((l) => <li key={l.label}><Link href={href(p.handle, l.params)} onClick={close} className="flex min-h-11 items-center justify-between">{l.label}<span className="dim small">{l.count}</span></Link></li>)}
                </ul>
              </details>
            ))}
            <ul>
              {[['/setups', 'Complete setups'], ['/rig', 'My rig'], ['/setup-check', 'Ask for a setup check'], ['/articles', 'Articles'], ...TOOLS.map((t) => [t.href, t.title]), ['/help', 'Help and policies']].map(([h, l]) => <li key={h} className="border-b border-[var(--line)]"><Link href={h} onClick={close} className="flex min-h-[52px] items-center font-[600]">{l}</Link></li>)}
            </ul>
          </nav>
        </div>
      </dialog>
    </>
  )
}

function MainNav({ pillars }: { pillars: MenuPillar[] }) {
  const [open, setOpen] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const root = useRef<HTMLElement>(null)
  const path = usePathname()
  const [seen, setSeen] = useState(path)
  if (seen !== path) { setSeen(path); setOpen(null) }
  const later = (v: string | null, ms: number) => { clearTimeout(timer.current); timer.current = setTimeout(() => setOpen(v), ms) }

  useEffect(() => {
    if (!open) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(null); root.current?.querySelector<HTMLElement>(`[data-menu="${open}"]`)?.focus() } }
    const away = (e: Event) => { if (!root.current?.contains(e.target as Node)) setOpen(null) }
    document.addEventListener('keydown', key)
    document.addEventListener('pointerdown', away)
    document.addEventListener('focusin', away)
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('pointerdown', away); document.removeEventListener('focusin', away) }
  }, [open])

  return (
    <nav aria-label="Main" ref={root} onPointerLeave={(e) => { if (e.pointerType === 'mouse') later(null, 180) }}>
      <ul className="nav wrap !mx-auto">
        {pillars.map((p) => (
          <li key={p.handle}>
            <button
              type="button" data-menu={p.handle} aria-expanded={open === p.handle} aria-controls={`mega-${p.handle}`}
              onPointerEnter={(e) => { if (e.pointerType === 'mouse') later(p.handle, open ? 60 : 130) }}
              onClick={() => { clearTimeout(timer.current); setOpen(open === p.handle ? null : p.handle) }}
            >{p.title}<ChevronDown className="size-3.5" strokeWidth={2} aria-hidden /></button>
            <div id={`mega-${p.handle}`} className="mega" hidden={open !== p.handle} onPointerEnter={() => clearTimeout(timer.current)}>
              <div className="wrap grid grid-cols-4 gap-10 py-7">
                <div>
                  <p className="h-sec font-[650]">{p.title}</p>
                  <p className="dim mt-1">{p.line}</p>
                  <Link href={href(p.handle)} onClick={() => setOpen(null)} className="btn btn-act mt-4 !mx-0 !inline-flex !min-h-11 !justify-center !px-[18px] hover:!bg-[var(--act-deep)]">See all {p.count}</Link>
                </div>
                {p.groups.map((g) => (
                  <div key={g.title}>
                    <p className="mb-2 font-[650]">{g.title}</p>
                    <ul>{g.links.map((l) => <li key={l.label}><Link href={href(p.handle, l.params)} onClick={() => setOpen(null)}>{l.label}<span>{l.count}</span></Link></li>)}</ul>
                  </div>
                ))}
              </div>
            </div>
          </li>
        ))}
        <li><Link href="/setups" onPointerEnter={() => later(null, 100)}>Complete setups</Link></li>
        <li className="ml-auto"><Link href="/articles">Articles</Link></li>
        <li><Link href="/tools">Free tools</Link></li>
        <li><Link href="/setup-check">Setup check</Link></li>
      </ul>
    </nav>
  )
}

export function Header({ pillars }: { pillars: MenuPillar[] }) {
  const rig = useRig()
  const { cart } = useCart()
  const inCart = cart?.totalQuantity ?? 0
  return (
    <header className="head night">
      <div className="wrap head-top">
        <MobileMenu pillars={pillars} />
        <Link href="/" aria-label="MaxonOptics home" className="inline-flex min-h-11 items-center"><Image src="/brand/maxon-wordmark-white.png" alt="" width={1409} height={216} loading="eager" className="h-[19px] w-auto sm:h-[22px]" /></Link>
        <div className="head-search"><SearchBox /></div>
        <div className="flex items-center justify-self-end gap-1">
          <Link href="/rig" className="icon-btn"><SlidersHorizontal className="size-5" strokeWidth={1.75} aria-hidden /><span className="max-[420px]:sr-only">My rig</span>{rig.count > 0 && <span className="count">{rig.count}</span>}</Link>
          <button type="button" className="icon-btn" onClick={cartActions.open} aria-haspopup="dialog"><ShoppingCart className="size-5" strokeWidth={1.75} aria-hidden /><span className="max-[420px]:sr-only">Cart</span>{inCart > 0 && <span className="count">{inCart}</span>}</button>
        </div>
      </div>
      <MainNav pillars={pillars} />
    </header>
  )
}
