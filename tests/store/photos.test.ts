import { existsSync, readdirSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import credits from '@/data/store/photo-credits.json'
import { createCommerce } from '@/lib/commerce'
import { toItem } from '@/lib/store/item'
import { photo, PHOTO_IDS, PILLAR_PHOTO, SETUP_PHOTO } from '@/lib/store/photos'
import { SETUPS } from '@/lib/store/setups'
import { PILLARS } from '@/lib/store/site'

const all = (await createCommerce({ NEXT_PUBLIC_PLACEHOLDER_PRODUCTS: 'on' }).getProducts()).map(toItem)

describe('photos', () => {
  it('credits every photo with an author, a license that allows shop use, and its source', () => {
    expect(Object.keys(credits)).toEqual(PHOTO_IDS)
    for (const [id, c] of Object.entries(credits)) {
      expect(c.author, id).toMatch(/\S/)
      expect(c.license, id).toMatch(/^(CC0|Public domain|CC BY(-SA)? \d\.\d( [a-z]{2})?)$/)
      expect(c.licenseUrl, id).toMatch(/^https:\/\/creativecommons\.org\//)
      expect(c.source, id).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/)
    }
  })

  it('ships both sizes of every photo, small enough to load fast, and nothing uncredited', () => {
    for (const p of PHOTO_IDS.map(photo)) for (const [f, max] of [[p.url, 330], [p.small, 60]] as const) {
      expect(existsSync(`public${f}`), f).toBe(true)
      expect(statSync(`public${f}`).size / 1024, f).toBeLessThan(max)
    }
    expect(readdirSync('public/photos').filter((f) => f.endsWith('.webp'))).toHaveLength(PHOTO_IDS.length * 2)
  })

  it('gives every placeholder product a stand-in photo, and no real product one', () => {
    for (const i of all) if (i.image?.small) expect(i.placeholder, i.handle).toBe(true)
    expect(all.filter((i) => i.placeholder && !i.image?.small).map((i) => i.handle)).toEqual([])
  })

  it('has a photo for every category and every placeholder setup', () => {
    for (const p of PILLARS) expect(PILLAR_PHOTO[p.handle], p.handle).toBeDefined()
    const slugs = SETUPS.map((s) => s.slug)
    for (const s of Object.keys(SETUP_PHOTO)) expect(slugs).toContain(s)
  })
})
