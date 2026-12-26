import { describe, expect, it } from 'vitest'
import { byteRange, serveVideo } from '@/cloudflare/video'

const bytes = Uint8Array.from({ length: 1000 }, (_, i) => i % 251)
const assets = { fetch: async () => new Response(bytes, { headers: { etag: '"a"' } }) }
const ask = (headers: Record<string, string>) => serveVideo(new Request('https://x.test/videos/a.mp4', { headers }), assets)

describe('video parts on Cloudflare', () => {
  it('sends exactly the part that was asked for', async () => {
    for (const [range, start, end] of [['bytes=0-1', 0, 1], ['bytes=250-650', 250, 650], ['bytes=299-300', 299, 300], ['bytes=900-', 900, 999], ['bytes=-10', 990, 999], ['bytes=0-99999', 0, 999]] as const) {
      const r = await ask({ range })
      expect(r.status, range).toBe(206)
      expect(r.headers.get('content-range')).toBe(`bytes ${start}-${end}/1000`)
      expect(new Uint8Array(await r.arrayBuffer()), range).toEqual(bytes.slice(start, end + 1))
    }
  })
  it('sends the whole file otherwise, and refuses a part past its end', async () => {
    for (const h of [{}, { range: 'bytes=0-1,5-6' }, { range: 'bytes=0-1', 'if-range': '"old"' }] as Record<string, string>[]) {
      const r = await ask(h)
      expect(r.status).toBe(200)
      expect(r.headers.get('accept-ranges')).toBe('bytes')
      expect((await r.arrayBuffer()).byteLength).toBe(1000)
    }
    expect((await ask({ range: 'bytes=1000-' })).status).toBe(416)
    expect(byteRange('bytes=5-2', 1000)).toBeNull()
  })
})
