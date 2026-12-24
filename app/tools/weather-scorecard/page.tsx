import { Archivo } from 'next/font/google'
import { ScorecardApp } from '@/components/scorecard/ScorecardApp'
import { ToolLd } from '@/components/seo/ToolLd'
import { toolMeta } from '@/lib/seo/tools'
import '../backfocus/backfocus.css'
import '../instrument.css'
import '../suggestions.css'
import '../power-check/power-check.css'
import './weather-scorecard.css'

const archivo = Archivo({ subsets: ['latin'], axes: ['wdth'], variable: '--font-archivo' })

export const metadata = toolMeta('weather-scorecard')

export default function Page() {
  return (
    <div className={archivo.variable}>
      <ToolLd slug="weather-scorecard" />
      <ScorecardApp />
    </div>
  )
}
