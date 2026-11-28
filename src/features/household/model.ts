export type ApplianceKind = 'ac' | 'fridge' | 'fan' | 'tv' | 'washer' | 'lights' | 'other'

export interface Appliance {
  id: string
  name: string
  kind: ApplianceKind
  watts: number
  hoursPerDay: number
  trackedKwh: number
}

export interface Activity {
  id: string
  title: string
  detail: string
  at: number
}

export interface HouseholdState {
  budget: number
  appliances: Appliance[]
  activities: Activity[]
}

export const TARIFF_PER_KWH = 8.4
export const DEFAULT_BUDGET = 3000

export const APPLIANCE_PRESETS: Record<ApplianceKind, { label: string; watts: number; hoursPerDay: number }> = {
  ac: { label: 'Air conditioner', watts: 1500, hoursPerDay: 4 },
  fridge: { label: 'Refrigerator', watts: 180, hoursPerDay: 8 },
  fan: { label: 'Fan', watts: 70, hoursPerDay: 10 },
  tv: { label: 'Television', watts: 100, hoursPerDay: 4 },
  washer: { label: 'Washing machine', watts: 500, hoursPerDay: 0.5 },
  lights: { label: 'Lights', watts: 60, hoursPerDay: 5 },
  other: { label: 'Other appliance', watts: 300, hoursPerDay: 2 },
}

export const INITIAL_HOUSEHOLD: HouseholdState = {
  budget: DEFAULT_BUDGET,
  appliances: [
    { id: 'ac-1', name: 'Living room AC', kind: 'ac', watts: 1500, hoursPerDay: 4, trackedKwh: 0 },
    { id: 'fridge-1', name: 'Refrigerator', kind: 'fridge', watts: 180, hoursPerDay: 8, trackedKwh: 0 },
    { id: 'fan-1', name: 'Ceiling fans · 3', kind: 'fan', watts: 210, hoursPerDay: 10, trackedKwh: 0 },
    { id: 'tv-1', name: 'Television', kind: 'tv', watts: 100, hoursPerDay: 4, trackedKwh: 0 },
    { id: 'washer-1', name: 'Washing machine', kind: 'washer', watts: 500, hoursPerDay: 0.5, trackedKwh: 0 },
    { id: 'lights-1', name: 'LED lights · 6', kind: 'lights', watts: 60, hoursPerDay: 5, trackedKwh: 0 },
  ],
  activities: [
    { id: 'sample-1', title: 'Sample household loaded', detail: 'Estimates are ready to personalize', at: Date.now() - 1000 * 60 * 42 },
    { id: 'sample-2', title: 'Monthly budget set', detail: '₹3,000 planned for this month', at: Date.now() - 1000 * 60 * 60 * 5 },
    { id: 'sample-3', title: 'Usage estimate updated', detail: 'Based on appliance power and hours', at: Date.now() - 1000 * 60 * 60 * 24 },
  ],
}

export function applianceKwh(appliance: Appliance) {
  return (appliance.watts * appliance.hoursPerDay * 30) / 1000 + appliance.trackedKwh
}

export function householdKwh(appliances: Appliance[]) {
  return appliances.reduce((total, appliance) => total + applianceKwh(appliance), 0)
}

export function formatRupees(value: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value)
}

export function formatNumber(value: number, digits = 1) {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: digits }).format(value)
}

export function makeActivity(title: string, detail: string): Activity {
  return { id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`, title, detail, at: Date.now() }
}
