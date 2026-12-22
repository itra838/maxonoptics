'use client'
import { useSearchParams } from 'next/navigation'
import { useId, useState } from 'react'
import { SETUP_CHECK_ENDPOINT } from '@/lib/store/site'
import { useCatalogue, useRig } from './client'
import { OwnerNote } from './bits'

type State = 'idle' | 'sending' | 'sent' | 'failed' | 'copied' | 'manual'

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
      try { await navigator.clipboard.writeText(summary); setState('copied') } catch { setState('manual') }
      return
    }
    setState('sending')
    try {
      const r = await fetch(SETUP_CHECK_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ email, have: v.own, considering: v.want, question }) })
      setState(r.ok ? 'sent' : 'failed')
    } catch { setState('failed') }
  }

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
      {area('own', 'What do you have?', gear ? 'Filled in from My rig. Change anything.' : 'Telescope, mount, camera and any adapters. One per line.', v.own, setOwn, 4)}
      {area('want', 'What are you thinking of buying?', 'Names or links are fine.', v.want, setWant, 2)}
      <div><label htmlFor={`${id}-q`} className="label">Anything specific? <span className="dim font-[500]">Optional</span></label><textarea id={`${id}-q`} rows={3} className="field" value={question} onChange={(e) => setQuestion(e.target.value)} /></div>
      {live && <div><label htmlFor={`${id}-email`} className="label">Your email</label><input id={`${id}-email`} type="email" autoComplete="email" className="field" value={email} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? `${id}-email-e` : undefined} onChange={(e) => setEmail(e.target.value)} />{errors.email && <p id={`${id}-email-e`} className="small mt-1 font-[600] text-[var(--bad)]">{errors.email}</p>}</div>}
      <div className="flex flex-wrap items-center gap-4"><button type="submit" className="btn btn-act" disabled={state === 'sending'}>{live ? (state === 'sending' ? 'Sending' : 'Send my setup') : 'Copy my setup'}</button><p role="status" className="small">{state === 'copied' ? 'Copied. Paste it into an email or forum post.' : state === 'manual' ? 'Your browser blocked copying. Select the text below.' : ''}</p></div>
      {state === 'failed' && <p role="alert" className="tint-no rounded-md p-3 small text-[var(--bad)]">That didn&apos;t send. Your text is still here, so try again in a moment.</p>}
      {state === 'manual' && <pre className="overflow-x-auto whitespace-pre-wrap rounded-md bg-[var(--wash)] p-4 small">{summary}</pre>}
      {!live && <><p className="small dim">We can&apos;t take messages here yet. This makes a clean summary of your setup that you can send to anyone.</p><OwnerNote>Set NEXT_PUBLIC_SETUP_CHECK_ENDPOINT to a form service address and this becomes a working request form with an email field.</OwnerNote></>}
    </form>
  )
}
