import type { Metadata } from 'next'
import { SkyPlannerApp } from '@/components/sky-planner/SkyPlannerApp'
import './sky-planner.css'

export const metadata: Metadata = {
  title: 'Sky Explorer: Tonight’s Sky Planner | MaxonOptics',
  description:
    'Live seeing, transparency, cloud and Moon conditions for your location, a 360° interactive sky, and tonight’s best targets ranked for your telescope or camera.',
}

export default function SkyPlannerPage() {
  return <SkyPlannerApp />
}
