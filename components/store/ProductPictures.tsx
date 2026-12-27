// Every product has the same five picture places. Until launch the empty ones say what goes there; a store with
// real products shows only the pictures it has.
import Image from 'next/image'
import { Moon, Package, Play, Sun, UserRound, Wrench, type LucideIcon } from 'lucide-react'
import { isConceptStore, type Image as Picture } from '@/lib/commerce'
import type { StoreItem } from '@/lib/store/item'
import { Drawing } from './Drawing'
import { Gallery, type Slide } from './Gallery'

/** What the fourth picture shows, by what the product is for. */
function inUse(i: StoreItem): { label: string; text: string; Icon: LucideIcon } {
  if (i.pillar === 'solar') return { label: 'The Sun with it', text: 'What the Sun looks like with it.', Icon: Sun }
  if (['scope', 'smart', 'eyepiece', 'barlow', 'diagonal'].includes(i.kind)) return { label: 'The Moon through it', text: 'What the Moon looks like through it.', Icon: Moon }
  if (['camera', 'filter', 'corrector'].includes(i.kind)) return { label: 'A photo from it', text: 'A real photo of the sky, made with it.', Icon: Moon }
  return { label: 'In use', text: 'Where it sits on a telescope, and what it does there.', Icon: Wrench }
}

function Soon({ Icon, title, text, list = [] }: { Icon: LucideIcon; title: string; text: string; list?: string[] }) {
  return (
    <div className="grid max-w-[34ch] justify-items-center gap-2 p-5 text-center">
      <Icon className="size-8 text-[var(--act)]" strokeWidth={1.5} aria-hidden />
      <p className="font-[650]">{title}</p>
      <p className="small dim">{text}</p>
      {list.length > 0 && <p className="small">{list.slice(0, 6).join(', ')}{list.length > 6 && ', and more'}.</p>}
      <p className="small dim">Sample space. The picture comes when the store opens.</p>
    </div>
  )
}

export function ProductPictures({ item, box, more = [] }: { item: StoreItem; box: string[]; /** Pictures after the first, from the store's own system */ more?: Picture[] }) {
  const use = inUse(item)
  const chip = item.image?.small ? (item.image.loose ? 'Similar gear, not this product' : 'Photo of this type, not this model') : null
  const slides: Slide[] = [
    { id: 'main', label: 'Main photo', thumb: <Drawing item={item} />, body: <><Drawing item={item} detail />{chip && <span className="shot-chip">{chip}</span>}</> },
    ...more.map((p, k) => ({
      id: p.url, label: p.altText ?? `Photo ${k + 2}`,
      thumb: <Image unoptimized src={p.url} alt="" width={160} height={120} className="size-full object-contain" />,
      body: <Image unoptimized src={p.url} alt={p.altText ?? `${item.title}, photo ${k + 2}`} width={p.width ?? 800} height={p.height ?? 600} className="size-full object-contain" />,
    })),
    ...(isConceptStore() ? [
      { id: 'size', label: 'Beside a person', body: <Soon Icon={UserRound} title="Beside a person" text="So you can see how big it really is." /> },
      { id: 'box', label: 'In the box', body: <Soon Icon={Package} title="Everything in the box" text="Laid out on a table, with nothing left out." list={box} /> },
      { id: 'use', label: use.label, body: <Soon Icon={use.Icon} title={use.label} text={use.text} /> },
      { id: 'video', label: '30-second video', body: <Soon Icon={Play} title="30-second video" text="Setting it up and using it, start to finish." /> },
    ] : []),
  ]
  return <Gallery slides={slides} title={item.title} />
}
