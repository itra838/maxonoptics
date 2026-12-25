// Prints the Sky Explorer spec sheet (lib/suite/spec-sheet.tsx) to the PDF that /tools links to.
//   npx tsx scripts/build-spec-sheet.tsx
// Run it after a change to Sky Explorer; a test fails when the PDF is out of date. When the screens look
// different, take new pictures first with scripts/spec-sheet/shots.mjs. Needs a network connection for
// the fonts and any installed copy of Playwright, which is not a dependency of the site.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import sharp from 'sharp'
import { SITE_NAME } from '@/lib/seo/site'
import { SPEC_KEY, SpecSheet, specKey } from '@/lib/suite/spec-sheet'
import { suiteTool } from '@/lib/suite/tools'

Object.assign(globalThis, { React })
const SPEC_PDF = suiteTool('sky-planner').specSheet!
const DIR = path.join(process.cwd(), 'scripts', 'spec-sheet')
const picture = (file: string, type: string) => `data:image/${type};base64,${readFileSync(file).toString('base64')}`
// As JPEG, which the PDF keeps as it is; other formats are stored uncompressed and make it several times larger.
const shot = async (name: string) => `data:image/jpeg;base64,${(await sharp(path.join(DIR, `${name}.webp`)).jpeg({ quality: 88, chromaSubsampling: '4:4:4' }).toBuffer()).toString('base64')}`

interface Page {
  setContent(html: string, o: { waitUntil: 'networkidle' }): Promise<void>
  evaluate<T>(f: () => T | Promise<T>): Promise<T>
  pdf(o: Record<string, unknown>): Promise<Buffer>
}
interface Browser { newPage(): Promise<Page>; close(): Promise<void> }

async function main() {
  const edition = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric' }).format(new Date())
  const images = { wordmark: picture('public/brand/maxon-wordmark-white.png', 'png'), dashboard: await shot('dashboard'), framing: await shot('framing'), planet: await shot('planet'), list: await shot('list'), comet: await shot('comet'), asteroid: await shot('asteroid') }
  const html = `<!doctype html><html lang="en-US"><head><meta charset="utf-8"><title>Maxon Sky Explorer: Technical Specification</title><meta name="author" content="${SITE_NAME}">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400..600&family=Geist+Mono:wght@500&display=block"><style>${readFileSync(path.join(DIR, 'sheet.css'), 'utf8')}</style></head>
<body>${renderToStaticMarkup(<SpecSheet images={images} edition={edition} />)}</body></html>`

  const { chromium } = createRequire(import.meta.url)('playwright') as { chromium: { launch(): Promise<Browser> } }
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    await page.setContent(html, { waitUntil: 'networkidle' })
    const state = await page.evaluate(async () => {
      await document.fonts.ready
      const pages = [...document.querySelectorAll<HTMLElement>('.page')]
      return {
        fonts: document.fonts.check('600 12px Geist') && [...document.fonts].some((f) => f.family.includes('Geist') && f.status === 'loaded'),
        // Space left between the last line and the footer, in pixels.
        room: pages.map((p) => {
          const foot = p.querySelector(':scope > footer')!.getBoundingClientRect().top
          return Math.round(foot - Math.max(...[...p.querySelectorAll('*')].filter((e) => !e.closest('footer') && !e.classList.contains('body')).map((e) => e.getBoundingClientRect().bottom)))
        }),
      }
    })
    if (!state.fonts) throw new Error('The Geist fonts did not load')
    console.log('room left per page, px:', state.room.join(' '))
    if (state.room.some((r) => r < 8)) throw new Error('A page is too full: move a section in lib/suite/spec-sheet.tsx')
    const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true, tagged: true, outline: true })
    const out = path.join(process.cwd(), 'public', SPEC_PDF)
    mkdirSync(path.dirname(out), { recursive: true })
    writeFileSync(out, pdf)
    mkdirSync(path.dirname(SPEC_KEY), { recursive: true })
    writeFileSync(SPEC_KEY, `${JSON.stringify({ key: await specKey(), pages: state.room.length, bytes: pdf.length, edition }, null, 2)}\n`)
    console.log(`${SPEC_PDF}: ${state.room.length} pages, ${(pdf.length / 1e6).toFixed(1)} MB`)
  } finally {
    await browser.close()
  }
}
main().catch((e) => { console.error(e); process.exit(1) })
