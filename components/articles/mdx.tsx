// What an article's text can use besides plain markdown.
import Link from 'next/link'
import { compileMDX } from 'next-mdx-remote/rsc'
import { Photo } from '@/components/store/Photo'
import { slugify } from '@/lib/articles/content'
import { photo, type PhotoId } from '@/lib/store/photos'
import { Dial } from './dials'
import { FIGURES } from './figures'

const words = (node: React.ReactNode): string => (typeof node === 'string' ? node : Array.isArray(node) ? node.map(words).join('') : '')

function Cite({ nums }: { nums: string }) {
  return <sup className="cite">{nums.split(',').map((n) => <a key={n} href={`#source-${n}`} aria-label={`Source ${n}`}>{n}</a>)}</sup>
}

function Fig({ id, children }: { id: string; children: React.ReactNode }) {
  const Draw = (FIGURES as Record<string, () => React.ReactNode>)[id]
  if (!Draw) throw new Error(`Unknown figure "${id}"`)
  return <figure className="fig"><div className="pan">{Draw()}</div><figcaption>{children}</figcaption></figure>
}

function Pic({ id, children }: { id: PhotoId; children: React.ReactNode }) {
  return <figure className="fig"><div className="aspect-[16/9] overflow-hidden rounded-md"><Photo photo={photo(id)} sizes="(min-width: 1000px) 720px, 100vw" /></div><figcaption>{children} <Link href="/help/photos" className="link">Photo credits</Link></figcaption></figure>
}

const Note = ({ title, children }: { title: string; children: React.ReactNode }) => <aside className="note"><p className="font-[650]">{title}</p>{children}</aside>

/** A ```table block: cells split by |, the first row is the header. */
function Table({ text }: { text: string }) {
  const [head, ...rows] = text.trim().split('\n').map((r) => r.split('|').map((c) => c.trim()))
  if (rows.some((r) => r.length !== head.length)) throw new Error(`Uneven table: ${head.join(' | ')}`)
  return (
    <div className="scroll-x art-table" tabIndex={0} role="region" aria-label={`Table: ${head.join(', ')}`}>
      <table className="tbl"><thead><tr>{head.map((h) => <th scope="col" key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r[0]}>{r.map((c, i) => (i ? <td key={i}>{c}</td> : <th scope="row" key={i}>{c}</th>))}</tr>)}</tbody></table>
    </div>
  )
}

const components = {
  Cite, Dial, Fig, Pic, Note,
  h2: ({ children }: { children?: React.ReactNode }) => <h2 id={slugify(words(children))} className="h-sec">{children}</h2>,
  a: ({ href = '', children }: { href?: string; children?: React.ReactNode }) => (href.startsWith('/') ? <Link href={href} className="link">{children}</Link> : <a href={href} className="link">{children}</a>),
  pre: ({ children }: { children?: React.ReactElement<{ className?: string; children?: string }> }) => (children?.props.className === 'language-table' ? <Table text={children.props.children ?? ''} /> : <pre>{children}</pre>),
}

export const renderArticle = async (source: string) => (await compileMDX({ source, components: components as unknown as Parameters<typeof compileMDX>[0]['components'] })).content
