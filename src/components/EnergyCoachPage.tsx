import { useState, type FormEvent } from 'react'
import { formatNumber, formatRupees, TARIFF_PER_KWH, type Appliance } from '../features/household/model'
import { ruleBasedEnergyCoach, type CoachAnswer, type CoachInsight, type EnergyCoachContext } from '../features/coach/energyCoach'
import { Icon } from './Icon'
import { PageHeading } from './DashboardPages'

const suggestedQuestions = [
  'How can I reduce my electricity bill?',
  'Which appliance is consuming the most?',
  'How can I stay within my budget?',
  'What should I change about my AC usage?',
  'Give me a summary of my electricity usage.',
]

const toneStyles: Record<CoachInsight['tone'], { card: string; label: string; icon: 'bolt' | 'wallet' | 'snow' | 'spark' }> = {
  attention: { card: 'border-amber-300/[0.16] bg-gradient-to-br from-amber-300/[0.075] to-rose-400/[0.025]', label: 'text-amber-200', icon: 'wallet' },
  suggestion: { card: 'border-cyan-300/[0.13] bg-gradient-to-br from-cyan-300/[0.06] to-blue-400/[0.025]', label: 'text-cyan-200', icon: 'bolt' },
  steady: { card: 'border-emerald-300/[0.13] bg-gradient-to-br from-emerald-300/[0.055] to-cyan-400/[0.025]', label: 'text-emerald-200', icon: 'wallet' },
  information: { card: 'border-violet-300/[0.13] bg-gradient-to-br from-violet-300/[0.06] to-cyan-400/[0.025]', label: 'text-violet-200', icon: 'spark' },
}

function InsightCard({ insight, featured = false }: { insight: CoachInsight; featured?: boolean }) {
  const style = toneStyles[insight.tone]
  return <article className={`rounded-2xl border p-5 ${style.card} ${featured ? 'sm:p-6' : ''}`}>
    <div className="flex items-start gap-3">
      <span className={`grid size-9 shrink-0 place-items-center rounded-xl bg-white/[0.045] ${style.label}`}><Icon name={style.icon} size={17} /></span>
      <div className="min-w-0 flex-1">
        <p className={`text-[9px] font-semibold uppercase tracking-[0.14em] ${style.label}`}>{featured ? 'Priority insight' : insight.id === 'ac-plan' ? 'AC planner' : insight.id === 'budget' ? 'Budget check' : insight.id === 'missing-data' ? 'Data needed' : 'Usage pattern'}</p>
        <h3 className={`mt-1 text-sm font-semibold text-slate-100 ${featured ? 'sm:text-base' : ''}`}>{insight.title}</h3>
      </div>
    </div>
    <p className="mt-4 text-xs leading-6 text-slate-300">{insight.recommendation}</p>
    <details className="mt-4 border-t border-white/[0.07] pt-3">
      <summary className="cursor-pointer text-[10px] font-medium text-slate-500 hover:text-slate-300">Why am I seeing this?</summary>
      <p className="mt-2 text-[10px] leading-5 text-slate-500">{insight.reasoning}</p>
    </details>
  </article>
}

function CoachResponse({ response }: { response: CoachAnswer }) {
  return <article className="rounded-2xl border border-violet-300/[0.13] bg-gradient-to-br from-violet-300/[0.055] to-cyan-300/[0.025] p-5" aria-live="polite">
    <div className="flex items-center gap-2"><span className="grid size-7 place-items-center rounded-lg bg-violet-300/[0.09] text-violet-200"><Icon name="spark" size={14} /></span><p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-violet-200">Energy Coach · local answer</p></div>
    <h3 className="mt-3 text-sm font-semibold text-slate-100">{response.title}</h3>
    <p className="mt-2 text-xs leading-6 text-slate-300">{response.answer}</p>
    <p className="mt-3 border-t border-white/[0.07] pt-3 text-[10px] leading-5 text-slate-500"><span className="font-semibold text-slate-400">Based on: </span>{response.reasoning}</p>
  </article>
}

export function EnergyCoachPage({ appliances, monthlyBudget, extraAcHoursThisMonth, conversation, onAskQuestion }: { appliances: Appliance[]; monthlyBudget: number; extraAcHoursThisMonth: number; conversation: { question: string; answer: CoachAnswer } | null; onAskQuestion: (question: string) => void }) {
  const [question, setQuestion] = useState('')
  const [lastAnalysisAt, setLastAnalysisAt] = useState<number | null>(null)
  const [refreshVersion, setRefreshVersion] = useState(0)
  const context: EnergyCoachContext = { appliances, monthlyBudget, extraAcHoursThisMonth }
  const snapshot = ruleBasedEnergyCoach.analyze(context)

  function ask(rawQuestion: string) {
    const nextQuestion = rawQuestion.trim()
    if (!nextQuestion) return
    setQuestion('')
    onAskQuestion(nextQuestion)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    ask(question)
  }

  function reanalyze() {
    // The rule engine is local and deterministic; this updates its view from current props.
    ruleBasedEnergyCoach.analyze({ appliances, monthlyBudget, extraAcHoursThisMonth })
    setRefreshVersion((current) => current + 1)
    setLastAnalysisAt(Date.now())
  }

  const formattedRefresh = lastAnalysisAt === null ? 'Using current household data' : `Re-analysed at ${new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' }).format(lastAnalysisAt)}`
  return <>
    <PageHeading title="Energy Intelligence Coach" description="Turn your current estimates into clear, practical next steps." />

    <section className="panel relative overflow-hidden p-5 sm:p-6" aria-label="Energy Coach overview">
      <div className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full bg-violet-400/[0.08] blur-3xl" />
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-violet-300/[0.12] bg-violet-300/[0.07] text-violet-200"><Icon name="spark" size={19} /></span>
          <div><div className="flex flex-wrap items-center gap-2"><h2 className="text-sm font-semibold text-slate-100">Your household, understood</h2><span className="rounded-full border border-cyan-300/[0.12] bg-cyan-300/[0.045] px-2 py-1 text-[8px] font-semibold uppercase tracking-[0.12em] text-cyan-200">Offline · Rule-based</span></div><p className="mt-1.5 max-w-2xl text-[11px] leading-5 text-slate-500">Recommendations use your tracked appliances, saved budget, sample tariff and the same extra-hours input as the AC planner. No external AI service or meter data is used.</p></div>
        </div>
        <button type="button" onClick={reanalyze} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-white/[0.09] bg-white/[0.025] px-3.5 py-2.5 text-[10px] font-semibold text-slate-300 transition hover:border-cyan-300/[0.22] hover:text-cyan-100"><Icon name="spark" size={13} /> Re-analyse</button>
      </div>
      <p className="relative mt-3 text-[9px] text-slate-600" aria-live="polite">{formattedRefresh}{refreshVersion > 0 ? ' · based on the latest values' : ''}</p>
    </section>

    <section className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3" aria-label="Current energy estimate">
      <div className="metric-card panel"><p className="text-[10px] font-medium text-slate-500">Estimated monthly use</p><p className="mt-2 text-xl font-semibold text-slate-50">{formatNumber(snapshot.estimatedKwh)} <span className="text-xs font-medium text-slate-500">kWh</span></p><p className="mt-2 text-[9px] text-slate-600">From {appliances.length} tracked {appliances.length === 1 ? 'appliance' : 'appliances'}</p></div>
      <div className="metric-card panel"><p className="text-[10px] font-medium text-slate-500">Estimated monthly bill</p><p className="mt-2 text-xl font-semibold text-slate-50">{formatRupees(snapshot.estimatedBill)}</p><p className="mt-2 text-[9px] text-slate-600">At ₹{formatNumber(TARIFF_PER_KWH, 2)} per kWh</p></div>
      <div className="metric-card panel"><p className="text-[10px] font-medium text-slate-500">Budget status</p><p className={`mt-2 text-xl font-semibold ${snapshot.budgetRemaining >= 0 ? 'text-emerald-200' : 'text-amber-200'}`}>{snapshot.budgetRemaining >= 0 ? `${formatRupees(snapshot.budgetRemaining)} left` : `${formatRupees(Math.abs(snapshot.budgetRemaining))} over`}</p><p className="mt-2 text-[9px] text-slate-600">Against {formatRupees(monthlyBudget)} per month</p></div>
    </section>

    <section className="mt-6" aria-labelledby="coach-insights-heading">
      <div className="mb-3 flex items-end justify-between gap-3"><div><h2 id="coach-insights-heading" className="text-sm font-semibold text-slate-100">Priority insights</h2><p className="mt-1 text-[10px] text-slate-600">Ranked from the data CURRENTLY has right now.</p></div><span className="shrink-0 text-[9px] text-slate-600">{snapshot.insights.length} {snapshot.insights.length === 1 ? 'insight' : 'insights'}</span></div>
      {snapshot.insights.length > 0 ? <div className="grid gap-3 2xl:grid-cols-2">{snapshot.insights.map((insight, index) => <InsightCard key={insight.id} insight={insight} featured={index === 0} />)}</div> : <div className="panel p-5 text-xs leading-6 text-slate-500">There is not enough appliance information to form an insight yet. Add appliance ratings and daily runtimes to get started.</div>}
    </section>

    <section className="panel mt-6 p-5 sm:p-6" aria-labelledby="ask-coach-heading">
      <div className="flex items-start gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-cyan-300/[0.07] text-cyan-200"><Icon name="spark" size={17} /></span><div><h2 id="ask-coach-heading" className="text-sm font-semibold text-slate-100">Ask your Energy Coach</h2><p className="mt-1 text-[10px] leading-5 text-slate-600">Tap the microphone in CURRENTLY Assistant to speak, or type below. Both use the same selected language, local coach and spoken-reply settings. Answers use your latest household inputs.</p></div></div>
      <div className="mt-4 flex flex-wrap gap-2">{suggestedQuestions.map((prompt) => <button key={prompt} type="button" onClick={() => ask(prompt)} className="rounded-full border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-left text-[9px] leading-4 text-slate-400 transition hover:border-cyan-300/[0.2] hover:text-cyan-100">{prompt}</button>)}</div>
      <form onSubmit={submit} className="mt-4 flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#080e18]/80 p-1.5 pl-3 focus-within:border-cyan-300/30">
        <input value={question} onChange={(event) => setQuestion(event.target.value)} aria-label="Ask the Energy Coach a question" placeholder="Ask about use, your budget or AC plan…" className="min-w-0 flex-1 bg-transparent py-2 text-xs text-slate-200 outline-none placeholder:text-slate-600" />
        <button type="submit" disabled={!question.trim()} aria-label="Ask Energy Coach" className="grid size-9 shrink-0 place-items-center rounded-lg bg-cyan-300 text-[#07101a] transition hover:bg-cyan-200 disabled:cursor-not-allowed disabled:opacity-30"><Icon name="send" size={15} /></button>
      </form>
      {conversation && <div className="mt-4"><p className="mb-2 text-[9px] font-medium text-slate-600">You asked: “{conversation.question}”</p><CoachResponse response={conversation.answer} /></div>}
      <p className="mt-4 border-t border-white/[0.06] pt-3 text-[9px] leading-5 text-slate-600">All values are estimates based on entered appliance ratings, logged usage and a sample tariff of ₹{formatNumber(TARIFF_PER_KWH, 2)}/kWh. They are not meter readings or guaranteed savings.</p>
    </section>
  </>
}
