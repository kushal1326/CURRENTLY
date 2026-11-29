import assert from 'node:assert/strict'
import test from 'node:test'
import { applyCommandAction, processCommand } from '../src/features/assistant/commandEngine.ts'
import { householdKwh, INITIAL_HOUSEHOLD } from '../src/features/household/model.ts'
import { deserializeHousehold, serializeHousehold } from '../src/features/household/useHousehold.ts'
import { speechErrorMessage, speechOutputAvailable, speechVoiceUnavailableMessage } from '../src/features/assistant/speechErrors.ts'
import { findSpeechVoice, resolveSpeechLocale } from '../src/features/assistant/speechLanguage.ts'
import { estimateAcPlan } from '../src/features/assistant/acPlanner.ts'
import { detectEnergyCoachTopic, isEnergyCoachQuestion, ruleBasedEnergyCoach, shouldRouteToEnergyCoach } from '../src/features/coach/energyCoach.ts'

const household = structuredClone(INITIAL_HOUSEHOLD)

test('answers the monthly usage question with the current estimate', () => {
  const result = processCommand('How much electricity did I use this month?', household)
  assert.match(result.response, /314\.7 kilowatt-hours/)
  assert.equal(result.action, null)
})

test('answers bill, budget-left, and largest-appliance questions', () => {
  assert.match(processCommand('How much is my bill?', household).response, /₹2,643/)
  assert.match(processCommand('How much budget is left?', household).response, /₹357 left/)
  assert.match(processCommand('Which appliance consumes the most?', household).response, /Living room AC/)
})

test('returns actions for budget, appliance, usage-log, and usage-page commands', () => {
  assert.deepEqual(processCommand('Set my budget to 2000 rupees.', household).action, { type: 'set-budget', amount: 2000 })

  const add = processCommand('Add an AC.', household)
  assert.equal(add.action?.type, 'add-appliance')
  if (add.action?.type === 'add-appliance') {
    assert.equal(add.action.appliance.kind, 'ac')
    assert.equal(add.action.appliance.watts, 1500)
  }

  const log = processCommand('I used my AC for 3 hours.', household)
  assert.equal(log.action?.type, 'log-usage')
  if (log.action?.type === 'log-usage') {
    assert.equal(log.action.applianceId, 'ac-1')
    assert.equal(log.action.addedKwh, 4.5)
  }

  assert.deepEqual(processCommand('Show my usage.', household).action, { type: 'navigate', page: 'usage' })
})

test('command actions update budget, appliance list, usage, and derived estimates', () => {
  const setBudget = processCommand('Set my budget to 2000 rupees.', household).action
  const budgetState = applyCommandAction(household, setBudget)
  assert.equal(budgetState.budget, 2000)
  assert.equal(processCommand('How much budget is left?', budgetState).action, null)
  assert.match(processCommand('How much budget is left?', budgetState).response, /₹2,000 monthly budget/)

  const addAction = processCommand('Add an AC.', household).action
  const addedState = applyCommandAction(household, addAction)
  assert.equal(addedState.appliances.length, household.appliances.length + 1)
  assert.ok(householdKwh(addedState.appliances) > householdKwh(household.appliances))

  const logAction = processCommand('I used my AC for 3 hours.', household).action
  const loggedState = applyCommandAction(household, logAction)
  assert.equal(householdKwh(loggedState.appliances) - householdKwh(household.appliances), 4.5)
  assert.match(processCommand('How much electricity did I use this month?', loggedState).response, /319\.2 kilowatt-hours/)

  const edited = applyCommandAction(household, { type: 'set-appliance-hours', applianceId: 'ac-1', hoursPerDay: 5 })
  assert.equal(edited.appliances.find((item) => item.id === 'ac-1')?.hoursPerDay, 5)
  assert.equal(householdKwh(edited.appliances) - householdKwh(household.appliances), 45)
})

test('complete demonstration flow answers bill, changes budget, logs AC use, and updates estimates', () => {
  const start = structuredClone(INITIAL_HOUSEHOLD)
  assert.match(processCommand('How much is my estimated bill?', start).response, /₹2,643/)

  const budgetAction = processCommand('Set my budget to ₹2,000', start).action
  assert.deepEqual(budgetAction, { type: 'set-budget', amount: 2000 })
  const withBudget = applyCommandAction(start, budgetAction)
  assert.equal(withBudget.budget, 2000)
  assert.match(processCommand('How much budget is remaining?', withBudget).response, /₹643 over the ₹2,000 monthly budget/)

  const usageResult = processCommand('I used my AC for 3 hours.', withBudget)
  assert.equal(usageResult.action?.type, 'log-usage')
  assert.match(usageResult.response, /4\.5 extra kilowatt-hours.*₹38/)
  const afterUsage = applyCommandAction(withBudget, usageResult.action)
  assert.equal(householdKwh(afterUsage.appliances), 319.2)
  assert.equal(afterUsage.appliances.find((item) => item.id === 'ac-1')?.trackedKwh, 4.5)
  assert.match(processCommand('How much is my estimated bill?', afterUsage).response, /₹2,681/)
  assert.match(processCommand('How much budget is remaining?', afterUsage).response, /₹681 over the ₹2,000 monthly budget/)
})

test('household storage round-trips and falls back safely for invalid saved data', () => {
  const serialized = serializeHousehold(household)
  assert.deepEqual(deserializeHousehold(serialized), household)
  const changed = applyCommandAction(household, { type: 'set-appliance-hours', applianceId: 'ac-1', hoursPerDay: 5 })
  assert.deepEqual(deserializeHousehold(serializeHousehold(changed)), changed)
  assert.equal(deserializeHousehold('{"budget":3000,"appliances":[{}],"activities":[]}').budget, INITIAL_HOUSEHOLD.budget)
})

test('microphone errors give actionable, truthful recovery guidance', () => {
  assert.match(speechErrorMessage('not-allowed'), /access was blocked/)
  assert.match(speechErrorMessage('audio-capture'), /No microphone was found/)
  assert.match(speechErrorMessage('network'), /could not connect/)
  assert.match(speechErrorMessage('new-browser-error'), /new-browser-error/)
})

test('spoken replies are only reported as available when both browser APIs exist', () => {
  assert.equal(speechOutputAvailable(undefined, undefined), false)
  assert.equal(speechOutputAvailable({ speak: null }, function Utterance() {}), false)
  assert.equal(speechOutputAvailable({ speak() {} }, function Utterance() {}), true)
})

test('selected speech locales stay in sync and voice matching never falls back to English', () => {
  assert.equal(resolveSpeechLocale('en-IN'), 'en-IN')
  assert.equal(resolveSpeechLocale('hi-IN'), 'hi-IN')
  assert.equal(resolveSpeechLocale('kn-IN'), 'kn-IN')
  assert.equal(resolveSpeechLocale('unsupported'), 'en-IN')

  const voices = [
    { name: 'English', lang: 'en-IN' },
    { name: 'Hindi', lang: 'hi-IN' },
    { name: 'Kannada', lang: 'kn-IN' },
  ]
  assert.equal(findSpeechVoice(voices, 'en-IN')?.name, 'English')
  assert.equal(findSpeechVoice(voices, 'hi-IN')?.name, 'Hindi')
  assert.equal(findSpeechVoice(voices, 'kn-IN')?.name, 'Kannada')
  assert.equal(findSpeechVoice([voices[0]], 'hi-IN'), null)
  assert.equal(findSpeechVoice([voices[0]], 'kn-IN'), null)
  assert.equal(findSpeechVoice([{ name: 'Hindi (generic)', lang: 'hi' }], 'hi-IN')?.name, 'Hindi (generic)')
  assert.match(speechVoiceUnavailableMessage('kn-IN'), /Kannada.*selected language is unchanged.*shown as text/)
})

test('English bill and AC usage commands reply in the selected supported language', () => {
  assert.match(processCommand('How much is my bill?', household, {}, 'en-IN').response, /Your estimated electricity bill/)
  assert.match(processCommand('How much is my bill?', household, {}, 'hi-IN').response, /अनुमानित बिजली बिल/)
  assert.match(processCommand('How much is my bill?', household, {}, 'kn-IN').response, /ಅಂದಾಜು ವಿದ್ಯುತ್ ಬಿಲ್/)
  assert.match(processCommand('I used my AC for 3 hours.', household, {}, 'hi-IN').response, /घंटे दर्ज किए/)
  assert.match(processCommand('I used my AC for 3 hours.', household, {}, 'kn-IN').response, /ಗಂಟೆಗಳ ಬಳಕೆಯನ್ನು ದಾಖಲಿಸಿದೆ/)
})

test('Hindi voice phrases return Hindi replies and the same household actions', () => {
  assert.match(processCommand('इस महीने मैंने कितनी बिजली इस्तेमाल की?', household).response, /अनुमानित खपत/)
  assert.match(processCommand('मेरा बिल कितना है?', household).response, /अनुमानित बिजली बिल/)
  assert.match(processCommand('मेरा कितना बजट बचा है?', household).response, /बजट में/)
  assert.match(processCommand('सबसे ज्यादा बिजली कौन सा उपकरण खाता है?', household).response, /Living room AC/)
  assert.deepEqual(processCommand('मेरा बजट २००० रुपये कर दो', household).action, { type: 'set-budget', amount: 2000 })
  assert.equal(processCommand('एक एसी जोड़ें', household).action?.type, 'add-appliance')
  assert.equal(processCommand('मैंने अपना एसी 3 घंटे चलाया', household).action?.type, 'log-usage')
  assert.deepEqual(processCommand('मेरा उपयोग दिखाओ', household).action, { type: 'navigate', page: 'usage' })
})

test('does not change state for unrecognized or unmatched appliance commands', () => {
  const unknown = processCommand('Turn on the garden sprinkler.', household)
  assert.equal(unknown.action, null)
  assert.match(unknown.response, /haven't changed anything/)

  const untracked = processCommand('I used my dishwasher for 2 hours.', household)
  assert.equal(untracked.action, null)
  assert.match(untracked.response, /couldn't find a tracked dishwasher/)
})

test('understands natural English variants and refuses ambiguous budget changes', () => {
  for (const phrase of ['Tell me my electricity bill.', 'What am I paying this month?', 'How much did electricity cost?']) {
    assert.match(processCommand(phrase, household).response, /₹2,643/)
  }
  assert.match(processCommand('How much money do I have left in my electricity budget?', household).response, /₹357 left/)
  assert.match(processCommand('Which device is consuming the most power?', household).response, /Living room AC/)
  assert.equal(processCommand('Change my budget', household).action, null)
  assert.match(processCommand('Change my budget', household).response, /What amount/)
  assert.equal(processCommand('Maybe change my budget to around 2500', household).action, null)
  assert.match(processCommand('Change my budget from 3000 to 2500', household).response, /more than one amount/)
  assert.equal(processCommand('I ran my AC for about 2 hours', household).action, null)
  assert.deepEqual(processCommand('I want to add a refrigerator', household).action?.type, 'add-appliance')
})

test('supports lightweight follow-ups and budget clarification replies', () => {
  const top = processCommand('Which device consumes the most?', household)
  assert.equal(top.context?.topic, 'appliance')
  assert.match(processCommand('How much does it cost?', household, top.context).response, /Living room AC.*₹1,512/)
  assert.match(processCommand('What if I use it one more hour?', household, top.context).response, /1\.5 kWh.*₹13/)

  const ask = processCommand('Change my budget', household)
  const set = processCommand('2500 rupees', household, ask.context)
  assert.deepEqual(set.action, { type: 'set-budget', amount: 2500 })
  assert.deepEqual(processCommand('Change it to 2500', household, { topic: 'budget' }).action, { type: 'set-budget', amount: 2500 })
  assert.equal(processCommand('Change it to 2500', household, { topic: 'usage' }).action, null)
})

test('recognizes Kannada and mixed Hindi-English electricity requests', () => {
  assert.match(processCommand('ಈ ತಿಂಗಳ ವಿದ್ಯುತ್ ಬಿಲ್ ಎಷ್ಟು?', household).response, /₹2,643/)
  assert.match(processCommand('ನನ್ನ AC ಅನ್ನು 2 ಗಂಟೆ ಬಳಸಿದೆ', household).response, /ಬಳಕೆಯನ್ನು ದಾಖಲಿಸಿದೆ/)
  assert.match(processCommand('मेरा electricity bill कितना है?', household).response, /बिजली बिल/)
  const budget = processCommand('बजट २०००', household)
  assert.deepEqual(budget.action, { type: 'set-budget', amount: 2000 })
})

test('AC planner computes estimates from the tracked rating and budget', () => {
  const plan = estimateAcPlan(household.appliances, 3000, 2)
  assert.ok(plan)
  assert.equal(plan?.extraKwh, 3)
  assert.equal(plan?.extraCost, 25.200000000000003)
  assert.equal(plan?.estimatedBill, householdKwh(household.appliances) * 8.4 + 25.200000000000003)
  assert.equal(estimateAcPlan([], 3000, 2), null)
  assert.equal(estimateAcPlan(household.appliances, 3000, 900)?.extraHours, 300)
})

test('Energy Coach analyses the current appliance, budget, and shared AC-plan data', () => {
  const context = { appliances: structuredClone(INITIAL_HOUSEHOLD.appliances), monthlyBudget: 3000, extraAcHoursThisMonth: 5 }
  const snapshot = ruleBasedEnergyCoach.analyze(context)
  assert.equal(snapshot.estimatedKwh, 314.7)
  assert.equal(snapshot.estimatedBill, 314.7 * 8.4)
  assert.equal(snapshot.rankedAppliances[0]?.appliance.name, 'Living room AC')
  assert.equal(snapshot.acPlan?.extraHours, 5)
  assert.equal(snapshot.acPlan?.extraKwh, 7.5)
  assert.ok(snapshot.insights.length <= 3)
  assert.ok(snapshot.insights.some((insight) => insight.id === 'top-appliance' && /one fewer hour per day/.test(insight.recommendation)))
  assert.ok(snapshot.insights.some((insight) => insight.id === 'ac-plan' && /what-if estimate/.test(insight.reasoning)))

  const budgetSnapshot = ruleBasedEnergyCoach.analyze({ ...context, monthlyBudget: 2000 })
  assert.ok(budgetSnapshot.insights.some((insight) => insight.id === 'budget' && /over the current budget/.test(insight.title)))
})

test('Energy Coach answers supported questions with reasons from live estimates', () => {
  const context = { appliances: structuredClone(INITIAL_HOUSEHOLD.appliances), monthlyBudget: 3000, extraAcHoursThisMonth: 5 }
  const mostUsed = ruleBasedEnergyCoach.answer('Which appliance is consuming the most?', context)
  assert.match(mostUsed.answer, /Living room AC.*180 kWh.*57%/)
  assert.match(mostUsed.reasoning, /1,500 W.*4 hours per day/)

  const budget = ruleBasedEnergyCoach.answer('How can I stay within my budget?', { ...context, monthlyBudget: 2000 })
  assert.match(budget.answer, /₹643 above.*Living room AC/)
  assert.match(budget.reasoning, /₹2,643/)

  const ac = ruleBasedEnergyCoach.answer('What should I change about my AC usage?', context)
  assert.match(ac.answer, /5 extra hours.*7.5 kWh.*₹63/)
  assert.match(ac.reasoning, /what-if scenario/)

  const summary = ruleBasedEnergyCoach.answer('Give me a summary of my electricity usage.', context)
  assert.match(summary.answer, /314\.7 kWh\/month.*₹2,643/)
})

test('Energy Coach clearly reports when tracked appliance data is insufficient', () => {
  const context = { appliances: [], monthlyBudget: 3000, extraAcHoursThisMonth: 5 }
  const overview = ruleBasedEnergyCoach.analyze(context)
  assert.deepEqual(overview.insights.map((insight) => insight.id), ['missing-data'])
  assert.match(ruleBasedEnergyCoach.answer('How can I reduce my electricity bill?', context).answer, /need tracked appliance wattage and runtime/i)
  assert.match(ruleBasedEnergyCoach.answer('What should I change about my AC usage?', context).answer, /no AC is currently tracked/i)
})

test('Energy Coach avoids describing unknown questions as data-backed answers', () => {
  const answer = ruleBasedEnergyCoach.answer('Will my utility bill be exactly this amount?', { appliances: household.appliances, monthlyBudget: 3000, extraAcHoursThisMonth: 5 })
  assert.match(answer.answer, /cannot know the exact provider bill.*₹2,643/)
  assert.match(answer.reasoning, /not connected to your electricity meter or provider/)
})

test('Energy Coach recognizes supported questions in English, Hindi, and Kannada', () => {
  assert.equal(detectEnergyCoachTopic('How can I reduce my electricity bill?'), 'reduce')
  assert.equal(detectEnergyCoachTopic('Which appliance uses the most?'), 'largest')
  assert.equal(detectEnergyCoachTopic('बजट में कैसे रहें?'), 'budget')
  assert.equal(detectEnergyCoachTopic('ನನ್ನ AC ಬಳಕೆಯ ಬಗ್ಗೆ ಏನು ಬದಲಾಯಿಸಲಿ?'), 'ac')
  assert.equal(isEnergyCoachQuestion('मेरा बिजली बिल कितना है?'), true)
  assert.equal(isEnergyCoachQuestion('Show my usage'), false)
  assert.equal(isEnergyCoachQuestion('Set my budget to 2000 rupees'), true)
  assert.equal(shouldRouteToEnergyCoach('How can I reduce my electricity bill?', false), true)
  assert.equal(shouldRouteToEnergyCoach('Show my usage', true), false)
  assert.equal(shouldRouteToEnergyCoach('Set my budget to 2000 rupees', true), false)
})

test('Energy Coach speaks and displays localized Hindi and Kannada answers from live household data', () => {
  const context = { appliances: structuredClone(INITIAL_HOUSEHOLD.appliances), monthlyBudget: 2000, extraAcHoursThisMonth: 5 }
  const hindi = ruleBasedEnergyCoach.answer('बजट में कैसे रहें?', context, 'hi-IN')
  assert.match(hindi.title, /बजट की स्थिति/)
  assert.match(hindi.answer, /₹643.*अधिक/)
  assert.match(hindi.reasoning, /मौजूदा अनुमान/)

  const kannada = ruleBasedEnergyCoach.answer('ನನ್ನ AC ಬಳಕೆಯ ಬಗ್ಗೆ ಏನು ಬದಲಾಯಿಸಲಿ?', context, 'kn-IN')
  assert.match(kannada.title, /AC ಯೋಜನೆ/)
  assert.match(kannada.answer, /5 ಹೆಚ್ಚುವರಿ ಗಂಟೆಗಳಿವೆ.*7\.5 kWh.*₹63/)
  assert.match(kannada.reasoning, /what-if ಅಂದಾಜು/)
})
