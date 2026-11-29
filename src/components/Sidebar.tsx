import type { PageKey } from '../types'
import { Icon, type IconName } from './Icon'

const items: { id: PageKey; label: string; icon: IconName }[] = [
  { id: 'overview', label: 'Overview', icon: 'grid' },
  { id: 'appliances', label: 'Appliances', icon: 'plug' },
  { id: 'usage', label: 'Usage', icon: 'chart' },
  { id: 'budget', label: 'Budget', icon: 'wallet' },
  { id: 'energy-coach', label: 'Energy Coach', icon: 'spark' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
]

export function Sidebar({ active, onNavigate }: { active: PageKey; onNavigate: (page: PageKey) => void }) {
  return <aside className="sidebar flex flex-col border-b border-white/[0.07] bg-[#090e19] px-4 py-4 lg:min-h-screen lg:border-b-0 lg:border-r lg:px-5 lg:py-7">
    <div className="flex items-center gap-3 px-1">
      <div className="brand-mark grid size-10 place-items-center rounded-[14px] text-cyan-200"><Icon name="bolt" size={23} /></div>
      <div><p className="text-[15px] font-semibold tracking-[0.18em] text-slate-100">CURRENTLY</p><p className="mt-0.5 text-[10px] tracking-[0.14em] text-slate-500">ENERGY, IN YOUR HANDS</p></div>
    </div>

    <div className="mt-10 hidden px-2 text-[10px] font-semibold uppercase tracking-[0.17em] text-slate-600 lg:block">Workspace</div>
    <nav className="mt-5 flex gap-1.5 overflow-x-auto lg:flex-col lg:overflow-visible" aria-label="Main navigation">
      {items.map((item) => <button key={item.id} type="button" onClick={() => onNavigate(item.id)} aria-current={active === item.id ? 'page' : undefined} className={`nav-item group flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] transition-colors ${active === item.id ? 'nav-item-active text-white' : 'text-slate-500 hover:bg-white/[0.035] hover:text-slate-200'}`}>
        <Icon name={item.icon} size={18} /> <span>{item.label}</span>{item.id === 'overview' && active === item.id && <span className="ml-auto hidden size-1.5 rounded-full bg-cyan-300 lg:block" />}
      </button>)}
    </nav>

    <div className="mt-auto hidden lg:block">
      <div className="mb-5 rounded-2xl border border-cyan-300/10 bg-gradient-to-br from-cyan-400/[0.08] to-violet-500/[0.07] p-4">
        <div className="flex items-center gap-2 text-[11px] font-medium text-cyan-200"><span className="size-1.5 rounded-full bg-cyan-300 shadow-[0_0_10px_#67e8f9]" /> Home connected</div>
        <p className="mt-2 text-[11px] leading-5 text-slate-500">Your personal energy snapshot is ready.</p>
      </div>
      <div className="flex items-center gap-3 border-t border-white/[0.07] pt-4">
        <div className="grid size-9 place-items-center rounded-full bg-[#172537] text-xs font-semibold text-cyan-100">H</div>
        <div><p className="text-xs font-medium text-slate-300">My household</p><p className="mt-0.5 text-[10px] text-slate-600">Personal energy space</p></div>
        <Icon name="settings" size={16} className="ml-auto text-slate-600" />
      </div>
    </div>
  </aside>
}
