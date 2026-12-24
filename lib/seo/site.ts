// Where the site lives and what it is called. Every canonical link, sitemap entry and share link starts here.

/** The public address. When the site moves to its own domain, change it here (or set NEXT_PUBLIC_SITE_URL) and nowhere else. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://maxonoptics.maxonoptics.workers.dev').replace(/\/+$/, '')
export const SITE_NAME = 'MaxonOptics'

/** The code from Google Search Console's "HTML tag" method: only what is inside content="...". Public by design. */
export const GOOGLE_VERIFICATION = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || ''

export const absolute = (path: string) => (/^https?:\/\//.test(path) ? path : `${SITE_URL}${path}`)
