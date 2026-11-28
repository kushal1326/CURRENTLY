import { TARIFF_PER_KWH, householdKwh, type Appliance } from '../household/model.ts'

export function estimateAcPlan(appliances: Appliance[], monthlyBudget: number, extraHoursThisMonth: number) {
  const ac = appliances.find((item) => item.kind === 'ac')
  if (!ac) return null
  const safeHours = Number.isFinite(extraHoursThisMonth) ? Math.min(300, Math.max(0, extraHoursThisMonth)) : 0
  const extraKwh = (ac.watts * safeHours) / 1000
  const extraCost = extraKwh * TARIFF_PER_KWH
  const estimatedBill = householdKwh(appliances) * TARIFF_PER_KWH + extraCost
  return {
    applianceId: ac.id,
    watts: ac.watts,
    extraHours: safeHours,
    extraKwh,
    extraCost,
    estimatedBill,
    budgetRemaining: monthlyBudget - estimatedBill,
  }
}
