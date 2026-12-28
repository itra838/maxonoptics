import { describe, expect, it } from 'vitest'
import { createCommerce, type OpticsSpecs, type Product } from '@/lib/commerce'
import { parseOpticsMetafields } from '@/lib/commerce/optics'
import { listingOf, toFields, toItem } from '@/lib/store/item'
import { checkProducts } from '@/lib/store/spec-check'

const all = await createCommerce({ NEXT_PUBLIC_PLACEHOLDER_PRODUCTS: 'on' }).getProducts()
const by = (h: string) => all.find((p) => p.handle === h)!
const fields = (p: Product): OpticsSpecs => ({ ...toFields(toItem(p).x, listingOf(p).safety), ...p.optics })
/** The product as Shopify would hold it with every field filled and nothing useful in the description. */
const bare = (p: Product): Product => ({ ...p, descriptionHtml: '<p>Reworded.</p>', optics: fields(p) })

describe('spec fields', () => {
  it('carry every fact of every product without help from the description', () => {
    expect(all.length).toBe(174)
    for (const p of all) {
      const a = toItem(p), b = toItem(bare(p))
      expect(b.x, p.handle).toEqual(a.x)
      expect([b.kind, b.pillar], p.handle).toEqual([a.kind, a.pillar])
      expect(listingOf(bare(p)).box, p.handle).toEqual(listingOf(p).box)
      expect(listingOf(bare(p)).safety, p.handle).toBe(listingOf(p).safety)
    }
  })

  it('win over the description, and an empty field leaves it alone', () => {
    const p = all.find((x) => toItem(x).x.sensor && toItem(x).x.box)!
    const x = toItem({ ...p, optics: { ...p.optics, sensor_width_mm: 23.5, sensor_height_mm: 15.7 } }).x
    expect(x.sensor).toEqual([23.5, 15.7])
    expect(x.box).toEqual(toItem(p).x.box)
  })

  it('show in the specification table when the description has no line for them', () => {
    const p = by('quorvane-q571c-pro-cooled-color-camera')
    expect(listingOf(p).specs.filter((s) => /^sensor size$/i.test(s.label))).toHaveLength(1)
    expect(listingOf({ ...p, optics: fields(p) }).specs).toEqual(listingOf(p).specs)
    expect(listingOf(bare(p)).specs.map((s) => s.label)).toEqual(expect.arrayContaining(['Sensor size', 'Power']))
  })

  it('ignore values that are not on the list', () => {
    const mf = (key: string, value: string) => ({ namespace: 'optics', key, type: 'list.single_line_text_field', value }) as never
    expect(parseOpticsMetafields([mf('saddle', '["Vixen","vixen?"]'), mf('dovetail', '["Arca"]'), mf('in_the_box', '["Cable"]')])).toEqual({ saddle: ['Vixen'], in_the_box: ['Cable'] })
  })

  it('a sale collection never moves a product to another part of the store', () => {
    const p = by('drexmoor-harmonic-h10')
    const nodes = [{ handle: 'sale', title: 'Sale' }, { handle: 'mounts', title: 'Mounts' }]
    expect(toItem({ ...p, collections: { nodes } }).pillar).toBe('mounts')
    expect(toItem({ ...p, tags: [], collections: { nodes } }).pillar).toBe('mounts')
    expect(toItem({ ...p, tags: [], collections: { nodes: nodes.slice(0, 1) } }).pillar).toBe('')
  })
})

describe('product check', () => {
  const camera = by('quorvane-q571c-pro-cooled-color-camera')
  const problems = (p: Product) => checkProducts([p]).map((f) => f.problem)

  it('names a missing spec, and stays quiet about one that is there', () => {
    const optics = fields(camera)
    expect(problems({ ...camera, optics }).join()).not.toMatch(/No sensor|No flange|wording|no field yet/)
    delete optics.flange_distance_mm
    delete optics.sensor_width_mm
    expect(problems({ ...camera, descriptionHtml: '<p>x</p>', optics })).toEqual(expect.arrayContaining(['No flange distance', 'No sensor size']))
  })

  it('finds wrong units, contradictions and duplicates', () => {
    const optics = { ...fields(camera), pixel_size_um: 3760, sensor_width_mm: 2.35 }
    const text = problems({ ...camera, optics }).join('\n')
    expect(text).toMatch(/pixel size um is 3760/)
    expect(text).toMatch(/sensor width mm: the field says 2.35/)
    expect(checkProducts([camera, { ...camera, handle: 'copy' }]).map((f) => f.problem).join('\n')).toMatch(/SKU .* is also on[\s\S]*Same title as/)
  })

  it('asks for a safety note on solar filters', () => {
    const wedge = by('osterfell-herschel-wedge-1-25in')
    expect(problems(wedge)).not.toContain('No safety note on a solar product')
    expect(problems({ ...wedge, descriptionHtml: '<p>x</p>' })).toContain('No safety note on a solar product')
  })
})
