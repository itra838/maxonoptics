import type { Metadata } from 'next'
import { SkyPlannerApp } from '@/components/sky-planner/SkyPlannerApp'
import './sky-planner.css'
import '../suggestions.css'

export const metadata: Metadata = {
  title: 'Maxon Sky Explorer: Tonight’s Sky Planner',
  description:
    'Live seeing, transparency, cloud and Moon conditions for your location, a 360° interactive sky with 12,000+ deep-sky objects, tonight’s best targets ranked for your gear, framing and mosaics for any object, and the best Moon-free nights ahead.',
}

export default function SkyPlannerPage() {
  return <SkyPlannerApp />
}
