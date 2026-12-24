import { Archivo } from 'next/font/google'
import { BackfocusApp } from '@/components/backfocus/BackfocusApp'
import { ToolLd } from '@/components/seo/ToolLd'
import { toolMeta } from '@/lib/seo/tools'
import './backfocus.css'
import '../instrument.css'
import '../suggestions.css'

// The width axis lets headings echo the extended MAXON wordmark without a second family.
const archivo = Archivo({ subsets: ['latin'], axes: ['wdth'], variable: '--font-archivo' })

export const metadata = toolMeta('backfocus')

export default function Page() {
  return (
    <div className={archivo.variable}>
      <ToolLd slug="backfocus" />
      <BackfocusApp />
    </div>
  )
}
