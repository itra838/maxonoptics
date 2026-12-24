'use client'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import { filterArticles, GOALS, STOPS, type ArticleCard, type StopId } from '@/lib/articles/stops'
import { LENGTH, LightPath, PINS, SLICE } from './LightPath'
import { Thumb } from './Thumb'

interface Props { articles: ArticleCard[] }

const WINDOW = 560 // how much of the drawing the map shows at once

function View({ articles, goal, q, onChange }: Props & { goal: string; q: string; onChange?: (next: { goal?: string; q?: string }) => void }) {
  const [hot, setHot] = useState<string | null>(null)
  const [here, setHere] = useState<StopId>('sky')
  const list = useRef<HTMLDivElement>(null)
  const shown = filterArticles(articles, { goal, q })
  const on = new Set(shown.map((a) => a.slug))
  const [top, height] = SLICE[here]
  const from = Math.min(LENGTH - WINDOW, Math.max(0, top + height / 2 - WINDOW / 2)) // keeps the stop you are reading in the middle
  const count = (id: StopId) => shown.filter((a) => a.stop === id).length

  // The map marks the stop you are reading.
  useEffect(() => {
    const seen = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) setHere(e.target.id as StopId) }, { rootMargin: '-30% 0px -60% 0px' })
    list.current?.querySelectorAll('section[id]').forEach((s) => seen.observe(s))
    return () => seen.disconnect()
  }, [shown.length])

  return (
    <div className="path-page">
      <div className="path-intro">
        <h1 className="h-hero">Follow the light.</h1>
        <p className="mt-4 max-w-[60ch] text-[17px]">Starlight crosses space almost untouched. Then it meets our air, your telescope, your camera and your eye, and each one changes it. So do the mount, the battery and the weather. Pick the place where your view goes wrong.</p>
      </div>
      <nav aria-label="Stops on the light’s path" className="path-map night">
        <div className="path-view"><div className="path-roll" style={{ height: `${(LENGTH / WINDOW) * 100}%`, transform: `translateY(${(-from / LENGTH) * 100}%)` }}><LightPath>
          {articles.map((a) => {
            const [x, y] = PINS[a.slug] ?? [0, 0]
            return (
              <a key={a.slug} href={`/articles/${a.slug}`} className="lp-pin" data-hot={hot === a.slug || undefined} data-off={!on.has(a.slug) || undefined} aria-label={a.title} tabIndex={-1} onPointerEnter={() => setHot(a.slug)} onPointerLeave={() => setHot(null)}>
                <circle cx={x} cy={y} r="16" fill="transparent" /><circle className="ring" cx={x} cy={y} r="11" /><circle className="dot" cx={x} cy={y} r="5" />
              </a>
            )
          })}
        </LightPath></div>
        <p className="path-hot" aria-hidden>{articles.find((a) => a.slug === hot)?.title ?? ''}</p></div>
        <ul className="path-stops">
          {STOPS.map((s) => <li key={s.id}><a href={`#${s.id}`} aria-current={here === s.id ? 'true' : undefined}>{s.title}<span className="n">{count(s.id)}</span></a></li>)}
        </ul>
      </nav>

      <div ref={list} className="min-w-0">
        <div className="path-tools">
          <div role="group" aria-label="Show articles for" className="flex flex-wrap gap-2">
            {GOALS.map((g) => <button key={g.id} type="button" className="opt" aria-pressed={goal === g.id} onClick={() => onChange?.({ goal: goal === g.id ? '' : g.id })}>{g.title}</button>)}
          </div>
          <div className="relative min-w-0 flex-1 basis-60">
            <label htmlFor="article-q" className="sr">Search the articles</label>
            <Search className="pointer-events-none absolute left-3 top-3 size-5 text-[var(--ink-2)]" strokeWidth={1.75} aria-hidden />
            <input id="article-q" type="search" className="field !pl-10" placeholder="Search, such as guiding or Moon" value={q} onChange={(e) => onChange?.({ q: e.target.value })} />
          </div>
        </div>
        <p role="status" className="small dim mt-3 flex min-h-6 flex-wrap items-center gap-x-3">
          {shown.length === articles.length ? `${articles.length} articles along the path of the light` : `${shown.length} of ${articles.length} articles`}
          {(goal || q) && <button type="button" className="link inline-flex min-h-6 items-center gap-1" onClick={() => onChange?.({ goal: '', q: '' })}><X className="size-3.5" strokeWidth={2} aria-hidden />Show all</button>}
        </p>

        {STOPS.filter((s) => count(s.id)).map((s) => (
          <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`} className="path-sec">
            <div className="path-slice night" aria-hidden><LightPath slice={s.id} /></div>
            <h2 id={`${s.id}-h`} className="h-page">{s.title}</h2>
            <p className="dim mt-1">{s.line}</p>
            <ul className="mt-4">
              {shown.filter((a) => a.stop === s.id).map((a) => (
                <li key={a.slug} className="art-row" data-hot={hot === a.slug || undefined} onPointerEnter={() => setHot(a.slug)} onPointerLeave={() => setHot(null)}>
                  <Thumb slug={a.slug} sizes="(min-width: 640px) 240px, 128px" className="art-pic" />
                  <h3><Link href={`/articles/${a.slug}`} onFocus={() => setHot(a.slug)} onBlur={() => setHot(null)}>{a.title}</Link></h3>
                  <div className="art-row-text">
                    <p className="dim">{a.deck}</p>
                    <p className="art-num"><b>{a.number}</b> <span>{a.numberLabel}</span></p>
                    <p className="small dim mt-1">{a.minutes} minute read</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {!shown.length && (
          <div className="py-16">
            <p className="h-sec font-[650]">No article matches that yet.</p>
            <p className="dim mt-2">Try one word, such as filter, mirror or galaxy.</p>
            <button type="button" className="btn btn-line mt-4" onClick={() => onChange?.({ goal: '', q: '' })}>Show all articles</button>
          </div>
        )}
      </div>
    </div>
  )
}

/** What the server prerenders: every article, unfiltered. */
export const ArticleIndexStatic = (p: Props) => <View {...p} goal="" q="" />

export function ArticleIndex(p: Props) {
  const params = useSearchParams()
  const router = useRouter()
  const path = usePathname()
  const goal = params.get('for') ?? ''
  // Typing stays local so it never waits for the address bar.
  const [q, setQ] = useState(params.get('q') ?? '')
  return (
    <View
      {...p} goal={goal} q={q}
      onChange={(next) => {
        const to = { goal, q, ...next }
        if (next.q !== undefined) setQ(next.q)
        const url = new URLSearchParams({ ...(to.goal && { for: to.goal }), ...(to.q.trim() && { q: to.q.trim() }) })
        router.replace(`${path}${url.size ? `?${url}` : ''}`, { scroll: false })
      }}
    />
  )
}
