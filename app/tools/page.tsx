import type { Metadata } from 'next'
import { SuiteSelector } from '@/components/suite/SuiteSelector'
import './sky-planner/sky-planner.css'

export const metadata: Metadata = {
  title: 'Maxon Astronomy Suite',
  description: 'Free astronomy tools from MaxonOptics: the Sky Explorer night planner, plus backfocus, 12V power and forecast-accuracy tools.',
}

export default function ToolsPage() {
  return <SuiteSelector />
}
