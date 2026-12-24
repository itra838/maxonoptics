import { Archivo } from 'next/font/google'
import { PowerApp } from '@/components/power-check/PowerApp'
import { ToolLd } from '@/components/seo/ToolLd'
import { toolMeta } from '@/lib/seo/tools'
import '../backfocus/backfocus.css'
import '../instrument.css'
import '../suggestions.css'
import './power-check.css'

const archivo = Archivo({ subsets: ['latin'], axes: ['wdth'], variable: '--font-archivo' })

export const metadata = toolMeta('power-check')

export default function Page() {
  return (
    <div className={archivo.variable}>
      <ToolLd slug="power-check" />
      <PowerApp />
    </div>
  )
}
