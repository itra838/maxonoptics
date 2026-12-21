'use client'
import { useState } from 'react'
import { saveProfile, useProfile } from '@/lib/sky-planner/profile-store'
import { Dashboard } from './Dashboard'
import { Onboarding } from './Onboarding'
import { FormationBackdrop } from './FormationBackdrop'
import { GearCheck } from './GearCheck'

export function SkyPlannerApp() {
  const profile = useProfile()
  const [editing, setEditing] = useState<false | number>(false)
  // Returning visitors confirm their gear on every visit (owner request), so tonight's advice
  // never silently uses a setup they no longer have.
  const [gearConfirmed, setGearConfirmed] = useState(false)

  const showOnboarding = profile === null || editing !== false
  const askGear = !!profile && !showOnboarding && !gearConfirmed
  return (
    <div className="sp">
      {(profile === undefined || showOnboarding || askGear) && <FormationBackdrop />}
      {profile === undefined ? (
        <div className="relative z-10 grid min-h-dvh place-items-center" aria-busy="true">
          <span className="sr-only">Loading Maxon Sky Explorer</span>
        </div>
      ) : askGear ? (
        <GearCheck
          profile={profile!}
          onSame={() => setGearConfirmed(true)}
          onChange={() => setEditing(2)}
        />
      ) : showOnboarding ? (
        <Onboarding
          key={String(editing)}
          initial={profile}
          initialStep={editing === false ? 0 : editing}
          onCancel={profile ? () => setEditing(false) : undefined}
          onDone={(p) => {
            saveProfile(p)
            setGearConfirmed(true)
            setEditing(false)
          }}
        />
      ) : (
        <div className="sp-fade-in">
          <Dashboard profile={profile} onEdit={() => setEditing(0)} />
        </div>
      )}
    </div>
  )
}
