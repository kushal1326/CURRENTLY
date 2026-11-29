import { useEffect, useRef, useState } from 'react'
import { Sidebar } from './components/Sidebar'
import { VoiceAssistant } from './components/VoiceAssistant'
import { EnergyCoachPage } from './components/EnergyCoachPage'
import { AppliancesPage, BudgetPage, OverviewPage, SettingsPage, UsagePage } from './components/DashboardPages'
import { householdKwh, TARIFF_PER_KWH, type Appliance } from './features/household/model'
import { applyCommandAction, processCommand, type CommandContext } from './features/assistant/commandEngine'
import { resolveSpeechLocale } from './features/assistant/speechLanguage'
import { useHousehold } from './features/household/useHousehold'
import { ruleBasedEnergyCoach, shouldRouteToEnergyCoach, type CoachAnswer } from './features/coach/energyCoach'
import type { PageKey } from './types'

const PREVIOUS_MONTH_KWH = 347.2
const SETTINGS_KEY = 'currently-preferences-v1'
function getPreferences() {
  try {
    const value = localStorage.getItem(SETTINGS_KEY)
    if (value) {
      const parsed = JSON.parse(value) as { language?: string; speakResponses?: boolean }
      return { language: resolveSpeechLocale(parsed.language ?? ''), speakResponses: typeof parsed.speakResponses === 'boolean' ? parsed.speakResponses : true }
    }
  } catch {
    // Use defaults when local preferences cannot be read.
  }
  return { language: 'en-IN', speakResponses: true }
}

function App() {
  const [household, setHousehold] = useHousehold()
  const [activePage, setActivePage] = useState<PageKey>('overview')
  const [preferences, setPreferences] = useState(getPreferences)
  const [plannedAcHours, setPlannedAcHours] = useState(5)
  const [coachQuestionRequest, setCoachQuestionRequest] = useState<{ id: number; question: string } | null>(null)
  const [coachConversation, setCoachConversation] = useState<{ question: string; answer: CoachAnswer } | null>(null)
  const coachQuestionRequestId = useRef(0)
  const commandContext = useRef<CommandContext>({})
  const totalKwh = householdKwh(household.appliances)
  const bill = totalKwh * TARIFF_PER_KWH
  const budgetLeft = household.budget - bill

  useEffect(() => {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(preferences)) } catch { /* Settings stay usable without browser storage. */ }
  }, [preferences])

  function addAppliance(item: Omit<Appliance, 'id' | 'trackedKwh'>) {
    setHousehold((current) => applyCommandAction(current, { type: 'add-appliance', appliance: item }))
  }

  function changeUsage(id: string, hoursPerDay: number) {
    setHousehold((current) => applyCommandAction(current, { type: 'set-appliance-hours', applianceId: id, hoursPerDay }))
  }

  function setBudget(nextBudget: number) {
    setHousehold((current) => applyCommandAction(current, { type: 'set-budget', amount: nextBudget }))
  }

  function handleCommand(command: string): string {
    const result = processCommand(command, household, commandContext.current, preferences.language)
    if (activePage === 'energy-coach' && shouldRouteToEnergyCoach(command, Boolean(result.action))) {
      const answer = ruleBasedEnergyCoach.answer(command, { appliances: household.appliances, monthlyBudget: household.budget, extraAcHoursThisMonth: plannedAcHours }, preferences.language)
      setCoachConversation({ question: command, answer })
      return answer.answer
    }
    if (result.context) commandContext.current = result.context
    switch (result.action?.type) {
      case 'set-budget':
        setHousehold((current) => applyCommandAction(current, result.action))
        break
      case 'add-appliance':
        setHousehold((current) => applyCommandAction(current, result.action))
        break
      case 'log-usage':
        setHousehold((current) => applyCommandAction(current, result.action))
        break
      case 'navigate':
        setActivePage(result.action.page)
        break
    }
    return result.response
  }

  const pageContent = () => {
    if (activePage === 'appliances') return <AppliancesPage appliances={household.appliances} onUsageChange={changeUsage} onAddAppliance={addAppliance} />
    if (activePage === 'usage') return <UsagePage appliances={household.appliances} totalKwh={totalKwh} previousKwh={PREVIOUS_MONTH_KWH} />
    if (activePage === 'budget') return <BudgetPage budget={household.budget} bill={bill} budgetLeft={budgetLeft} onSetBudget={setBudget} />
    if (activePage === 'energy-coach') return <EnergyCoachPage appliances={household.appliances} monthlyBudget={household.budget} extraAcHoursThisMonth={plannedAcHours} conversation={coachConversation} onAskQuestion={(question) => {
      coachQuestionRequestId.current += 1
      setCoachQuestionRequest({ id: coachQuestionRequestId.current, question })
    }} />
    if (activePage === 'settings') return <SettingsPage language={preferences.language} setLanguage={(language) => setPreferences((current) => ({ ...current, language }))} speakResponses={preferences.speakResponses} setSpeakResponses={(speakResponses) => setPreferences((current) => ({ ...current, speakResponses }))} />
    return <OverviewPage appliances={household.appliances} activities={household.activities} totalKwh={totalKwh} bill={bill} budget={household.budget} budgetLeft={budgetLeft} previousKwh={PREVIOUS_MONTH_KWH} onUsageChange={changeUsage} onAddAppliance={addAppliance} onNavigate={setActivePage} />
  }

  return <div className="app-shell min-h-screen text-slate-100 lg:grid lg:grid-cols-[212px_minmax(0,1fr)] xl:grid-cols-[212px_minmax(0,1fr)_350px]">
    <div className="lg:sticky lg:top-0 lg:h-screen"><Sidebar active={activePage} onNavigate={setActivePage} /></div>
    <main className="dashboard-content min-w-0 px-4 pb-8 pt-5 sm:px-6 lg:px-7 lg:py-8 2xl:px-8">{pageContent()}</main>
    <div className="assistant-column px-4 pb-6 sm:px-6 lg:col-span-2 lg:px-7 xl:col-span-1 xl:px-0 xl:py-8 xl:pr-8"><VoiceAssistant onCommand={handleCommand} externalCommand={coachQuestionRequest} language={preferences.language} onLanguageChange={(language) => setPreferences((current) => ({ ...current, language }))} speakResponses={preferences.speakResponses} onToggleSpeak={() => setPreferences((current) => ({ ...current, speakResponses: !current.speakResponses }))} appliances={household.appliances} budget={household.budget} plannedHours={plannedAcHours} onPlannedHoursChange={setPlannedAcHours} onAddAppliance={addAppliance} /></div>
  </div>
}

export default App
