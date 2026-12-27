'use client'
// Four questions, answered in any order. The answers live in the address, so a result can be sent to someone else.
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useMemo } from 'react'
import { ArrowRight, Check, Info } from 'lucide-react'
import { choose, isComplete, QUESTIONS, readAnswers, type Choice } from '@/lib/store/choose'
import { usd } from '@/lib/store/item'
import { photo, SETUP_PHOTO } from '@/lib/store/photos'
import { buildSetups } from '@/lib/store/setups'
import { useCatalogue } from './client'
import { Drawing } from './Drawing'
import { PlanTonight } from './GearLink'
import { Photo } from './Photo'

function Answer({ c, best }: { c: Choice; best: boolean }) {
  const pic = c.setup && c.item.placeholder ? SETUP_PHOTO[c.setup] : undefined
  return (
    <li className={`grid content-start overflow-hidden rounded-lg border ${best ? 'border-[var(--act)]' : 'border-[var(--line)]'}`}>
      <div className="plate aspect-[16/9]">{pic ? <Photo photo={photo(pic)} decorative sizes="(min-width: 1000px) 30vw, 100vw" /> : <Drawing item={c.item} />}</div>
      <div className="grid gap-3 p-4">
        <p className={`small font-[650] ${best ? 'text-[var(--act)]' : 'dim'}`}>{c.label}</p>
        <h3 className="!mt-[-8px] text-[1.15rem]"><Link href={c.href} className="tlink">{c.title}</Link></h3>
        <p><b className="text-[20px] font-[700]">{usd(c.price)}</b>{c.parts && <span className="small dim"> for all {c.parts} parts</span>}</p>
        <ul className="grid gap-1.5 small">{c.reasons.map((r) => <li key={r} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-[var(--ok)]" strokeWidth={2.25} aria-hidden />{r}</li>)}</ul>
        <p className="flex gap-2 small"><Info className="mt-0.5 size-4 shrink-0 text-[var(--ink-2)]" strokeWidth={2} aria-hidden /><span><b className="font-[650]">Good to know.</b> {c.know}{c.read && <> <Link href={`/articles/${c.read.slug}`} className="link">{c.read.label}</Link></>}</span></p>
        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2"><Link href={c.href} className={`btn ${best ? 'btn-act' : 'btn-line'}`}>{c.parts ? 'See the whole list' : 'See it'}</Link><PlanTonight items={[c.item]} label="What it shows tonight" className="link small inline-flex min-h-9 items-center gap-1.5 font-[600]" /></div>
      </div>
    </li>
  )
}

export function Chooser() {
  const params = useSearchParams()
  const a = readAnswers(params)
  const done = isComplete(a)
  const all = useCatalogue(true)
  const key = JSON.stringify(a)
  const found = useMemo(() => { const x = readAnswers(new URLSearchParams(JSON.parse(key) as Record<string, string>)); return all && isComplete(x) ? choose(x, all, buildSetups(all)) : null }, [all, key])
  // Straight into the address, from the address: going through the router takes a moment, and an answer given in that moment would be lost.
  const set = (id: string, v: string) => { const p = new URLSearchParams(window.location.search); p.set(id, v); window.history.replaceState(null, '', `?${p}`) }
  const left = QUESTIONS.filter((q) => !a[q.id]).length
  return (
    <>
      <div className="grid gap-6 border-t border-[var(--line)] pt-6 md:grid-cols-2 md:gap-x-12">
        {QUESTIONS.map((q, k) => (
          <fieldset key={q.id}>
            <legend className="mb-2.5 text-[17px] font-[650]">{k + 1}. {q.title}</legend>
            <div className="flex flex-wrap gap-2">
              {q.options.map((o) => <label key={o.id} className="ask-opt"><input type="radio" className="sr" name={q.id} checked={a[q.id] === o.id} onChange={() => set(q.id, o.id)} />{o.label}</label>)}
            </div>
          </fieldset>
        ))}
      </div>
      <section aria-labelledby="answer-h" className="mt-10 min-h-[240px]">
        <h2 id="answer-h" className="h-sec" aria-live="polite">{!done ? (left === QUESTIONS.length ? 'Your answers appear here' : `${left} more ${left === 1 ? 'question' : 'questions'} to go`) : !found ? 'Looking through the store' : found.choices.length ? (found.over ? 'Nothing suitable at that price' : 'Here is what we would look at') : 'Nothing on sale fits that yet'}</h2>
        {done && found && (
          <>
            {found.over && found.choices.length > 0 && <p className="dim prose mt-1.5">We would rather say so than show you something that disappoints. This is the nearest that does the job. A local astronomy club is a good way to look through one first.</p>}
            <ul className="mt-5 grid items-start gap-5 md:grid-cols-2 lg:grid-cols-3">{found.choices.map((c, k) => <Answer key={c.id} c={c} best={k === 0 && !found.over} />)}</ul>
            <p className="dim small prose mt-6">Picked by size, weight, price and what comes in the box. The same rules apply to every brand. Still unsure? <Link href="/setup-check" className="link">Ask us</Link>, or <Link href="/setups" className="link inline-flex items-center gap-1">see every complete setup<ArrowRight className="size-3.5" strokeWidth={2} aria-hidden /></Link></p>
          </>
        )}
      </section>
    </>
  )
}
