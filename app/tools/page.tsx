import { SuiteSelector } from '@/components/suite/SuiteSelector'
import { JsonLd } from '@/components/seo/JsonLd'
import { pageMeta, shareImage } from '@/lib/seo/meta'
import { breadcrumbLd } from '@/lib/seo/breadcrumb'
import { SUITE_TOOLS } from '@/lib/suite/tools'
import './sky-planner/sky-planner.css'

const list = new Intl.ListFormat('en-US')

export const metadata = pageMeta({
  path: '/tools', title: 'Free Astronomy Tools and Calculators', image: shareImage('tools/suite', 'Maxon Astronomy Suite'),
  description: `Free astronomy tools that run in your browser: ${list.format(SUITE_TOOLS.filter((t) => t.status === 'live').map((t) => t.seo.short))}. No account needed.`,
})

export default function ToolsPage() {
  return <><JsonLd data={breadcrumbLd([{ href: '/', label: 'Home' }, { label: 'Free tools' }])} /><SuiteSelector /></>
}
