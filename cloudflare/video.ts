// Cloudflare's static file hosting always answers with the whole file, but Safari and iPhones play a video only
// from a server that can send the part they ask for. Jumping to a chapter needs it in every browser.
export interface Assets {
  fetch(request: Request): Promise<Response>
}

/** The bytes a "Range: bytes=…" header asks for, null when it isn't one we answer, 'none' when the file is shorter. */
export function byteRange(header: string | null, size: number): { start: number; end: number } | 'none' | null {
  const m = header?.match(/^bytes=(\d*)-(\d*)$/)
  if (!m || (!m[1] && !m[2])) return null
  // "-500" means the last 500 bytes.
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]))
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1
  if (m[1] && m[2] && Number(m[2]) < start) return null
  return start >= size ? 'none' : { start, end }
}

export async function serveVideo(request: Request, assets: Assets): Promise<Response> {
  const file = await assets.fetch(request)
  if (file.status !== 200) return file
  const headers = new Headers(file.headers)
  headers.set('accept-ranges', 'bytes')
  const wanted = request.headers.get('range'), ifRange = request.headers.get('if-range')
  if (request.method !== 'GET' || !wanted || (ifRange && ifRange !== headers.get('etag'))) return new Response(file.body, { headers })

  // The static files come without their size, which the answer has to name, so read the whole file first. Keep videos small.
  const bytes = await file.arrayBuffer()
  const range = byteRange(wanted, bytes.byteLength)
  if (!range) return new Response(bytes, { headers })
  if (range === 'none') return new Response(null, { status: 416, headers: { 'content-range': `bytes */${bytes.byteLength}` } })
  headers.set('content-range', `bytes ${range.start}-${range.end}/${bytes.byteLength}`)
  headers.delete('content-length')
  return new Response(new Uint8Array(bytes, range.start, range.end - range.start + 1), { status: 206, headers })
}
