import { SkyPlannerApp } from '@/components/sky-planner/SkyPlannerApp'
import { ToolLd } from '@/components/seo/ToolLd'
import { suiteTool } from '@/lib/suite/tools'
import { toolMeta } from '@/lib/seo/tools'
import './sky-planner.css'
import '../suggestions.css'

export const metadata = toolMeta('sky-planner')

export default function SkyPlannerPage() {
  const tool = suiteTool('sky-planner')
  return <><ToolLd slug="sky-planner" /><SkyPlannerApp about={tool.about ?? tool.description} /></>
}
