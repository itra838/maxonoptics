'use client'
import { useId, useState } from 'react'
import { REVIEW_ENDPOINT } from '@/lib/store/site'
import { OwnerNote } from './bits'
import { useRig } from './client'

const EASE = ['Hard to fit', 'Took some work', 'Average', 'Easy', 'Dropped straight in']

/** Asks for what helps the next buyer: the rest of the rig, how it fitted, what it fixed. Hidden from customers until reviews have somewhere to go. */
export function ReviewForm({ handle, title }: { handle: string; title: string }) {
  const id = useId()
  const rig = useRig()
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle')
  const [missing, setMissing] = useState<string[]>([])
  if (!REVIEW_ENDPOINT && process.env.NODE_ENV === 'production') return null
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const gaps = ['rating', 'body', 'email'].filter((k) => !String(data.get(k) ?? '').trim())
    setMissing(gaps)
    if (gaps.length) { document.getElementById(`${id}-${gaps[0]}`)?.focus(); return }
    if (!REVIEW_ENDPOINT) return
    data.set('product', handle)
    setState('sending')
    try { setState((await fetch(REVIEW_ENDPOINT, { method: 'POST', body: data, headers: { Accept: 'application/json' } })).ok ? 'sent' : 'failed') } catch { setState('failed') }
  }
  const err = (k: string, text: string) => missing.includes(k) && <p id={`${id}-${k}-e`} className="small mt-1 font-[600] text-[var(--bad)]">{text}</p>
  if (state === 'sent') return <p role="status" className="tint-fits mt-8 rounded-md p-4 font-[600] text-[var(--ok)]">Thank you. Your review appears once we&apos;ve matched it to your order.</p>
  return (
    <details className="facet mt-8 border-t">
      <summary className="!min-h-[52px] !text-[16px]">Write a review of the {title}</summary>
      <form noValidate onSubmit={submit} className="grid max-w-[640px] gap-5 pb-8 pt-2">
        <fieldset>
          <legend className="label">Your rating</legend>
          <div className="flex flex-wrap gap-2">{[1, 2, 3, 4, 5].map((k) => <label key={k} className="opt"><input id={k === 1 ? `${id}-rating` : undefined} className="sr" type="radio" name="rating" value={k} aria-describedby={missing.includes('rating') ? `${id}-rating-e` : undefined} />{k} star{k > 1 && 's'}</label>)}</div>
          {err('rating', 'Choose a rating from 1 to 5.')}
        </fieldset>
        <div><label className="label" htmlFor={`${id}-setup`}>What do you use it with?</label><input key={rig.items.length} id={`${id}-setup`} name="setup" className="field" defaultValue={rig.items.map((i) => i.title).join(', ')} placeholder="Mount, camera, adapters" /></div>
        <div><label className="label" htmlFor={`${id}-ease`}>How did it fit your setup?</label><select id={`${id}-ease`} name="ease" className="field" defaultValue="3">{EASE.map((l, k) => <option key={l} value={k + 1}>{l}</option>)}</select></div>
        <div><label className="label" htmlFor={`${id}-solved`}>What problem did it solve? <span className="dim font-[500]">Optional</span></label><input id={`${id}-solved`} name="solved" className="field" /></div>
        <div><label className="label" htmlFor={`${id}-body`}>Your review</label><textarea id={`${id}-body`} name="body" rows={5} className="field" aria-invalid={missing.includes('body')} aria-describedby={missing.includes('body') ? `${id}-body-e` : undefined} />{err('body', 'Write a sentence or two about how it performed.')}</div>
        <div><label className="label" htmlFor={`${id}-photo`}>Photo of your rig or image <span className="dim font-[500]">Optional</span></label><input id={`${id}-photo`} name="photo" type="file" accept="image/jpeg,image/png,image/webp" className="field" /></div>
        <div><label className="label" htmlFor={`${id}-email`}>Email on your order <span className="dim font-[500]">Never published</span></label><input id={`${id}-email`} name="email" type="email" autoComplete="email" className="field" aria-invalid={missing.includes('email')} aria-describedby={missing.includes('email') ? `${id}-email-e` : undefined} />{err('email', 'Enter the email you ordered with, so we can confirm the purchase.')}</div>
        <button type="submit" className="btn btn-act justify-self-start" disabled={!REVIEW_ENDPOINT || state === 'sending'}>{state === 'sending' ? 'Sending' : 'Send review'}</button>
        {state === 'failed' && <p role="alert" className="small text-[var(--bad)]">That didn&apos;t send. Your text is still here, so try again in a moment.</p>}
        {!REVIEW_ENDPOINT && <OwnerNote>Customers don&apos;t see this form until NEXT_PUBLIC_REVIEW_ENDPOINT is set, or a review app replaces it. Check each review against an order before publishing it.</OwnerNote>}
      </form>
    </details>
  )
}
