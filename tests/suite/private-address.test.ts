import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { starterState } from '@/lib/backfocus/catalog'
import { decodeTrain, encodeTrain } from '@/lib/backfocus/permalink'
import { headersFile, withSecurityHeaders } from '@/lib/seo/security-headers'
import { fullAddress, hidePrivate, publicAddress, showAddress } from '@/lib/suite/private-address'

const SKY = '/tools/sky-planner', BF = '/tools/backfocus'

describe('what the visit counter can read', () => {
  let box: Map<string, string>
  const open = (path: string) => { const u = new URL(path, 'https://x.example'); vi.stubGlobal('window', {
    location: u, sessionStorage: { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v), removeItem: (k: string) => box.delete(k) },
    history: { replaceState: (_: unknown, __: string, to: string) => { u.href = new URL(to, u).href } },
  }); return u }
  beforeEach(() => { box = new Map() })
  afterEach(() => { showAddress({ path: SKY, search: '', hash: '' }); showAddress({ path: BF, search: '', hash: '' }); vi.unstubAllGlobals() })

  it('leaves out a shared plan, which the tool still gets', () => {
    const u = open(`${SKY}#plan=abc_-1`)
    hidePrivate()
    expect(u.href).toBe(`https://x.example${SKY}`)
    expect(fullAddress().hash).toBe('#plan=abc_-1')
    hidePrivate()
    expect(fullAddress().hash).toBe('#plan=abc_-1')
    showAddress({ ...fullAddress(), hash: '' })
    expect(fullAddress().hash).toBe('')
    expect(box.size).toBe(0)
  })
  it('leaves out where a photo was pointed', () => {
    const u = open(`${SKY}?frame=1&ra=10&name=Mine`)
    hidePrivate()
    expect(u.search).toBe('')
    expect(fullAddress().search).toBe('?frame=1&ra=10&name=Mine')
  })
  it('leaves out the notes on parts and nothing else', () => {
    const s = starterState('color')
    s.slots[0] = { ...s.slots[0], name: 'My_o.spacer', notes: 'bought from Ann_o. & Bob, ask 5' }
    s.corrector = { ...s.corrector, notes: 'second' }
    const u = open(`${BF}?${encodeTrain(s)}`)
    hidePrivate()
    expect(u.search).not.toMatch(/Ann|Bob|second/)
    const seen = decodeTrain(u.search)!, whole = decodeTrain(fullAddress().search)!
    expect(seen.issues).toEqual([])
    expect(seen.state.slots.map((x) => [x.item, x.name, x.notes])).toEqual(s.slots.map((x) => [x.item, x.name, undefined]))
    expect(whole.state.slots[0].notes).toBe('bought from Ann_o. & Bob, ask 5')
    expect(whole.state.corrector.notes).toBe('second')
  })
  it('does not bring back an old plan or train on another address', () => {
    open(`${SKY}#plan=abc`); hidePrivate()
    open(BF); expect(fullAddress()).toEqual({ path: BF, search: '', hash: '' })
    open(`${SKY}#other`); expect(fullAddress().hash).toBe('#other')
  })
  it('keeps ordinary addresses as they are', () => {
    open(SKY)
    for (const a of [{ path: SKY, search: '?utm_source=x', hash: '#top' }, { path: '/search', search: '?q=a_o.b', hash: '' }]) expect(publicAddress(a)).toEqual(a)
  })
})

describe('security headers', () => {
  it('forbid showing the site inside another one, on pages and on answers', async () => {
    expect(headersFile()).toMatch(/^\/\*\n {2}content-security-policy: .*frame-ancestors 'none'/)
    const r = withSecurityHeaders(new Response('x', { status: 206, headers: { 'set-cookie': 'a=1' } }))
    expect([r.status, r.headers.get('x-frame-options'), r.headers.get('set-cookie'), await r.text()]).toEqual([206, 'DENY', 'a=1', 'x'])
  })
})
