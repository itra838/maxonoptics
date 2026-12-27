'use client'
import { useSearchParams } from 'next/navigation'
import { useId, useState } from 'react'
import { CONTACT_EMAIL, SETUP_CHECK_ENDPOINT } from '@/lib/store/site'
import { useCatalogue, useRig } from './client'

type State = 'idle' | 'sending' | 'sent' | 'failed' | 'copied' | 'manual' | 'opened'

export function SetupCheckForm() {
  const id = useId()
  const params = useSearchParams()
  const handle = params.get('product')
  const all = useCatalogue(Boolean(handle))
  const product = all?.find((i) => i.handle === handle)?.title ?? ''
  const rig = useRig()
  const gear = rig.items.map((i) => i.title).join('\n')
  const [own, setOwn] = useState<string | null>(null)
  const [want, setWant] = useState<string | null>(null)
  const [question, setQuestion] = useState('')
  const [email, setEmail] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [state, setState] = useState<State>('idle')
  const live = Boolean(SETUP_CHECK_ENDPOINT)
  const v = { own: own ?? gear, want: want ?? product }
  const summary = `Setup check\n\nWhat I have:\n${v.own || 'Nothing yet'}\n\nWhat I'm considering:\n${v.want}\n\nQuestion:\n${question || 'Will this all work together?'}`

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const err: Record<string, string> = {}
    if (!v.want.trim() && !question.trim()) err.want = 'Tell us which product, or ask a question below.'
    if (live && !/^\S+@\S+\.\S+$/.test(email)) err.email = 'Enter an email address, such as name@example.com, so we can reply.'
    setErrors(err)
    const first = Object.keys(err)[0]
    if (first) { document.getElementById(`${id}-${first}`)?.focus(); return }
    if (!live) {
      window.location.assign(`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Setup check')}&body=${encodeURIComponent(summary)}`)
      setState('opened')
      return
    }
    setState('sending')
    try {
      const r = await fetch(SETUP_CHECK_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ email, have: v.own, considering: v.want, question }) })
      setState(r.ok ? 'sent' : 'failed')
    } catch { setState('failed') }
  }

  const copy = async () => { try { await navigator.clipboard.writeText(summary); setState('copied') } catch { setState('manual') } }

  if (state === 'sent') return <div role="status" className="tint-fits rounded-lg p-6"><h2 className="h-sec text-[var(--ok)]">We have your setup</h2><p className="mt-2">We&apos;ll reply to {email}.</p></div>
  const area = (key: 'own' | 'want', label: string, hint: string, value: string, set: (s: string) => void, rows: number) => (
    <div>
      <label htmlFor={`${id}-${key}`} className="label">{label}</label>
      <p id={`${id}-${key}-h`} className="small dim mb-1.5">{hint}</p>
      <textarea id={`${id}-${key}`} rows={rows} className="field" value={value} aria-describedby={`${id}-${key}-h${errors[key] ? ` ${id}-${key}-e` : ''}`} aria-invalid={Boolean(errors[key])} onChange={(e) => set(e.target.value)} />
      {errors[key] && <p id={`${id}-${key}-e`} className="small mt-1 font-[600] text-[var(--bad)]">{errors[key]}</p>}
    </div>
  )
  return (
    <form noValidate onSubmit={submit} className="grid max-w-[640px] gap-5">
      {!live && <p className="rounded-md bg-[var(--wash)] p-3">This form writes an email for you. The button at the end opens your own email app with everything filled in, and nothing is sent until you press send there. No email app on this device? Copy the text instead.</p>}
      {area('own', 'What do you have?', gear ? 'Filled in from My rig. Change anything.' : 'Telescope, mount, camera and any adapters. One per line.', v.own, setOwn, 4)}
      {area('want', 'What are you thinking of buying?', 'Names or links are fine.', v.want, setWant, 2)}
      <div><label htmlFor={`${id}-q`} className="label">Anything specific? <span className="dim font-[500]">Optional</span></label><textarea id={`${id}-q`} rows={3} className="field" value={question} onChange={(e) => setQuestion(e.target.value)} /></div>
      {live && <div><label htmlFor={`${id}-email`} className="label">Your email</label><input id={`${id}-email`} type="email" autoComplete="email" className="field" value={email} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? `${id}-email-e` : undefined} onChange={(e) => setEmail(e.target.value)} />{errors.email && <p id={`${id}-email-e`} className="small mt-1 font-[600] text-[var(--bad)]">{errors.email}</p>}</div>}
      <div className="flex flex-wrap items-center gap-4"><button type="submit" className="btn btn-act" disabled={state === 'sending'}>{live ? (state === 'sending' ? 'Sending' : 'Send my setup') : 'Open it in my email app'}</button>{!live && <button type="button" className="btn btn-line" onClick={copy}>Copy the text</button>}<p role="status" className="small">{state === 'opened' ? `Your email app should be open now. If nothing happened, copy the text and send it to ${CONTACT_EMAIL}.` : state === 'copied' ? `Copied. Paste it into an email to ${CONTACT_EMAIL}.` : state === 'manual' ? 'Your browser blocked copying. Select the text below.' : ''}</p></div>
      {state === 'failed' && <p role="alert" className="tint-no rounded-md p-3 small text-[var(--bad)]">That didn&apos;t send. Your text is still here, so try again in a moment.</p>}
      {state === 'manual' && <pre className="overflow-x-auto whitespace-pre-wrap rounded-md bg-[var(--wash)] p-4 small">{summary}</pre>}
    </form>
  )
}
