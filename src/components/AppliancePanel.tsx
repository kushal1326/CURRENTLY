import { useState, type FormEvent } from 'react'
import { APPLIANCE_PRESETS, applianceKwh, formatNumber, type Appliance, type ApplianceKind } from '../features/household/model'
import { Icon, type IconName } from './Icon'

const kindIcons: Record<ApplianceKind, IconName> = { ac: 'snow', fridge: 'home', fan: 'fan', tv: 'tv', washer: 'washer', lights: 'bulb', other: 'plug' }
const kinds = Object.keys(APPLIANCE_PRESETS) as ApplianceKind[]

export function AppliancePanel({ appliances, onUsageChange, onAdd, compact = false }: {
  appliances: Appliance[]
  onUsageChange: (id: string, hoursPerDay: number) => void
  onAdd: (appliance: Omit<Appliance, 'id' | 'trackedKwh'>) => void
  compact?: boolean
}) {
  const [showForm, setShowForm] = useState(false)

  return <section className="panel overflow-hidden">
    <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4 sm:px-6">
      <div><h2 className="text-sm font-semibold text-slate-100">Appliances</h2><p className="mt-1 text-[11px] text-slate-500">Estimated monthly consumption</p></div>
      <button type="button" onClick={() => setShowForm(true)} className="button-outline flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-[11px] font-medium text-cyan-200 transition hover:bg-cyan-300/10"><Icon name="plus" size={15} /> Add appliance</button>
    </div>
    <div className="divide-y divide-white/[0.045]">
      {(compact ? appliances.slice(0, 5) : appliances).map((appliance) => {
        const usage = applianceKwh(appliance)
        const share = appliances.reduce((sum, item) => sum + applianceKwh(item), 0) > 0 ? usage / appliances.reduce((sum, item) => sum + applianceKwh(item), 0) : 0
        return <div key={appliance.id} className="flex items-center gap-3 px-5 py-3.5 sm:px-6">
          <div className={`appliance-icon kind-${appliance.kind} grid size-9 shrink-0 place-items-center rounded-xl`}><Icon name={kindIcons[appliance.kind]} size={17} /></div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2"><p className="truncate text-xs font-medium text-slate-200">{appliance.name}</p><p className="shrink-0 text-xs font-semibold text-slate-200">{formatNumber(usage)} <span className="font-normal text-slate-500">kWh</span></p></div>
            <div className="mt-1.5 flex items-center justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-center gap-2"><div className="h-1 flex-1 overflow-hidden rounded-full bg-white/[0.06]"><div className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-blue-500" style={{ width: `${Math.max(share * 100, 2)}%` }} /></div><span className="text-[10px] text-slate-600">{Math.round(share * 100)}%</span></div>
              <label className="flex shrink-0 items-center gap-1 text-[10px] text-slate-500">h/day <input aria-label={`${appliance.name} hours per day`} className="hours-input w-12 rounded-md px-1.5 py-1 text-right text-[11px] text-slate-300 outline-none focus:border-cyan-400/40" type="number" min="0" max="24" step="0.5" value={appliance.hoursPerDay} onChange={(event) => onUsageChange(appliance.id, Math.min(24, Math.max(0, Number(event.target.value) || 0)))} /></label>
            </div>
          </div>
        </div>
      })}
    </div>
    {showForm && <ApplianceForm onClose={() => setShowForm(false)} onSave={(appliance) => { onAdd(appliance); setShowForm(false) }} />}
  </section>
}

function ApplianceForm({ onClose, onSave }: { onClose: () => void; onSave: (appliance: Omit<Appliance, 'id' | 'trackedKwh'>) => void }) {
  const [kind, setKind] = useState<ApplianceKind>('ac')
  const [name, setName] = useState(APPLIANCE_PRESETS.ac.label)
  const [watts, setWatts] = useState(APPLIANCE_PRESETS.ac.watts)
  const [hours, setHours] = useState(APPLIANCE_PRESETS.ac.hoursPerDay)

  function updateKind(next: ApplianceKind) {
    setKind(next)
    setName(APPLIANCE_PRESETS[next].label)
    setWatts(APPLIANCE_PRESETS[next].watts)
    setHours(APPLIANCE_PRESETS[next].hoursPerDay)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!name.trim() || watts <= 0) return
    onSave({ name: name.trim(), kind, watts, hoursPerDay: hours })
  }

  return <div className="modal-backdrop fixed inset-0 z-50 grid place-items-center p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <form className="panel w-full max-w-md p-6 shadow-2xl shadow-black/40" onSubmit={submit}>
      <div className="flex items-start justify-between"><div><p className="text-[10px] font-semibold uppercase tracking-[0.17em] text-cyan-300">Your home</p><h3 className="mt-1 text-lg font-semibold text-white">Add an appliance</h3><p className="mt-1 text-xs text-slate-500">Estimates use power × hours × 30 days.</p></div><button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-slate-500 hover:bg-white/5 hover:text-white"><Icon name="close" size={18} /></button></div>
      <div className="mt-5 space-y-4">
        <label className="form-label">Appliance type<select className="form-control mt-1.5" value={kind} onChange={(event) => updateKind(event.target.value as ApplianceKind)}>{kinds.map((item) => <option key={item} value={item}>{APPLIANCE_PRESETS[item].label}</option>)}</select></label>
        <label className="form-label">Name<input className="form-control mt-1.5" value={name} onChange={(event) => setName(event.target.value)} required /></label>
        <div className="grid grid-cols-2 gap-3"><label className="form-label">Power (watts)<input className="form-control mt-1.5" type="number" min="1" value={watts} onChange={(event) => setWatts(Number(event.target.value))} required /></label><label className="form-label">Hours per day<input className="form-control mt-1.5" type="number" min="0" max="24" step="0.5" value={hours} onChange={(event) => setHours(Number(event.target.value))} required /></label></div>
      </div>
      <div className="mt-6 flex justify-end gap-2"><button type="button" onClick={onClose} className="button-outline rounded-xl px-4 py-2.5 text-xs text-slate-400 hover:text-white">Cancel</button><button type="submit" className="button-primary rounded-xl px-4 py-2.5 text-xs font-semibold text-slate-950">Add to home</button></div>
    </form>
  </div>
}
