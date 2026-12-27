import type { Metadata } from 'next'
import { NotFound } from '@/components/store/NotFound'

export const metadata: Metadata = { title: 'Page not found', robots: { index: false } }
export default function Page() { return <NotFound /> }
