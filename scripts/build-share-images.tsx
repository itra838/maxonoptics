// Draws the pictures that Google and social apps show with a link: one per article and tool, plus a default.
//   npx tsx scripts/build-share-images.tsx
// Run it after adding or retitling an article or a tool. It redraws only what changed, and a test fails if you forget.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { ImageResponse } from 'next/og'
import { createElement as h } from 'react' // tsx compiles JSX to React.createElement
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import sharp from 'sharp'
import { LightPath } from '@/components/articles/LightPath'
import { cardKey, SHARE_KEYS, shareCards, type ShareCard } from '@/lib/seo/share-cards'

Object.assign(globalThis, { React })
const OUT = path.join(process.cwd(), 'public', 'og')
const INK = '#ffffff', NIGHT = '#0c1324'
const uri = (b: Buffer) => `data:image/png;base64,${b.toString('base64')}`

const wordmark = uri(readFileSync('public/brand/maxon-wordmark-white.png'))
const css = readFileSync('app/(store)/store.css', 'utf8')
const color = (stop: string) => css.match(new RegExp(`^\\.poster-${stop} \\{ background: (#[0-9a-f]{6})`, 'm'))?.[1] ?? '#1d3a8f'

/** The article's own stretch of the light path, or the sky map for everything else. */
async function side(card: ShareCard) {
  if (!card.stop) return sharp('public/figures/sky-explorer.webp').resize(440, 630, { fit: 'cover' }).png().toBuffer()
  const svg = renderToStaticMarkup(h(LightPath, { slice: card.stop, hot: card.slug }))
    .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="440" height="630" preserveAspectRatio="xMidYMid slice" ')
  return sharp(Buffer.from(svg)).resize(440, 630, { fit: 'cover' }).png().toBuffer()
}

async function draw(card: ShareCard) {
  const picture = uri(await side(card))
  const image = new ImageResponse(
    <div style={{ display: 'flex', width: '100%', height: '100%', background: NIGHT, color: INK }}>
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: 760, padding: '54px 48px 54px 56px', background: color(card.stop ?? 'sky') }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: card.big.length > 12 ? 74 : 116, letterSpacing: '-0.04em', lineHeight: 1 }}>{card.big}</div>
          <div style={{ display: 'flex', marginTop: 18, fontSize: 30, lineHeight: 1.3 }}>{card.small}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: 44, lineHeight: 1.2 }}>{card.title}</div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={wordmark} alt="" width={196} height={30} style={{ marginTop: 34 }} />
        </div>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={picture} alt="" width={440} height={630} />
    </div>,
    { width: 1200, height: 630 },
  )
  return sharp(Buffer.from(await image.arrayBuffer())).png({ palette: true, quality: 90 }).toBuffer()
}

async function main() {
  const had: Record<string, string> = existsSync(SHARE_KEYS) ? JSON.parse(readFileSync(SHARE_KEYS, 'utf8')) : {}
  const keys: Record<string, string> = {}
  let drawn = 0
  for (const card of shareCards()) {
    const file = path.join(OUT, `${card.name}.png`)
    keys[card.name] = cardKey(card)
    if (had[card.name] === keys[card.name] && existsSync(file)) continue
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, await draw(card))
    drawn++
  }
  // Only pictures this script made before, and whose page is gone.
  for (const name of Object.keys(had)) if (!(name in keys)) rmSync(path.join(OUT, `${name}.png`), { force: true })
  writeFileSync(SHARE_KEYS, `${JSON.stringify(keys, null, 2)}\n`)
  console.log(`${drawn} drawn, ${Object.keys(keys).length} in all`)
}
void main()
