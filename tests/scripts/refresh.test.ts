import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { rebuildIfBehind, type Env } from '@/cloudflare/refresh'

const env = (built: string | null, hook: string | undefined = 'https://hook.example/1'): Env => ({
  ASSETS: { fetch: async () => (built === null ? new Response('', { status: 404 }) : new Response(`${built}\n`)) }, DEPLOY_HOOK_URL: hook,
})
const hook = (status = 200) => vi.fn(async () => new Response('{}', { status }))

describe('hourly check', () => {
  it('starts a build only when Shopify has moved on', async () => {
    const f = hook()
    expect(await rebuildIfBehind(env('a'), async () => 'a', f)).toBe('up to date')
    expect(f).not.toHaveBeenCalled()
    expect(await rebuildIfBehind(env('a'), async () => 'b', f)).toContain('new build started')
    expect(f).toHaveBeenCalledExactlyOnceWith('https://hook.example/1', { method: 'POST' })
  })
  it('leaves the site alone without a hook, without a stamp, and when Shopify fails', async () => {
    const f = hook()
    expect(await rebuildIfBehind({ ...env('a'), DEPLOY_HOOK_URL: undefined }, async () => 'b', f)).toContain('off')
    expect(await rebuildIfBehind(env(null), async () => 'b', f)).toContain('skipped')
    expect(await rebuildIfBehind(env('a'), async () => { throw new Error('busy') }, f)).toBe('skipped: busy')
    expect(f).not.toHaveBeenCalled()
  })
  it('the Worker and the pages use the same shop', () => {
    const [pages, worker] = ['.env.production', 'wrangler.jsonc'].map((p) => readFileSync(p, 'utf8'))
    for (const key of ['NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN', 'NEXT_PUBLIC_SHOPIFY_STOREFRONT_TOKEN']) {
      const value = new RegExp(`^${key}=(.+)$`, 'm').exec(pages)![1].trim()
      expect(worker).toContain(`"${key}": "${value}"`)
    }
  })
})
