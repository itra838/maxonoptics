import type { Metadata } from 'next'
import { Crumbs } from '@/components/store/bits'
import { RigPage } from '@/components/store/RigPage'

export const metadata: Metadata = { title: 'My rig', description: 'Add the gear you own and see what fits it, across the whole store.', alternates: { canonical: '/rig' } }

export default function Page() {
  return (
    <div className="wrap">
      <Crumbs trail={[{ href: '/', label: 'Home' }, { label: 'My rig' }]} />
      <h1 className="h-page">My rig</h1>
      <p className="dim prose mb-6 mt-1">What you own, checked against itself and against everything in the store.</p>
      <RigPage />
    </div>
  )
}
