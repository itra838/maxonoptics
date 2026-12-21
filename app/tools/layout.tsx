import type { ReactNode } from 'react'
import { SuiteNav } from '@/components/suite/SuiteNav'

export default function ToolsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative">
      <SuiteNav />
      {children}
    </div>
  )
}
