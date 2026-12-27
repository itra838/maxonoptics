'use client'
import { useState } from 'react'
import { saveProfile, useProfile } from '@/lib/sky-planner/profile-store'
import { rememberProfile, sameGear } from '@/lib/sky-planner/setups'
import type { PlannerProfile } from '@/lib/astronomy/types'
import { Dashboard } from './Dashboard'
import { Onboarding } from './Onboarding'
import { FormationBackdrop } from './FormationBackdrop'
import { GearCheck } from './GearCheck'
import { SetupMenu } from './SetupMenu'
import { StoreGear } from './StoreGear'
import { pendingGear } from '@/lib/suite/pending-gear'

/** `about` says what the tool does, for first-time visitors and for search engines, which arrive with no setup saved. */
export function SkyPlannerApp({ about }: { about: string }) {
  const profile = useProfile()
  const [editing, setEditing] = useState<false | number>(false)
  // Returning visitors confirm their gear on every visit (owner request), so tonight's advice
  // never silently uses a setup they no longer have.
  const [gearConfirmed, setGearConfirmed] = useState(false)

  // Gear sent over from the store. It is used only once the visitor says so here.
  const sent = pendingGear.use()

  const [menu, setMenu] = useState(false)
  // Every telescope and place that was in use stays in the list, with its latest changes.
  const change = (p: PlannerProfile) => {
    if (profile) rememberProfile(profile)
    saveProfile(rememberProfile(p))
  }
  const openMenu = () => {
    if (profile) rememberProfile(profile)
    setMenu(true)
  }

  const showOnboarding = profile === null || editing !== false
  const askStore = !!profile && editing === false && !!sent && !sameGear(sent, profile.hardware)
  const askGear = !!profile && !showOnboarding && !gearConfirmed && !askStore
  return (
    <div className="sp">
      {(profile === undefined || showOnboarding || askGear || askStore) && <FormationBackdrop />}
      {profile === undefined ? (
        <div className="relative z-10 grid min-h-dvh place-items-center" aria-busy="true">
          <div className="sr-only"><h1>Maxon Sky Explorer</h1><p>{about}</p><p>Loading</p></div>
        </div>
      ) : askStore ? (
        <StoreGear
          hardware={sent}
          now={profile!.hardware}
          onUse={() => {
            change({ ...profile!, hardware: sent })
            pendingGear.set(null)
            setGearConfirmed(true)
          }}
          onKeep={() => pendingGear.set(null)}
        />
      ) : askGear ? (
        <GearCheck
          profile={profile!}
          onSame={() => setGearConfirmed(true)}
          onSwitch={openMenu}
          onChange={() => setEditing(2)}
        />
      ) : showOnboarding ? (
        <Onboarding
          key={`${editing}${profile === null && sent ? '-sent' : ''}`}
          sent={profile === null ? sent : null}
          initial={profile}
          about={about}
          initialStep={editing === false ? 0 : editing}
          onCancel={profile ? () => setEditing(false) : undefined}
          onDone={(p) => {
            change(p)
            pendingGear.set(null)
            setGearConfirmed(true)
            setEditing(false)
          }}
        />
      ) : (
        <div className="sp-fade-in">
          <Dashboard profile={profile} onEdit={() => setEditing(0)} onSwitch={openMenu} />
        </div>
      )}
      {menu && profile && (
        <SetupMenu
          profile={profile}
          onUse={(p) => change({ ...profile, ...p })}
          onRename={(p) => saveProfile({ ...profile, ...p })}
          onAdd={(step) => {
            setMenu(false)
            setEditing(step)
          }}
          onClose={() => setMenu(false)}
        />
      )}
    </div>
  )
}
