import type { Metadata } from 'next'
import { Archivo } from 'next/font/google'
import { BackfocusApp } from '@/components/backfocus/BackfocusApp'
import './backfocus.css'
import '../instrument.css'
import '../suggestions.css'

// The width axis lets headings echo the extended MAXON wordmark without a second family.
const archivo = Archivo({ subsets: ['latin'], axes: ['wdth'], variable: '--font-archivo' })

export const metadata: Metadata = {
  title: 'Maxon Backfocus & Optical-Train Reference',
  description: 'Check your camera spacing against your flattener or reducer: exact filter glass shift, caliper readings, thread checks, shim stacks and a field tuning sheet.',
}

export default function Page() {
  return (
    <div className={archivo.variable}>
      <BackfocusApp />
    </div>
  )
}
