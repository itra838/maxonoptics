// Rules every page and answer is sent with, so browsers protect visitors. Used by next.config.ts and by the Cloudflare
// build (a _headers file for the pages, cloudflare/worker.ts for /api and /videos).
export const SECURITY_HEADERS: Record<string, string> = {
  // No other website may show ours inside its own page and trick people into pressing our buttons.
  'content-security-policy': "frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
  'x-frame-options': 'DENY',
  // After the first visit a browser uses only the encrypted address, for a year.
  'strict-transport-security': 'max-age=31536000',
  'x-content-type-options': 'nosniff',
  // Other websites learn that a visitor came from us, not from which page.
  'referrer-policy': 'strict-origin-when-cross-origin',
}

/** The same rules in the form Cloudflare reads for static files. */
export const headersFile = () => `/*\n${Object.entries(SECURITY_HEADERS).map(([k, v]) => `  ${k}: ${v}`).join('\n')}\n`

/** A copy of an answer with the rules added. */
export function withSecurityHeaders(response: Response): Response {
  const out = new Response(response.body, response)
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) out.headers.set(k, v)
  return out
}
