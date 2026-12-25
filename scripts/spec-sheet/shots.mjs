// Takes the Sky Explorer pictures for the spec sheet, with an example setup, night and forecast.
//   npx next build && npx next start -p 3111
//   node scripts/spec-sheet/shots.mjs http://localhost:3111
// Then run scripts/build-spec-sheet.tsx. Playwright is not a dependency of the site: any installed copy will do.
import { createRequire } from 'node:module'
import path from 'node:path'
import sharp from 'sharp'

const { chromium } = createRequire(import.meta.url)('playwright')
const base = process.argv[2] ?? 'http://localhost:3111'
const only = process.argv[3]
const OUT = import.meta.dirname
const NOW = Date.parse('2027-01-08T01:30:00Z') // evening in Boulder, a new Moon
const HOUR = 3600000

const hardware = { mode: 'imaging', consideringFirstScope: false, telescopeId: 'frac-80', apertureMm: 80, focalLengthMm: 480, eyepieceId: null, eyepieceFocalMm: 0, eyepieceAfovDeg: 0, cameraId: null, pixelUm: 3.76, sensorWidthPx: 6248, sensorHeightPx: 4176, label: '80 mm f/6 · APS-C cooled color' }
const profile = { version: 1, location: { label: 'Boulder, Colorado', lat: 40.02, lon: -105.27, timezone: 'America/Denver', bortle: 4, bortleSource: 'user' }, viewingTime: '2027-01-08T04:30:00.000Z', hardware, updatedAt: new Date(NOW).toISOString() }

/** A made-up fair night with a little cloud toward dawn. */
function forecast() {
  const t0 = Math.floor(NOW / HOUR) * HOUR - 12 * HOUR
  const hourly = Array.from({ length: 168 }, (_, i) => {
    const late = Math.max(0, i - 20)
    return { t: t0 + i * HOUR, cloudCover: Math.min(70, 6 + (i % 5) * 2 + late * 9), humidity: 48, temperature: 1 - i * 0.1, dewPoint: -8, windKph: 7, visibilityM: 24000, gustKph: 14, rainPct: 0 }
  })
  const astro = Array.from({ length: 24 }, (_, i) => ({ t: t0 + i * 3 * HOUR, cloudClass: i > 7 ? 5 : 1, seeingClass: 3, transparencyClass: 2, liftedIndex: 8 }))
  return { lat: 40.02, lon: -105.27, timezone: 'America/Denver', hourly, astro, sources: { openMeteo: 'live', sevenTimer: 'live' }, fetchedAt: new Date(NOW).toISOString() }
}

const browser = await chromium.launch()
async function open() {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, reducedMotion: 'reduce', timezoneId: 'America/Denver' })
  const page = await ctx.newPage()
  await page.clock.install({ time: NOW })
  await page.route(`${base}/api/sky-conditions**`, (r) => r.fulfill({ json: forecast() }))
  // No survey photos: the DSS2 ones are licensed for non-commercial use, and these pictures leave the tool.
  await page.route((u) => u.origin !== new URL(base).origin && /^http/.test(u.protocol), (r) => r.abort())
  await page.addInitScript((p) => {
    localStorage.setItem('maxon.skyPlanner.profile.v1', JSON.stringify(p))
    localStorage.setItem('maxon.skyPlanner.tour.v1', '1')
  }, profile)
  await page.goto(`${base}/tools/sky-planner`)
  await page.getByRole('button', { name: /same gear/i }).click()
  await page.waitForTimeout(3000)
  return page
}
/** `height` keeps only the top of a long sheet, in page pixels. */
async function save(target, name, height) {
  let png = await target.screenshot()
  if (height) { const m = await sharp(png).metadata(); png = await sharp(png).extract({ left: 0, top: 0, width: m.width, height: Math.min(m.height, height * 2) }).toBuffer() }
  await sharp(png).webp({ quality: 86 }).toFile(path.join(OUT, `${name}.webp`))
  console.log('saved', name)
}
async function find(page, q) {
  await page.keyboard.press('/')
  await page.getByPlaceholder(/Vega/).fill(q)
  await page.waitForTimeout(600)
  await page.locator('#sp-search-list [role=option]').first().click()
  await page.waitForTimeout(800)
}
async function plan(page, q) {
  await find(page, q)
  await page.locator('dialog[open]').last().getByRole('button', { name: /frame|plan/i }).first().click()
  await page.waitForTimeout(1500)
}
async function chart(page) {
  const sheet = page.locator('dialog[open]').last()
  await sheet.getByRole('radio', { name: 'Star chart' }).click()
  await page.waitForTimeout(3000)
  return sheet
}
const jobs = {
  async dashboard() {
    const page = await open()
    await save(page, 'dashboard')
  },
  async framing() {
    const page = await open()
    await plan(page, 'Double Cluster')
    await save(await chart(page), 'framing', 588)
  },
  async planet() {
    const page = await open()
    await plan(page, 'Jupiter')
    await save(await chart(page), 'planet', 640)
  },
  async comet() {
    const page = await open()
    await find(page, '161P')
    await page.waitForTimeout(1500)
    await save(page.locator('dialog[open]').last(), 'comet', 276)
  },
  async asteroid() {
    const page = await open()
    await find(page, '4 Vesta')
    await page.waitForTimeout(1500)
    await save(page.locator('dialog[open]').last(), 'asteroid', 276)
  },
  async list() {
    const page = await open()
    for (const q of ['M31', 'M42', 'M81']) {
      await plan(page, q)
      await page.locator('dialog[open]').last().getByRole('button', { name: /^add to my list/i }).first().click()
      await page.waitForTimeout(400)
      for (let i = 0; i < 4 && (await page.locator('dialog[open]').count()); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(400) }
    }
    await page.getByRole('button', { name: /my list/i }).first().click()
    await page.waitForTimeout(1500)
    await save(page.locator('dialog[open]').last(), 'list', 474)
  },
}
const failed = []
// Two at a time: drawing the sky photos keeps the processor busy.
const queue = Object.entries(jobs).filter(([k]) => !only || only.split(',').includes(k))
await Promise.all([0, 1].map(async () => {
  for (let j = queue.shift(); j; j = queue.shift()) await j[1]().catch((e) => failed.push(`${j[0]}: ${e.message}`))
}))
await browser.close()
if (failed.length) { console.error(failed.join('\n')); process.exit(1) }
