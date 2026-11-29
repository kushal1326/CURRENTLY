import { APPLIANCE_PRESETS, applianceKwh, formatNumber, formatRupees, householdKwh, makeActivity, TARIFF_PER_KWH, type Appliance, type ApplianceKind, type HouseholdState } from '../household/model.ts'
import { resolveSpeechLocale } from './speechLanguage.ts'

export type CommandAction =
  | { type: 'set-budget'; amount: number }
  | { type: 'add-appliance'; appliance: Omit<Appliance, 'id' | 'trackedKwh'> }
  | { type: 'set-appliance-hours'; applianceId: string; hoursPerDay: number }
  | { type: 'log-usage'; applianceId: string; applianceName: string; hours: number; addedKwh: number }
  | { type: 'navigate'; page: 'usage' }
  | null

export interface CommandResult {
  response: string
  action: CommandAction
  context?: CommandContext
}

export interface CommandContext {
  topic?: 'usage' | 'bill' | 'budget' | 'appliance'
  applianceId?: string
  awaiting?: 'budget-amount'
}

export function applyCommandAction(household: HouseholdState, action: CommandAction): HouseholdState {
  if (!action || action.type === 'navigate') return household
  if (action.type === 'set-budget') {
    return {
      ...household,
      budget: action.amount,
      activities: [makeActivity('Monthly budget updated', `New limit: ${formatRupees(action.amount)}`), ...household.activities].slice(0, 12),
    }
  }
  if (action.type === 'add-appliance') {
    const appliance: Appliance = {
      ...action.appliance,
      id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
      trackedKwh: 0,
    }
    return {
      ...household,
      appliances: [...household.appliances, appliance],
      activities: [makeActivity(`${appliance.name} added`, `${formatNumber(applianceKwh(appliance))} kWh monthly estimate`), ...household.activities].slice(0, 12),
    }
  }

  if (action.type === 'set-appliance-hours') {
    if (!household.appliances.some((item) => item.id === action.applianceId)) return household
    return {
      ...household,
      appliances: household.appliances.map((item) => item.id === action.applianceId ? { ...item, hoursPerDay: Math.min(24, Math.max(0, action.hoursPerDay)) } : item),
    }
  }

  const appliance = household.appliances.find((item) => item.id === action.applianceId)
  if (!appliance) return household
  return {
    ...household,
    appliances: household.appliances.map((item) => item.id === action.applianceId ? { ...item, trackedKwh: item.trackedKwh + action.addedKwh } : item),
    activities: [makeActivity(`${action.applianceName} usage logged`, `${formatNumber(action.hours)} hours · +${formatNumber(action.addedKwh)} kWh`), ...household.activities].slice(0, 12),
  }
}

function applianceKindFromPhrase(phrase: string): ApplianceKind | null {
  const value = phrase.toLowerCase()
  const hasWord = (word: string) => new RegExp(`\\b${word}\\b`).test(value)
  if (hasWord('ac') || value.includes('air conditioner') || value.includes('a/c')) return 'ac'
  if (hasWord('refrigerator') || hasWord('fridge')) return 'fridge'
  if (hasWord('fan')) return 'fan'
  if (hasWord('television') || hasWord('tv')) return 'tv'
  if (value.includes('washing machine') || hasWord('washer')) return 'washer'
  if (hasWord('light') || hasWord('lights')) return 'lights'
  return null
}

export function processCommand(command: string, household: HouseholdState, context: CommandContext = {}, responseLocale = 'en-IN'): CommandResult {
  const normalized = command.toLowerCase()
    .replace(/[०-९]/g, (digit) => String('०१२३४५६७८९'.indexOf(digit)))
    .replace(/[೦-೯]/g, (digit) => String('೦೧೨೩೪೫೬೭೮೯'.indexOf(digit)))
    .replace(/(?<=\d),(?=\d)/g, '')
    .replace(/[?!.,]/g, ' ').replace(/\s+/g, ' ').trim()
  const locale = resolveSpeechLocale(responseLocale)
  const hindi = locale === 'hi-IN' || /[\u0900-\u097f]/.test(command)
  const kannada = locale === 'kn-IN' || /[\u0c80-\u0cff]/.test(command)
  const totalKwh = householdKwh(household.appliances)
  const bill = totalKwh * TARIFF_PER_KWH
  const budgetLeft = household.budget - bill

  const budgetChangePhrase = /(\bbudget\b.*\b(set|change|make|update|to)\b|\b(set|change|update)\b.*\bbudget\b|बजट.*(कर|बदल|रख)|ಬಜೆಟ್.*(ಬದಲ|ಇಡು))/.test(normalized)
  const numericMentions = normalized.match(/\d+(?:\.\d+)?/g) ?? []
  if (budgetChangePhrase && numericMentions.length > 1) return { action: null, response: hindi ? 'आपने एक से अधिक रकम बताई है। कृपया एक बजट राशि चुनें।' : kannada ? 'ಒಂದಕ್ಕಿಂತ ಹೆಚ್ಚು ಮೊತ್ತಗಳಿವೆ. ದಯವಿಟ್ಟು ಒಂದು ಬಜೆಟ್ ಮೊತ್ತವನ್ನು ಹೇಳಿ.' : 'I heard more than one amount. Which single budget amount should I use?', context: { topic: 'budget', awaiting: 'budget-amount' } }
  if (/\b(about|around|roughly|approximately|maybe|perhaps)\b/i.test(command) && (budgetChangePhrase || /\b(run|ran|used|operate|operated)\b.*\bhours?\b/i.test(normalized))) {
    return { action: null, response: 'I heard an approximate amount or duration. Please confirm the exact value before I change anything.' }
  }

  if (context.awaiting === 'budget-amount') {
    const amountMatch = normalized.match(/^\s*(?:₹|rs\.?\s*)?([\d,]+(?:\.\d+)?)\s*(?:rupees?|rs\.?|रुपये|ರೂಪಾಯಿ)?\s*$/)
    const amount = amountMatch ? Number(amountMatch[1].replace(/,/g, '')) : 0
    if (amount > 0) return { action: { type: 'set-budget', amount }, response: `Done. Your monthly budget is now ${formatRupees(amount)}.`, context: { topic: 'budget' } }
  }

  // Short, deterministic follow-ups use only the last topic and appliance explicitly discussed.
  const referential = /\b(it|that|this|one more hour|one more|costs?|price)\b/.test(normalized)
  if (context.topic === 'appliance' && context.applianceId && referential) {
    const appliance = household.appliances.find((item) => item.id === context.applianceId)
    if (appliance && /(cost|price|how much)/.test(normalized)) return {
      action: null,
      response: `${appliance.name} is estimated at ${formatNumber(applianceKwh(appliance))} kWh a month, about ${formatRupees(applianceKwh(appliance) * TARIFF_PER_KWH)} using the sample tariff.`,
      context,
    }
    if (appliance && /(one more hour|one hour more|one more|another hour)/.test(normalized)) {
      const extraKwh = appliance.watts / 1000
      return { action: null, response: `One additional hour of ${appliance.name} is estimated at ${formatNumber(extraKwh)} kWh and ${formatRupees(extraKwh * TARIFF_PER_KWH)} extra. This is a what-if estimate; your usage was not changed.`, context }
    }
  }
  if (context.topic === 'budget' && /\b(change|set|make|update|it)\b/.test(normalized)) {
    const amount = normalized.match(/(?:to|at|is|it to)\s*(?:₹|rs\.?\s*)?([\d,]+(?:\.\d+)?)/)?.[1]
    if (amount) {
      const value = Number(amount.replace(/,/g, ''))
      if (value > 0) return { action: { type: 'set-budget', amount: value }, response: `Done. Your monthly budget is now ${formatRupees(value)}. Based on your current estimate, ${formatRupees(value - bill)} is left.`, context: { topic: 'budget' } }
    }
  }

  // A change-shaped request without its essential value gets clarification, never a guessed mutation.
  if (budgetChangePhrase && !/[\d]/.test(normalized)) {
    return { action: null, response: hindi ? 'कितने रुपये का मासिक बजट रखना है?' : kannada ? 'ತಿಂಗಳ ಬಜೆಟ್ ಎಷ್ಟು ರೂಪಾಯಿ ಇರಲಿ?' : 'What amount in rupees should I set as your monthly budget?', context: { topic: 'budget', awaiting: 'budget-amount' } }
  }

  // Common English, Hindi, Kannada, and mixed Hindi-English phrasings.
  if (/(bill|paying|electricity cost|cost of electricity|pay this month|बिल|बिजली.*(कीमत|खर्च|बिल)|ಕರಂಟ್.*(ಬಿಲ್|ಖರ್ಚು)|ವಿದ್ಯುತ್.*(ಬಿಲ್|ಖರ್ಚು))/.test(normalized)) return {
    action: null,
    response: hindi ? `इस महीने अनुमानित बिजली बिल ${formatRupees(bill)} है।` : kannada ? `ಈ ತಿಂಗಳ ಅಂದಾಜು ವಿದ್ಯುತ್ ಬಿಲ್ ${formatRupees(bill)}.` : `Your estimated electricity bill is ${formatRupees(bill)} for ${formatNumber(totalKwh)} kWh, using the sample tariff.`,
    context: { topic: 'bill' },
  }
  if (/(budget.*(left|remaining|money)|money.*left.*budget|बजट.*(बचा|बाकी|शेष)|ಬಜೆಟ್.*(ಉಳಿದ|ಬಾಕಿ))/.test(normalized)) return {
    action: null,
    response: hindi ? (budgetLeft >= 0 ? `आपके ${formatRupees(household.budget)} बजट में ${formatRupees(budgetLeft)} बाकी हैं।` : `आपका अनुमान ${formatRupees(Math.abs(budgetLeft))} के बजट से अधिक है।`) : kannada ? (budgetLeft >= 0 ? `ನಿಮ್ಮ ${formatRupees(household.budget)} ಬಜೆಟ್‌ನಲ್ಲಿ ${formatRupees(budgetLeft)} ಉಳಿದಿದೆ.` : `ನಿಮ್ಮ ಅಂದಾಜು ಬಜೆಟ್‌ಗಿಂತ ${formatRupees(Math.abs(budgetLeft))} ಹೆಚ್ಚಾಗಿದೆ.`) : budgetLeft >= 0 ? `You have ${formatRupees(budgetLeft)} left in your ${formatRupees(household.budget)} monthly budget.` : `Your estimate is ${formatRupees(Math.abs(budgetLeft))} over the ${formatRupees(household.budget)} monthly budget.`,
    context: { topic: 'budget' },
  }
  if (/(which|what).*(appliance|device).*(most|highest)|consum(ing|es).*(most|highest)|uses the most|ಯಾವ.*(ಹೆಚ್ಚು|ಅತಿ ಹೆಚ್ಚು)|सबसे.*(ज्यादा|ज़्यादा).*(उपकरण|बिजली)|कौन.*(ज्यादा|ज़्यादा)/.test(normalized)) {
    const largest = [...household.appliances].sort((a, b) => applianceKwh(b) - applianceKwh(a))[0]
    return largest
      ? { action: null, response: hindi ? `${largest.name} सबसे अधिक बिजली इस्तेमाल करता है। इसका अनुमान ${formatNumber(applianceKwh(largest))} kWh प्रति माह है।` : kannada ? `${largest.name} ಅತಿ ಹೆಚ್ಚು ವಿದ್ಯುತ್ ಬಳಸುತ್ತದೆ. ತಿಂಗಳ ಅಂದಾಜು ${formatNumber(applianceKwh(largest))} kWh.` : `${largest.name} is currently the highest estimated load at ${formatNumber(applianceKwh(largest))} kWh a month.`, context: { topic: 'appliance', applianceId: largest.id } }
      : { action: null, response: 'There are no appliances tracked yet, so I cannot compare them.', context: { topic: 'appliance' } }
  }
  if (/\b(show|open|view)\b.*\b(usage|consumption)\b|\busage\s+(dikhao|dikhaiye)\b|उपयोग.*दिखा|ಬಳಕೆ.*ತೋರಿಸಿ/.test(normalized)) {
    return { action: { type: 'navigate', page: 'usage' }, response: hindi ? `यह रहा उपयोग विवरण। इस महीने अनुमान ${formatNumber(totalKwh)} kWh है।` : kannada ? `ಇದು ನಿಮ್ಮ ಬಳಕೆ ವಿವರ. ಈ ತಿಂಗಳ ಅಂದಾಜು ${formatNumber(totalKwh)} kWh.` : `Here is your usage breakdown. You're at an estimated ${formatNumber(totalKwh)} kilowatt-hours this month.`, context: { topic: 'usage' } }
  }

  const hindiBudgetMatch = normalized.match(/बजट[^\d]{0,20}([\d,]+)\s*(?:रुपये|रुपए|रु)?/)
  if (hindiBudgetMatch) {
    const amount = Number(hindiBudgetMatch[1].replace(/,/g, ''))
    if (amount > 0) return {
      action: { type: 'set-budget', amount },
      response: `ठीक है। आपका मासिक बजट अब ${formatRupees(amount)} है। मौजूदा अनुमान के अनुसार ${formatRupees(amount - bill)} बाकी हैं।`,
      context: { topic: 'budget' },
    }
  }

  if (hindi && normalized.includes('बिल')) {
    return { action: null, response: `इस महीने आपका अनुमानित बिजली बिल ${formatRupees(bill)} है, ${formatNumber(totalKwh)} किलोवॉट-घंटे के लिए। इसमें ₹${formatNumber(TARIFF_PER_KWH, 2)} प्रति यूनिट का नमूना टैरिफ माना गया है।` }
  }

  if (hindi && normalized.includes('बजट') && /(बचा|बाकी|शेष|रह)/.test(normalized)) {
    return { action: null, response: budgetLeft >= 0 ? `आपके ${formatRupees(household.budget)} मासिक बजट में ${formatRupees(budgetLeft)} बाकी हैं।` : `आपका अनुमान ${formatRupees(Math.abs(budgetLeft))} के बजट से अधिक है।` }
  }

  if (hindi && /(उपयोग|खपत).*(दिखाओ|दिखाएं|दिखाइए)/.test(normalized)) {
    return { action: { type: 'navigate', page: 'usage' }, response: `यह रहा आपका उपयोग। इस महीने का अनुमान ${formatNumber(totalKwh)} किलोवॉट-घंटे है।` }
  }

  if (hindi && /(बिजली|खपत|उपयोग)/.test(normalized) && /(कितनी|कितना|इस महीने|मेरी|मेरा)/.test(normalized)) {
    return { action: null, response: `इस महीने आपकी अनुमानित खपत ${formatNumber(totalKwh)} किलोवॉट-घंटे है, ${household.appliances.length} उपकरणों के लिए।`, context: { topic: 'usage' } }
  }

  if (hindi && /(सबसे\s+ज्यादा|सबसे\s+ज़्यादा)/.test(normalized) && /(उपकरण|बिजली|कौन)/.test(normalized)) {
    const largest = [...household.appliances].sort((a, b) => applianceKwh(b) - applianceKwh(a))[0]
    return { action: null, response: largest ? `${largest.name} सबसे अधिक बिजली इस्तेमाल करता है। इसका मासिक अनुमान ${formatNumber(applianceKwh(largest))} किलोवॉट-घंटे है।` : 'अभी कोई उपकरण जोड़ा नहीं गया है। पहले उपकरण जोड़ें।' }
  }

  if (hindi && /(एसी|एयर कंडीशनर)/.test(normalized) && /(जोड़|जोड|जोड़)/.test(normalized)) {
    const preset = APPLIANCE_PRESETS.ac
    const existing = household.appliances.filter((item) => item.kind === 'ac').length
    const name = existing === 0 ? preset.label : `${preset.label} ${existing + 1}`
    const monthlyKwh = preset.watts * preset.hoursPerDay * 30 / 1000
    return {
      action: { type: 'add-appliance', appliance: { name, kind: 'ac', watts: preset.watts, hoursPerDay: preset.hoursPerDay } },
      response: `${name} जोड़ दिया। ${preset.watts} वॉट और दिन में ${preset.hoursPerDay} घंटे के नमूना उपयोग से लगभग ${formatNumber(monthlyKwh)} किलोवॉट-घंटे मासिक अनुमान में जुड़ेंगे।`,
    }
  }

  const hindiUsageMatch = normalized.match(/(?:मैंने\s+)?(?:मेरा\s+|अपना\s+)?(?:एसी|ac)\s*(?:को\s*)?([\d.]+)\s*(?:घंटे?|घंटों?)\s*(?:तक\s*)?(?:चलाया|चलाई|चलाये|इस्तेमाल)/)
  if (hindiUsageMatch) {
    const appliance = household.appliances.find((item) => item.kind === 'ac')
    if (!appliance) return { action: null, response: 'आपके घर में कोई एसी दर्ज नहीं है, इसलिए अनुमान नहीं बदला। पहले Appliances में एसी जोड़ें।' }
    const hours = Number(hindiUsageMatch[1])
    const addedKwh = appliance.watts * hours / 1000
    return {
      action: { type: 'log-usage', applianceId: appliance.id, applianceName: appliance.name, hours, addedKwh },
      response: `${appliance.name} के ${formatNumber(hours)} घंटे दर्ज किए। इससे ${formatNumber(addedKwh)} किलोवॉट-घंटे और लगभग ${formatRupees(addedKwh * TARIFF_PER_KWH)} जुड़ेंगे। अनुमान अपडेट हो गया है।`,
      context: { topic: 'appliance', applianceId: appliance.id },
    }
  }

  const kannadaUsageMatch = normalized.match(/(?:ನಾನು\s+)?(?:ನನ್ನ\s+)?(?:ಏಸಿ|ಎಸಿ|ac)\s*(?:ಅನ್ನು\s*)?([\d.]+)\s*ಗಂಟೆ(?:ಗಳ)?\s*(?:ಚಲಾಯಿಸಿದೆ|ಬಳಸಿದೆ|ಓಡಿಸಿದೆ)/)
  if (kannadaUsageMatch) {
    const appliance = household.appliances.find((item) => item.kind === 'ac')
    if (!appliance) return { action: null, response: 'ನಿಮ್ಮ ಮನೆಯಲ್ಲಿ AC ದಾಖಲಾಗಿಲ್ಲ; ಅಂದಾಜನ್ನು ಬದಲಾಯಿಸಿಲ್ಲ. ಮೊದಲು AC ಸೇರಿಸಿ.' }
    const hours = Number(kannadaUsageMatch[1])
    const addedKwh = appliance.watts * hours / 1000
    return { action: { type: 'log-usage', applianceId: appliance.id, applianceName: appliance.name, hours, addedKwh }, response: `${appliance.name} ${hours} ಗಂಟೆಗಳ ಬಳಕೆಯನ್ನು ದಾಖಲಿಸಿದೆ. ಅಂದಾಜು ${formatNumber(addedKwh)} kWh ಮತ್ತು ${formatRupees(addedKwh * TARIFF_PER_KWH)} ಹೆಚ್ಚಾಗಿದೆ.`, context: { topic: 'appliance', applianceId: appliance.id } }
  }


  const budgetMatch = normalized.match(/\b(?:set|change|update)\s+(?:my\s+)?budget\s+(?:to\s+)?(?:₹|rs\.?\s*)?([\d,]+(?:\.\d+)?)\s*(?:rupees?|rs\.?)?\b/)
  if (budgetMatch) {
    const amount = Number(budgetMatch[1].replace(/,/g, ''))
    if (amount > 0) return {
      action: { type: 'set-budget', amount },
      response: hindi ? `ठीक है। मासिक बजट ${formatRupees(amount)} कर दिया। मौजूदा अनुमान के बाद ${formatRupees(amount - bill)} बाकी हैं।` : kannada ? `ಸರಿ. ತಿಂಗಳ ಬಜೆಟ್ ${formatRupees(amount)} ಆಗಿದೆ. ಅಂದಾಜಿನ ನಂತರ ${formatRupees(amount - bill)} ಉಳಿದಿದೆ.` : `Done. Your monthly budget is now ${formatRupees(amount)}. Based on your current estimate, ${formatRupees(amount - bill)} is left.`,
      context: { topic: 'budget' },
    }
  }

  if (normalized.includes('bill') || normalized.includes('electricity cost') || normalized.includes('how much will i pay')) {
    return { action: null, response: `Your estimated electricity bill is ${formatRupees(bill)} for ${formatNumber(totalKwh)} kilowatt-hours. This uses a sample tariff of ₹${formatNumber(TARIFF_PER_KWH, 2)} per unit.` }
  }

  if (normalized.includes('budget') && (normalized.includes('left') || normalized.includes('remaining') || normalized.includes('how much'))) {
    return { action: null, response: budgetLeft >= 0 ? `You have ${formatRupees(budgetLeft)} left in your ${formatRupees(household.budget)} monthly budget.` : `Your estimate is ${formatRupees(Math.abs(budgetLeft))} over the ${formatRupees(household.budget)} monthly budget.` }
  }

  if ((normalized.includes('electricity') || normalized.includes('energy') || normalized.includes('usage')) && (normalized.includes('how much') || normalized.includes('use') || normalized.includes('consum') || normalized.includes('what is') || normalized.includes("what's") || normalized.includes('my'))) {
    return { action: null, response: `Your estimated usage this month is ${formatNumber(totalKwh)} kilowatt-hours across ${household.appliances.length} tracked appliances.` }
  }

  if (normalized.includes('which appliance') || normalized.includes('consumes the most') || normalized.includes('uses the most')) {
    const largest = [...household.appliances].sort((a, b) => applianceKwh(b) - applianceKwh(a))[0]
    return { action: null, response: largest ? `${largest.name} is currently your largest estimated load at ${formatNumber(applianceKwh(largest))} kilowatt-hours this month.` : 'There are no appliances tracked yet. Add one first and I can compare them.' }
  }

  const addMatch = normalized.match(/\b(?:add|want to add|please add|include)\s+(?:me\s+)?(?:an?\s+)?(?:new\s+)?(air conditioner|ac|refrigerator|fridge|fan|television|tv|washing machine|washer|lights?)\b/)
  if (addMatch) {
    const kind = applianceKindFromPhrase(addMatch[1])
    if (kind) {
      const preset = APPLIANCE_PRESETS[kind]
      const existing = household.appliances.filter((item) => item.kind === kind).length
      const name = existing === 0 ? preset.label : `${preset.label} ${existing + 1}`
      const monthlyKwh = preset.watts * preset.hoursPerDay * 30 / 1000
      return {
        action: { type: 'add-appliance', appliance: { name, kind, watts: preset.watts, hoursPerDay: preset.hoursPerDay } },
        response: `Added ${name} using a ${preset.watts} watt sample rating and ${preset.hoursPerDay} hours a day. That adds about ${formatNumber(monthlyKwh)} kilowatt-hours to the monthly estimate. You can adjust its runtime in Appliances.`,
      }
    }
  }

  const usageMatch = normalized.match(/\b(?:i\s+)?(?:used|ran|run|operated)\s+(?:my\s+)?(.+?)\s+for\s+(\d+(?:\.\d+)?)\s+hours?\b/)
  if (usageMatch) {
    const kind = applianceKindFromPhrase(usageMatch[1])
    const appliance = household.appliances.find((item) => kind ? item.kind === kind : item.name.toLowerCase().includes(usageMatch[1]))
    if (!appliance) return { action: null, response: `I couldn't find a tracked ${usageMatch[1]} in your appliances, so I haven't changed the estimate. Add it from Appliances first.` }
    const hours = Number(usageMatch[2])
    const addedKwh = appliance.watts * hours / 1000
    return {
      action: { type: 'log-usage', applianceId: appliance.id, applianceName: appliance.name, hours, addedKwh },
      response: hindi ? `${appliance.name} के ${formatNumber(hours)} घंटे दर्ज किए। इससे ${formatNumber(addedKwh)} kWh और लगभग ${formatRupees(addedKwh * TARIFF_PER_KWH)} जुड़ेंगे। अनुमान अपडेट हो गया है।` : kannada ? `${appliance.name} ${formatNumber(hours)} ಗಂಟೆಗಳ ಬಳಕೆಯನ್ನು ದಾಖಲಿಸಿದೆ. ಅಂದಾಜು ${formatNumber(addedKwh)} kWh ಮತ್ತು ${formatRupees(addedKwh * TARIFF_PER_KWH)} ಹೆಚ್ಚಾಗಿದೆ.` : `Logged ${formatNumber(hours)} hours on ${appliance.name}. That's ${formatNumber(addedKwh)} extra kilowatt-hours, about ${formatRupees(addedKwh * TARIFF_PER_KWH)} at the sample tariff. Your estimate is updated.`,
      context: { topic: 'appliance', applianceId: appliance.id },
    }
  }

  if (normalized.includes('show my usage') || normalized === 'show usage' || normalized.includes('open usage') || normalized.includes('usage dikhao') || normalized.includes('bijli ka use')) {
    return { action: { type: 'navigate', page: 'usage' }, response: hindi ? `यह रहा उपयोग विवरण। इस महीने अनुमान ${formatNumber(totalKwh)} kWh है।` : `Here is your usage breakdown. You're at an estimated ${formatNumber(totalKwh)} kilowatt-hours this month.`, context: { topic: 'usage' } }
  }

  if (/(electricity|energy|usage|units|बिजली|खपत|उपयोग|ವಿದ್ಯುತ್|ಬಳಕೆ|ಯೂನಿಟ್)/.test(normalized) && /(how much|use|used|consum|ಈ ತಿಂಗಳು|ಎಷ್ಟು|कितनी|कितना|इस महीने)/.test(normalized)) {
    return { action: null, response: hindi ? `इस महीने आपकी अनुमानित खपत ${formatNumber(totalKwh)} kWh है।` : kannada ? `ಈ ತಿಂಗಳ ನಿಮ್ಮ ಅಂದಾಜು ಬಳಕೆ ${formatNumber(totalKwh)} kWh.` : `Your estimated usage this month is ${formatNumber(totalKwh)} kilowatt-hours across ${household.appliances.length} tracked appliances.`, context: { topic: 'usage' } }
  }

  return { action: null, response: `I didn't recognize a supported request, so I haven't changed anything. Try asking about this month's usage, your bill, budget left, the top appliance, or say “set my budget to 2000 rupees”.` }
}
