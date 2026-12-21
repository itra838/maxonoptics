import type { Metadata } from 'next'
import { ToolPlaceholder } from '@/components/suite/ToolPlaceholder'
import { suiteTool } from '@/lib/suite/tools'
import '../sky-planner/sky-planner.css'

const tool = suiteTool('weather-scorecard')

export const metadata: Metadata = {
  title: `Maxon ${tool.name}`,
  description: tool.description,
}

export default function Page() {
  return <ToolPlaceholder tool={tool} />
}
