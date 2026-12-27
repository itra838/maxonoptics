'use client'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { ArrowRight, BookOpen, ChevronDown, Compass, Mail, Menu, Phone, Search, ShoppingCart, SlidersHorizontal, Telescope, X } from 'lucide-react'
import { search } from '@/lib/store/search'
import { buildSetups } from '@/lib/store/setups'
import { searchSite } from '@/lib/store/site-search'
import { usd } from '@/lib/store/item'
import { CONTACT_EMAIL, CONTACT_PHONE, TOOLS } from '@/lib/store/site'
import { cartActions, loadCatalogue, useCart, useCatalogue, useRig } from './client'
import { Drawing } from './Drawing'
import { Poster, type PosterData } from './Poster'
import { ToolArt } from './ToolArt'

export interface MenuPillar { handle: string; title: string; line: string; count: number; groups: { title: string; expert: boolean; links: { label: string; params: string; count: number }[] }[] }

const href = (handle: string, params?: string) => `/collections/${handle}${params ? `?${params}` : ''}`

function SearchBox() {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(-1)
  const router = useRouter()
  const id = useId()
  const box = useRef<HTMLFormElement>(null)
  const items = useCatalogue(open)
  const setups = useMemo(() => (items ? buildSetups(items) : []), [items])
  const found = open && items && q.trim().length > 1 ? search(items, q) : null
  const hits = found?.items.slice(0, 7) ?? []
  const show = open && q.trim().length > 1 && items !== null
  const pages = show ? searchSite(q, setups, hits.length ? 3 : 5) : []
  // Products first, then pages, as one list for the arrow keys.
  const urls = [...hits.map((h) => `/products/${h.handle}`), ...pages.map((p) => p.href)]

  useEffect(() => {
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [])

  const go = (url: string) => { setOpen(false); setAt(-1); (document.activeElement as HTMLElement | null)?.blur(); router.push(url) }

  return (
    <form ref={box} role="search" action="/search" className="relative" onSubmit={(e) => { e.preventDefault(); if (at >= 0 && urls[at]) go(urls[at]); else if (q.trim()) go(`/search?q=${encodeURIComponent(q.trim())}`) }}>
      <label htmlFor={`${id}-q`} className="sr">Search products, tools, articles and help</label>
      <input
        id={`${id}-q`} name="q" type="search" autoComplete="off" value={q} placeholder="Search products, tools, help" className="field !border-transparent !bg-white !text-[#0c1324] pr-12"
        role="combobox" aria-expanded={show} aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={at >= 0 ? `${id}-${at}` : undefined}
        onFocus={() => { setOpen(true); void loadCatalogue().catch(() => {}) }}
        onChange={(e) => { setQ(e.target.value); setAt(-1); setOpen(true) }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') { setOpen(false); setAt(-1) }
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (urls.length) setAt((at + (e.key === 'ArrowDown' ? 1 : at < 0 ? urls.length : urls.length - 1)) % urls.length) }
          if (e.key === 'Tab') setOpen(false)
        }}
      />
      <button type="submit" aria-label="Search" className="absolute inset-y-0 right-0 grid w-12 place-items-center text-[#46516b]"><Search className="size-5" strokeWidth={1.75} aria-hidden /></button>
      <div id={`${id}-list`} role="listbox" aria-label="Matching products and pages" className="suggest" hidden={!show}>
        {found?.note && <p role="presentation" className="px-2 pb-1.5 pt-1 small dim">{found.note}</p>}
        {hits.map((i, k) => (
          <div key={i.handle} id={`${id}-${k}`} role="option" aria-selected={k === at} onPointerDown={(e) => e.preventDefault()} onClick={() => go(`/products/${i.handle}`)} className="cursor-pointer">
            <span className="plate block h-12 w-16 rounded"><Drawing item={i} /></span>
            <span className="min-w-0"><span className="block truncate font-[600]">{i.title}</span><span className="small dim">{i.stock.label}</span></span>
            <span className="font-[650]">{usd(i.price)}</span>
          </div>
        ))}
        {pages.map((p, k) => {
          const n = hits.length + k
          return (
            <div key={p.href} id={`${id}-${n}`} role="option" aria-selected={n === at} onPointerDown={(e) => e.preventDefault()} onClick={() => go(p.href)} className="suggest-page cursor-pointer">
              <span className="min-w-0"><span className="block truncate font-[600]">{p.title}</span><span className="small dim block truncate">{p.text}</span></span>
              <span className="small dim whitespace-nowrap">{p.kind}</span>
            </div>
          )
        })}
        {show && !urls.length && <p className="px-3 py-4 small dim">Nothing matches “{q.trim()}”. Try a plain word such as telescope, Moon or eyepiece, or a price such as “telescope under 300”.</p>}
      </div>
      <p className="sr" role="status">{show ? `${found?.note ?? ''} ${hits.length} matching products and ${pages.length} pages` : ''}</p>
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
            <div className="grid grid-cols-2 gap-2 py-4">
              <Link href="/choose" onClick={close} className="menu-tile menu-tile-choose"><Compass className="size-5" strokeWidth={1.75} aria-hidden />Help me choose</Link>
              <Link href="/articles" onClick={close} className="menu-tile menu-tile-read"><BookOpen className="size-5" strokeWidth={1.75} aria-hidden />Articles</Link>
              <Link href="/tools" onClick={close} className="menu-tile menu-tile-tool"><Telescope className="size-5" strokeWidth={1.75} aria-hidden />Free tools</Link>
            </div>
            {pillars.map((p) => (
              <details key={p.handle} className="facet" name="shop-menu">
                <summary className="!min-h-[52px] !text-base">{p.title}<ChevronDown className="size-4" strokeWidth={1.75} aria-hidden /></summary>
                <ul className="pb-3">
                  <li><Link href={href(p.handle)} onClick={close} className="link flex min-h-11 items-center font-[600]">All {p.title.toLowerCase()} ({p.count})</Link></li>
                  {p.groups.map((g) => (
                    <li key={g.title}>
                      <p className="small dim pt-3 font-[600]">{g.title}</p>
                      <ul>{g.links.map((l) => <li key={l.label}><Link href={href(p.handle, l.params)} onClick={close} className="flex min-h-11 items-center justify-between">{l.label}<span className="dim small">{l.count}</span></Link></li>)}</ul>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
            <ul>
              {[['/setups', 'Complete setups'], ['/sale', 'Sale'], ['/brands', 'Shop by brand'], ['/rig', 'My rig'], ['/setup-check', 'Ask for a setup check'], ['/schools-and-clubs', 'Schools, clubs and businesses'], ['/help', 'Help and policies']].map(([h, l]) => <li key={h} className="border-b border-[var(--line)]"><Link href={h} onClick={close} className="flex min-h-[52px] items-center font-[600]">{l}</Link></li>)}
            </ul>
            <div className="mt-6 rounded-lg bg-[var(--wash)] p-4">
              <p className="font-[650]">Need help?</p>
              <p className="mt-2"><Link href="/help#about" onClick={close} className="flex min-h-11 items-center gap-2.5"><Phone className="size-5 text-[var(--act)]" strokeWidth={1.75} aria-hidden /><span>Call us <b className="font-[650]">{CONTACT_PHONE}</b></span></Link></p>
              <p><a href={`mailto:${CONTACT_EMAIL}`} className="flex min-h-11 items-center gap-2.5"><Mail className="size-5 text-[var(--act)]" strokeWidth={1.75} aria-hidden />{CONTACT_EMAIL}</a></p>
            </div>
          </nav>
        </div>
      </dialog>
    </>
  )
}

function Trigger({ id, open, onHover, onToggle, children }: { id: string; open: string | null; onHover: (id: string) => void; onToggle: (id: string) => void; children: React.ReactNode }) {
  return <button type="button" data-menu={id} aria-expanded={open === id} aria-controls={`mega-${id}`} onPointerEnter={(e) => { if (e.pointerType === 'mouse') onHover(id) }} onClick={() => onToggle(id)}>{children}</button>
}

function MainNav({ pillars, reads }: { pillars: MenuPillar[]; reads: PosterData[] }) {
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

  // One bright link at a time: help with choosing on store pages, articles and tools where people read and plan.
  const reading = /^\/(articles|tools)(\/|$)/.test(path)
  const hover = (id: string) => later(id, open ? 60 : 130)
  const toggle = (id: string) => { clearTimeout(timer.current); setOpen(open === id ? null : id) }
  const hold = () => clearTimeout(timer.current)
  const shut = () => setOpen(null)

  return (
    <nav aria-label="Main" ref={root} onPointerLeave={(e) => { if (e.pointerType === 'mouse') later(null, 180) }}>
      <ul className={`nav wrap !mx-auto ${reading ? 'nav-reading' : 'nav-shopping'}`}>
        {pillars.map((p) => (
          <li key={p.handle}>
            <Trigger id={p.handle} open={open} onHover={hover} onToggle={toggle}>{p.title}<ChevronDown className="size-3.5" strokeWidth={2} aria-hidden /></Trigger>
            <div id={`mega-${p.handle}`} className="mega" hidden={open !== p.handle} onPointerEnter={hold}>
              <div className="wrap grid grid-cols-4 gap-x-10 gap-y-6 py-7">
                <div>
                  <p className="h-sec font-[650]">{p.title}</p>
                  <p className="dim mt-1">{p.line}</p>
                  <Link href={href(p.handle)} onClick={() => setOpen(null)} className="btn btn-act mt-4 !mx-0 !inline-flex !min-h-11 !justify-center !px-[18px] hover:!bg-[var(--act-deep)]">See all {p.count}</Link>
                </div>
                {p.groups.filter((g) => !g.expert).map((g) => (
                  <div key={g.title}>
                    <p className="mb-2 font-[650]">{g.title}</p>
                    <ul>{g.links.map((l) => <li key={l.label}><Link href={href(p.handle, l.params)} onClick={() => setOpen(null)}>{l.label}<span>{l.count}</span></Link></li>)}</ul>
                  </div>
                ))}
                {p.groups.some((g) => g.expert) && (
                  <dl className="mega-expert">
                    {p.groups.filter((g) => g.expert).map((g) => <div key={g.title}><dt>{g.title}</dt><dd>{g.links.map((l) => <Link key={l.label} href={href(p.handle, l.params)} onClick={() => setOpen(null)}>{l.label}<span>{l.count}</span></Link>)}</dd></div>)}
                  </dl>
                )}
              </div>
            </div>
          </li>
        ))}
        <li className="nav-mid"><Link href="/setups" onPointerEnter={() => later(null, 100)}>Complete setups</Link></li>
        <li className="nav-wide"><Link href="/brands" onPointerEnter={() => later(null, 100)}>Brands</Link></li>
        <li className="nav-wide"><Link href="/sale" onPointerEnter={() => later(null, 100)}>Sale</Link></li>
        <li className="ml-auto nav-choose"><Link href="/choose" onPointerEnter={() => later(null, 100)}>Help me choose</Link></li>
        <li className="nav-hot nav-read">
          <Trigger id="articles" open={open} onHover={hover} onToggle={toggle}><BookOpen className="size-4" strokeWidth={2} aria-hidden />Articles</Trigger>
          <div id="mega-articles" className="mega" hidden={open !== 'articles'} onPointerEnter={hold}>
            <div className="wrap grid grid-cols-[1fr_3.4fr] gap-10 py-7">
              <div>
                <p className="h-sec font-[650]">Surprising things about seeing the sky</p>
                <p className="dim mt-1">Plain language, built on published research.</p>
                <Link href="/articles" onClick={shut} className="btn btn-act mt-4 !mx-0 !inline-flex !min-h-11 !justify-center !px-[18px] hover:!bg-[var(--act-deep)]">All articles</Link>
              </div>
              <div className="grid grid-cols-4 gap-3">{reads.map((a) => <Poster key={a.slug} article={a} small onClick={shut} />)}</div>
            </div>
          </div>
        </li>
        <li className="nav-hot nav-tool">
          <Trigger id="tools" open={open} onHover={hover} onToggle={toggle}><Telescope className="size-4" strokeWidth={2} aria-hidden />Free tools</Trigger>
          <div id="mega-tools" className="mega" hidden={open !== 'tools'} onPointerEnter={hold}>
            <div className="wrap grid grid-cols-[1fr_3.4fr] gap-10 py-7">
              <div>
                <p className="h-sec font-[650]">Free tools, no account</p>
                <p className="dim mt-1">Plan a night, a spacer or a battery before you spend anything, then see what your photos say.</p>
                <Link href="/tools" onClick={shut} className="btn btn-act mt-4 !mx-0 !inline-flex !min-h-11 !justify-center !px-[18px] hover:!bg-[var(--act-deep)]">All tools</Link>
                <p className="mt-3"><Link href="/setup-check" onClick={shut} className="!inline-flex !justify-start font-[600]">Ask for a setup check<ArrowRight className="size-4" strokeWidth={2} aria-hidden /></Link></p>
              </div>
              <div className="grid grid-cols-5 gap-4">
                {TOOLS.map((t) => <Link key={t.href} href={t.href} onClick={shut} className="menu-tool"><div className="tool-art"><ToolArt id={t.id} /></div><div><b className="font-[650]">{t.title}</b><p className="small dim">{t.line}</p></div></Link>)}
              </div>
            </div>
          </div>
        </li>
      </ul>
    </nav>
  )
}

export function Header({ pillars, reads }: { pillars: MenuPillar[]; reads: PosterData[] }) {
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
          <Link href="/help#about" className="icon-btn head-phone"><Phone className="size-5" strokeWidth={1.75} aria-hidden /><span className="grid text-left leading-tight"><span>Need help? Call us</span> <b>{CONTACT_PHONE}</b></span></Link>
          <Link href="/rig" className="icon-btn"><SlidersHorizontal className="size-5" strokeWidth={1.75} aria-hidden /><span className="max-[420px]:sr-only">My rig</span>{rig.count > 0 && <span className="count">{rig.count}</span>}</Link>
          <button type="button" className="icon-btn" onClick={cartActions.open} aria-haspopup="dialog"><ShoppingCart className="size-5" strokeWidth={1.75} aria-hidden /><span className="max-[420px]:sr-only">Cart</span>{inCart > 0 && <span className="count">{inCart}</span>}</button>
        </div>
      </div>
      <MainNav pillars={pillars} reads={reads} />
    </header>
  )
}
