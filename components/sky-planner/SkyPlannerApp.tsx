'use client'
import { useState } from 'react'
import { saveProfile, useProfile } from '@/lib/sky-planner/profile-store'
import { rememberProfile } from '@/lib/sky-planner/setups'
import type { PlannerProfile } from '@/lib/astronomy/types'
import { Dashboard } from './Dashboard'
import { Onboarding } from './Onboarding'
import { FormationBackdrop } from './FormationBackdrop'
import { GearCheck } from './GearCheck'
import { SetupMenu } from './SetupMenu'

/** `about` says what the tool does, for first-time visitors and for search engines, which arrive with no setup saved. */
export function SkyPlannerApp({ about }: { about: string }) {
  const profile = useProfile()
  const [editing, setEditing] = useState<false | number>(false)
  // Returning visitors confirm their gear on every visit (owner request), so tonight's advice
  // never silently uses a setup they no longer have.
  const [gearConfirmed, setGearConfirmed] = useState(false)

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
  const askGear = !!profile && !showOnboarding && !gearConfirmed
  return (
    <div className="sp">
      {(profile === undefined || showOnboarding || askGear) && <FormationBackdrop />}
      {profile === undefined ? (
        <div className="relative z-10 grid min-h-dvh place-items-center" aria-busy="true">
          <div className="sr-only"><h1>Maxon Sky Explorer</h1><p>{about}</p><p>Loading</p></div>
        </div>
      ) : askGear ? (
        <GearCheck
          profile={profile!}
          onSame={() => setGearConfirmed(true)}
          onSwitch={openMenu}
          onChange={() => setEditing(2)}
        />
      ) : showOnboarding ? (
        <Onboarding
          key={String(editing)}
          initial={profile}
          about={about}
          initialStep={editing === false ? 0 : editing}
          onCancel={profile ? () => setEditing(false) : undefined}
          onDone={(p) => {
            change(p)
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
