import type { Metadata } from 'next'
import { Archivo } from 'next/font/google'
import { PowerApp } from '@/components/power-check/PowerApp'
import '../backfocus/backfocus.css'
import '../instrument.css'
import '../suggestions.css'
import './power-check.css'

const archivo = Archivo({ subsets: ['latin'], axes: ['wdth'], variable: '--font-archivo' })

export const metadata: Metadata = {
  title: 'Maxon 12V Power & Cold-Derating Sanity Check',
  description: 'See what a 3.2 V or 3.7 V mAh label really holds at 12 V, how long a battery runs your telescope in the cold, and when it is safe to charge.',
}

export default function Page() {
  return (
    <div className={archivo.variable}>
      <PowerApp />
    </div>
  )
}
