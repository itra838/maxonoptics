import { Crumbs } from '@/components/store/bits'
import { RigPage } from '@/components/store/RigPage'
import { pageMeta } from '@/lib/seo/meta'

export const metadata = pageMeta({ path: '/rig', title: 'My rig', description: 'Save the gear you own and see what works with it, across the whole store.' })

export default function Page() {
  return (
    <div className="wrap">
      <Crumbs trail={[{ href: '/', label: 'Home' }, { label: 'My rig' }]} />
      <h1 className="h-page">My rig</h1>
      <p className="dim prose mb-6 mt-1">Save the gear you own, and the whole store tells you what works with it. It stays in this browser, with no account.</p>
      <RigPage />
    </div>
  )
}
