import { breadcrumbLd } from '@/lib/seo/breadcrumb'
import { toolLd } from '@/lib/seo/schema'
import { suiteTool } from '@/lib/suite/tools'
import { JsonLd } from './JsonLd'

/** Structured data for a suite tool's page. A tool that isn't built yet only gets its place in the site. */
export function ToolLd({ slug }: { slug: string }) {
  const t = suiteTool(slug)
  return (
    <>
      {t.status === 'live' && <JsonLd data={toolLd(t)} />}
      <JsonLd data={breadcrumbLd([{ href: '/', label: 'Home' }, { href: '/tools', label: 'Free tools' }, { label: t.name }])} />
    </>
  )
}
