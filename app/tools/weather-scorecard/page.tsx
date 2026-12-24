import { ToolPlaceholder } from '@/components/suite/ToolPlaceholder'
import { suiteTool } from '@/lib/suite/tools'
import { ToolLd } from '@/components/seo/ToolLd'
import { toolMeta } from '@/lib/seo/tools'
import '../sky-planner/sky-planner.css'

const tool = suiteTool('weather-scorecard')

export const metadata = toolMeta('weather-scorecard')

export default function Page() {
  return <><ToolLd slug={tool.slug} /><ToolPlaceholder tool={tool} /></>
}
