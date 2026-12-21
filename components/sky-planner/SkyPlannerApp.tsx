'use client'
import { useState } from 'react'
import { Eye } from 'lucide-react'
import { saveProfile, setNightVision, useNightVision, useProfile } from '@/lib/sky-planner/profile-store'
import { Dashboard } from './Dashboard'
import { Onboarding } from './Onboarding'
import { Starfield } from './Starfield'

export function SkyPlannerApp() {
  const profile = useProfile()
  const night = useNightVision()
  const [editing, setEditing] = useState(false)

  const showOnboarding = profile === null || editing
  return (
    <div className="sp" data-night={night ? 'on' : 'off'}>
      {(profile === undefined || showOnboarding) && <Starfield night={night} />}
      {profile === undefined ? (
        <div className="relative z-10 grid min-h-dvh place-items-center" aria-busy="true">
          <span className="sr-only">Loading Sky Explorer</span>
        </div>
      ) : showOnboarding ? (
        <>
        <button
          type="button"
          className="sp-btn sp-btn-sm fixed top-4 right-4 z-20"
          aria-pressed={night}
          onClick={() => setNightVision(!night)}
          style={night ? { borderColor: 'var(--sp-accent)', background: 'var(--sp-accent-soft)' } : undefined}
        >
          <Eye className="size-3.5" aria-hidden />
          Night vision
        </button>
        <Onboarding
          initial={profile}
          onCancel={profile ? () => setEditing(false) : undefined}
          onDone={(p) => {
            saveProfile(p)
            setEditing(false)
          }}
        />
        </>
      ) : (
        <div className="sp-fade-in">
          <Dashboard profile={profile} night={night} onToggleNight={() => setNightVision(!night)} onEdit={() => setEditing(true)} />
        </div>
      )}
    </div>
  )
}
