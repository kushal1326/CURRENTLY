import type { FormEvent } from 'react'
import { AppliancePanel } from './AppliancePanel'
import { Icon } from './Icon'
import { UsageChart } from './UsageChart'
import { applianceKwh, formatNumber, formatRupees, TARIFF_PER_KWH, type Activity, type Appliance } from '../features/household/model'
import type { PageKey } from '../types'

function MetricCard({ label, value, unit, note, icon, accent, onClick }: { label: string; value: string; unit?: string; note: string; icon: 'bolt' | 'wallet' | 'chart' | 'home'; accent: string; onClick?: () => void }) {
  return <button type="button" onClick={onClick} className={`metric-card panel text-left ${onClick ? 'cursor-pointer transition hover:-translate-y-0.5 hover:border-white/[0.13]' : 'cursor-default'}`}>
    <div className="flex items-start justify-between"><div><p className="text-[10px] font-medium text-slate-500">{label}</p><p className="mt-2 text-[23px] font-semibold tracking-tight text-slate-50">{value}<span className="ml-1 text-xs font-medium text-slate-500">{unit}</span></p></div><span className={`metric-icon ${accent}`}><Icon name={icon} size={17} /></span></div>
    <p className="mt-2 text-[10px] text-slate-500">{note}</p>
  </button>
}

function ActivityList({ activities }: { activities: Activity[] }) {
  function timeLabel(at: number) {
    return new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' }).format(at)
  }
  return <section className="panel p-5 sm:p-6">
    <div className="flex items-center justify-between"><div><h2 className="text-sm font-semibold text-slate-100">Recent activity</h2><p className="mt-1 text-[11px] text-slate-500">Updates around your home</p></div><Icon name="clock" size={17} className="text-slate-600" /></div>
      <div className="mt-4 space-y-4">{activities.slice(0, 4).map((activity, index) => <div key={activity.id} className="flex gap-3"><div className={`activity-line relative mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg ${index === 0 ? 'text-cyan-200' : 'text-slate-500'}`}><Icon name={index === 0 ? 'bolt' : 'check'} size={14} /></div><div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-2"><p className="text-[11px] font-medium text-slate-300">{activity.title}</p><span className="shrink-0 text-[9px] text-slate-600">{timeLabel(activity.at)}</span></div><p className="mt-1 text-[10px] text-slate-600">{activity.detail}</p></div></div>)}</div>
  </section>
}

function InsightCard({ appliances, budgetLeft, onNavigate }: { appliances: Appliance[]; budgetLeft: number; onNavigate: (page: PageKey) => void }) {
  const total = appliances.reduce((sum, item) => sum + applianceKwh(item), 0)
  const largest = [...appliances].sort((a, b) => applianceKwh(b) - applianceKwh(a))[0]
  const share = largest && total ? Math.round((applianceKwh(largest) / total) * 100) : 0
  return <section className="insight-card relative overflow-hidden rounded-2xl border border-violet-300/[0.11] p-5">
    <div className="pointer-events-none absolute -right-12 -top-12 size-36 rounded-full bg-violet-400/[0.08] blur-3xl" />
    <div className="relative flex items-center gap-2"><span className="grid size-7 place-items-center rounded-lg bg-violet-300/[0.1] text-violet-200"><Icon name="spark" size={15} /></span><p className="text-xs font-semibold text-slate-100">A little energy insight</p></div>
    <p className="relative mt-3 text-[11px] leading-[1.7] text-slate-400">{largest ? <><span className="font-medium text-slate-200">{largest.name}</span> is your biggest estimated load at <span className="font-medium text-violet-200">{share}%</span> of monthly use. Try reducing its daily runtime to see how your estimate changes.</> : 'Add an appliance to start seeing energy insights.'}</p>
    <div className="relative mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3"><span className={`text-[10px] ${budgetLeft >= 0 ? 'text-emerald-300' : 'text-amber-300'}`}>{budgetLeft >= 0 ? `${formatRupees(budgetLeft)} budget remaining` : `${formatRupees(Math.abs(budgetLeft))} over budget`}</span><button type="button" onClick={() => onNavigate('appliances')} className="flex items-center gap-1 text-[10px] text-violet-200 transition hover:text-white">Review <Icon name="arrow" size={13} /></button></div>
  </section>
}

export function OverviewPage({ appliances, activities, totalKwh, bill, budget, budgetLeft, previousKwh, onUsageChange, onAddAppliance, onNavigate }: {
  appliances: Appliance[]; activities: Activity[]; totalKwh: number; bill: number; budget: number; budgetLeft: number; previousKwh: number
  onUsageChange: (id: string, hours: number) => void
  onAddAppliance: (appliance: Omit<Appliance, 'id' | 'trackedKwh'>) => void
  onNavigate: (page: PageKey) => void
}) {
  const compared = ((totalKwh - previousKwh) / previousKwh) * 100
  return <>
    <PageHeading title="Your home, in sync." description="A clearer picture of the energy powering your everyday." />
    <div className="mb-5 flex items-center gap-2 rounded-xl border border-amber-300/[0.1] bg-amber-200/[0.025] px-3.5 py-2.5 text-[10px] text-amber-100/70"><span className="size-1.5 shrink-0 rounded-full bg-amber-200/80" /><span><strong className="font-medium text-amber-100/90">Sample estimates</strong> · personalize appliance power and usage for a closer estimate. Not meter data.</span></div>
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <MetricCard label="Monthly consumption" value={formatNumber(totalKwh)} unit="kWh" note="Estimated from tracked appliances" icon="bolt" accent="metric-cyan" />
      <MetricCard label="Estimated monthly bill" value={formatRupees(bill)} note={`At ₹${formatNumber(TARIFF_PER_KWH, 2)} per kWh`} icon="wallet" accent="metric-violet" />
      <MetricCard label="Budget remaining" value={formatRupees(budgetLeft)} note={`${formatRupees(budget)} monthly budget`} icon="home" accent="metric-green" onClick={() => onNavigate('budget')} />
      <MetricCard label="Usage vs last month" value={`${Math.abs(compared).toFixed(1)}%`} unit={compared <= 0 ? 'less' : 'more'} note={`${formatNumber(previousKwh)} kWh previous month`} icon="chart" accent="metric-blue" />
    </div>
    <div className="mt-4"><UsageChart totalKwh={totalKwh} previousKwh={previousKwh} /></div>
    <div className="mt-4 grid gap-4 2xl:grid-cols-[1.08fr_.92fr]">
      <AppliancePanel appliances={appliances} onUsageChange={onUsageChange} onAdd={onAddAppliance} compact />
      <div className="flex flex-col gap-4"><InsightCard appliances={appliances} budgetLeft={budgetLeft} onNavigate={onNavigate} /><ActivityList activities={activities} /></div>
    </div>
  </>
}

export function AppliancesPage({ appliances, onUsageChange, onAddAppliance }: { appliances: Appliance[]; onUsageChange: (id: string, hours: number) => void; onAddAppliance: (item: Omit<Appliance, 'id' | 'trackedKwh'>) => void }) {
  const total = appliances.reduce((sum, item) => sum + applianceKwh(item), 0)
  return <><PageHeading title="Your appliances" description="Tune the estimates to match how your home runs." /><div className="mb-5 grid grid-cols-2 gap-3"><div className="metric-card panel"><p className="text-[10px] text-slate-500">Tracked appliances</p><p className="mt-2 text-xl font-semibold text-white">{appliances.length}</p></div><div className="metric-card panel"><p className="text-[10px] text-slate-500">Estimated monthly use</p><p className="mt-2 text-xl font-semibold text-white">{formatNumber(total)} <span className="text-xs font-normal text-slate-500">kWh</span></p></div></div><AppliancePanel appliances={appliances} onUsageChange={onUsageChange} onAdd={onAddAppliance} /><p className="mt-3 px-1 text-[10px] leading-5 text-slate-600">Estimates are based on rated watts × daily runtime × 30 days, plus any usage you log this month.</p></>
}

export function UsagePage({ appliances, totalKwh, previousKwh }: { appliances: Appliance[]; totalKwh: number; previousKwh: number }) {
  const ranked = [...appliances].sort((a, b) => applianceKwh(b) - applianceKwh(a))
  return <><PageHeading title="Usage, made visible." description="See where your household electricity is going." /><UsageChart totalKwh={totalKwh} previousKwh={previousKwh} tall /><section className="panel mt-4 p-5 sm:p-6"><div className="flex items-center justify-between"><div><h2 className="text-sm font-semibold text-slate-100">Consumption by appliance</h2><p className="mt-1 text-[11px] text-slate-500">Estimated monthly share · {formatNumber(totalKwh)} kWh total</p></div><Icon name="chart" size={18} className="text-cyan-200" /></div><div className="mt-5 space-y-4">{ranked.map((item) => { const amount = applianceKwh(item); return <div key={item.id}><div className="mb-1.5 flex justify-between text-[11px]"><span className="text-slate-300">{item.name}</span><span className="text-slate-400">{formatNumber(amount)} kWh <span className="text-slate-600">· {totalKwh ? Math.round(amount / totalKwh * 100) : 0}%</span></span></div><div className="h-1.5 overflow-hidden rounded-full bg-white/[0.05]"><div className="usage-gradient h-full rounded-full" style={{ width: `${totalKwh ? Math.max(1, amount / totalKwh * 100) : 0}%` }} /></div></div>})}</div></section></>
}

export function BudgetPage({ budget, bill, budgetLeft, onSetBudget }: { budget: number; bill: number; budgetLeft: number; onSetBudget: (value: number) => void }) {
  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const next = Number(new FormData(event.currentTarget).get('budget')); if (Number.isFinite(next) && next > 0) onSetBudget(next) }
  const progress = budget > 0 ? Math.min((bill / budget) * 100, 100) : 0
  return <><PageHeading title="A budget that feels right." description="Set a monthly limit and keep an eye on your estimate." /><section className="budget-hero panel relative overflow-hidden p-6 sm:p-8"><div className="pointer-events-none absolute -right-14 -top-24 size-72 rounded-full bg-cyan-300/[0.07] blur-[70px]" /><div className="relative"><span className="rounded-full border border-cyan-200/10 bg-cyan-200/[0.05] px-2.5 py-1 text-[9px] font-semibold tracking-[0.13em] text-cyan-100/75">MONTHLY PLAN</span><p className="mt-6 text-[11px] text-slate-500">Your budget</p><p className="mt-1 text-4xl font-semibold tracking-tight text-white">{formatRupees(budget)}</p><p className="mt-2 text-xs text-slate-500">Estimated bill is {formatRupees(bill)} this month.</p>
    <div className="mt-7 h-2 overflow-hidden rounded-full bg-white/[0.06]"><div className={`h-full rounded-full transition-all ${progress > 88 ? 'bg-gradient-to-r from-amber-300 to-rose-400' : 'bg-gradient-to-r from-cyan-300 to-blue-500'}`} style={{ width: `${progress}%` }} /></div><div className="mt-2 flex justify-between text-[10px]"><span className="text-slate-500">{progress.toFixed(0)}% of budget estimated</span><span className={budgetLeft >= 0 ? 'text-emerald-300' : 'text-rose-300'}>{budgetLeft >= 0 ? `${formatRupees(budgetLeft)} left` : `${formatRupees(Math.abs(budgetLeft))} over`}</span></div>
    </div></section><form key={budget} onSubmit={submit} className="panel mt-4 p-5 sm:p-6"><div><h2 className="text-sm font-semibold text-slate-100">Adjust monthly budget</h2><p className="mt-1 text-[11px] text-slate-500">Choose the amount that works for your household.</p></div><div className="mt-4 flex flex-col gap-3 sm:flex-row"><label className="relative flex-1"><span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-500">₹</span><input name="budget" className="form-control pl-8 text-sm" aria-label="Monthly budget in rupees" type="number" min="1" step="50" defaultValue={budget} /></label><button type="submit" className="button-primary rounded-xl px-5 py-3 text-xs font-semibold text-slate-950">Save budget</button></div></form><div className="panel mt-4 flex gap-3 p-5"><span className="grid size-8 shrink-0 place-items-center rounded-xl bg-violet-300/[0.08] text-violet-200"><Icon name="spark" size={16} /></span><div><p className="text-xs font-semibold text-slate-200">Your estimate, at a glance</p><p className="mt-1 text-[11px] leading-5 text-slate-500">This estimate applies a sample tariff of ₹{formatNumber(TARIFF_PER_KWH, 2)} per kWh. Actual bills may vary with your provider, slab rates, taxes and meter readings.</p></div></div></>
}

export function SettingsPage({ language, setLanguage, speakResponses, setSpeakResponses }: { language: string; setLanguage: (value: string) => void; speakResponses: boolean; setSpeakResponses: (value: boolean) => void }) {
  return <><PageHeading title="Make it yours." description="Set how CURRENTLY speaks and responds at home." /><section className="panel divide-y divide-white/[0.06]">
      <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"><div><h2 className="text-xs font-semibold text-slate-200">Voice language</h2><p className="mt-1 text-[11px] text-slate-500">Used for speech recognition and spoken replies when your browser supports it.</p></div><select aria-label="Voice language" className="form-control w-full sm:w-48" value={language} onChange={(event) => setLanguage(event.target.value)}><option value="en-IN">English · India</option><option value="hi-IN">Hindi · India</option><option value="kn-IN">Kannada · India</option></select></div>
    <div className="flex items-center justify-between gap-3 p-5 sm:p-6"><div><h2 className="text-xs font-semibold text-slate-200">Spoken replies</h2><p className="mt-1 text-[11px] text-slate-500">Read assistant responses aloud using your browser.</p></div><button type="button" role="switch" aria-checked={speakResponses} aria-label="Spoken replies" onClick={() => setSpeakResponses(!speakResponses)} className={`toggle-track ${speakResponses ? 'toggle-on' : ''}`}><span /></button></div>
  </section><div className="mt-4 rounded-xl border border-amber-300/[0.1] bg-amber-200/[0.025] p-4"><p className="text-[10px] font-semibold uppercase tracking-[0.13em] text-amber-100/80">About your data</p><p className="mt-1.5 text-[11px] leading-5 text-slate-500">This prototype keeps appliance and budget settings in this browser only. Sample values are estimates, not live readings from your utility.</p></div></>
}

export function PageHeading({ title, description }: { title: string; description: string }) {
  return <div className="mb-5"><p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-cyan-300/70">YOUR ENERGY SNAPSHOT</p><h1 className="mt-1.5 text-[25px] font-semibold leading-tight tracking-[-0.04em] text-white sm:text-[29px]">{title}</h1><p className="mt-1.5 text-[11px] leading-5 text-slate-500">{description}</p></div>
}

