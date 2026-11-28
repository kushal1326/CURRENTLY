import { useEffect, useState } from 'react'
import { INITIAL_HOUSEHOLD, type HouseholdState } from './model.ts'

const STORAGE_KEY = 'currently-household-v1'

const applianceKinds = new Set(['ac', 'fridge', 'fan', 'tv', 'washer', 'lights', 'other'])

export function deserializeHousehold(saved: string | null): HouseholdState {
  try {
    if (!saved) return INITIAL_HOUSEHOLD
    const parsed: unknown = JSON.parse(saved)
    if (!parsed || typeof parsed !== 'object') return INITIAL_HOUSEHOLD
    const value = parsed as Partial<HouseholdState>
    const validAppliances = Array.isArray(value.appliances) && value.appliances.every((item) =>
      item && typeof item.id === 'string' && typeof item.name === 'string' && applianceKinds.has(item.kind)
      && Number.isFinite(item.watts) && item.watts > 0 && Number.isFinite(item.hoursPerDay) && item.hoursPerDay >= 0 && item.hoursPerDay <= 24
      && Number.isFinite(item.trackedKwh) && item.trackedKwh >= 0,
    )
    const validActivities = Array.isArray(value.activities) && value.activities.every((item) =>
      item && typeof item.id === 'string' && typeof item.title === 'string' && typeof item.detail === 'string' && Number.isFinite(item.at),
    )
    if (Number.isFinite(value.budget) && value.budget! > 0 && validAppliances && validActivities) return value as HouseholdState
  } catch {
    // Start with the sample household if saved browser data is unreadable.
  }
  return INITIAL_HOUSEHOLD
}

export function serializeHousehold(household: HouseholdState) {
  return JSON.stringify(household)
}

function readHousehold(): HouseholdState {
  try {
    return deserializeHousehold(localStorage.getItem(STORAGE_KEY))
  } catch {
    return INITIAL_HOUSEHOLD
  }
}

export function useHousehold() {
  const [household, setHousehold] = useState<HouseholdState>(readHousehold)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, serializeHousehold(household))
    } catch {
      // The app remains usable if browser storage is disabled or full.
    }
  }, [household])

  return [household, setHousehold] as const
}
