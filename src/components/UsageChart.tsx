import { useMemo, useState } from 'react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatNumber } from '../features/household/model'

type Range = 7 | 30

function makeUsage(totalMonth: number, range: Range) {
  const shape = Array.from({ length: range }, (_, index) => 0.76 + ((index * 17 + 13) % 11) / 25 + (index % 5 === 2 ? 0.22 : 0))
  const total = totalMonth * range / 30
  const scale = total / shape.reduce((sum, value) => sum + value, 0)
  return shape.map((value, index) => ({ day: range === 7 ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][index] : `${String(index + 1).padStart(2, '0')}`, usage: value * scale }))
}

export function UsageChart({ totalKwh, previousKwh, tall = false }: { totalKwh: number; previousKwh: number; tall?: boolean }) {
  const [range, setRange] = useState<Range>(30)
  const data = useMemo(() => makeUsage(totalKwh, range), [totalKwh, range])
  const percent = previousKwh > 0 ? ((totalKwh - previousKwh) / previousKwh) * 100 : 0

  return <section className="panel p-5 sm:p-6">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div><div className="flex items-center gap-2"><h2 className="text-sm font-semibold text-slate-100">Electricity usage</h2><span className="rounded-full border border-cyan-300/10 bg-cyan-300/[0.06] px-2 py-0.5 text-[9px] font-medium text-cyan-200/80">ESTIMATE</span></div><div className="mt-2 flex items-baseline gap-2"><span className="text-2xl font-semibold tracking-tight text-white">{formatNumber(totalKwh)} <span className="text-sm font-normal text-slate-500">kWh</span></span><span className={`text-[10px] ${percent <= 0 ? 'text-emerald-300' : 'text-amber-300'}`}>{percent <= 0 ? '↓' : '↑'} {Math.abs(percent).toFixed(1)}% vs last month</span></div></div>
      <div className="flex rounded-lg border border-white/[0.07] bg-white/[0.018] p-0.5">{([7, 30] as const).map((days) => <button key={days} type="button" onClick={() => setRange(days)} className={`rounded-md px-2.5 py-1.5 text-[10px] transition ${range === days ? 'bg-white/[0.09] text-slate-100' : 'text-slate-500 hover:text-slate-300'}`}>{days}D</button>)}</div>
    </div>
    <div className={`mt-5 w-full ${tall ? 'h-[300px]' : 'h-[210px]'}`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 6, right: 2, left: -20, bottom: 0 }}>
          <defs><linearGradient id="usageFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#32d4ee" stopOpacity={0.24} /><stop offset="95%" stopColor="#32d4ee" stopOpacity={0} /></linearGradient></defs>
          <CartesianGrid stroke="#ffffff" strokeOpacity={0.055} vertical={false} />
          <XAxis dataKey="day" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} interval={range === 30 ? 4 : 0} dy={8} />
          <YAxis tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(value: number) => `${formatNumber(value, 0)}`} />
          <Tooltip contentStyle={{ background: '#111a29', border: '1px solid rgba(148,163,184,.15)', borderRadius: 12, color: '#e2e8f0', fontSize: 12 }} labelStyle={{ color: '#94a3b8', marginBottom: 4 }} formatter={(value) => [`${formatNumber(Number(value))} kWh`, 'Estimated usage']} />
          <Area type="monotone" dataKey="usage" stroke="#45d6ed" strokeWidth={2} fill="url(#usageFill)" activeDot={{ r: 4, fill: '#a5f3fc', stroke: '#0b1220', strokeWidth: 2 }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
    <div className="mt-2 flex items-center justify-between text-[10px] text-slate-600"><span>Daily use · estimated from your appliances</span><span>Last {range} days</span></div>
  </section>
}
