'use client'
import { useState } from 'react'
import { saveProfile, useProfile } from '@/lib/sky-planner/profile-store'
import { Dashboard } from './Dashboard'
import { Onboarding } from './Onboarding'
import { FormationBackdrop } from './FormationBackdrop'

export function SkyPlannerApp() {
  const profile = useProfile()
  const [editing, setEditing] = useState(false)

  const showOnboarding = profile === null || editing
  return (
    <div className="sp">
      {(profile === undefined || showOnboarding) && <FormationBackdrop />}
      {profile === undefined ? (
        <div className="relative z-10 grid min-h-dvh place-items-center" aria-busy="true">
          <span className="sr-only">Loading Maxon Sky Explorer</span>
        </div>
      ) : showOnboarding ? (
        <Onboarding
          initial={profile}
          onCancel={profile ? () => setEditing(false) : undefined}
          onDone={(p) => {
            saveProfile(p)
            setEditing(false)
          }}
        />
      ) : (
        <div className="sp-fade-in">
          <Dashboard profile={profile} onEdit={() => setEditing(true)} />
        </div>
      )}
    </div>
  )
}
