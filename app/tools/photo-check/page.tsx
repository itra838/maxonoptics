import { Archivo } from 'next/font/google'
import { PhotoCheckApp } from '@/components/photo-check/PhotoCheckApp'
import { ToolLd } from '@/components/seo/ToolLd'
import { toolMeta } from '@/lib/seo/tools'
import '../backfocus/backfocus.css'
import '../instrument.css'
import '../suggestions.css'
import '../power-check/power-check.css'
import './photo-check.css'

const archivo = Archivo({ subsets: ['latin'], axes: ['wdth'], variable: '--font-archivo' })

export const metadata = toolMeta('photo-check')

export default function Page() {
  return (
    <div className={archivo.variable}>
      <ToolLd slug="photo-check" />
      <PhotoCheckApp />
    </div>
  )
}
