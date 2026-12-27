import type { Metadata } from 'next'
import StoreLayout from './(store)/layout'
import { NotFound } from '@/components/store/NotFound'

export const metadata: Metadata = { title: 'Page not found', robots: { index: false } }

/** Any address that matches nothing. It borrows the store's header, search and footer. */
export default function Page() {
  return <StoreLayout><NotFound /></StoreLayout>
}
