import { estimateAcPlan } from '../assistant/acPlanner.ts'
import { applianceKwh, formatNumber, formatRupees, householdKwh, TARIFF_PER_KWH, type Appliance } from '../household/model.ts'

export interface EnergyCoachContext {
  appliances: readonly Appliance[]
  monthlyBudget: number
  extraAcHoursThisMonth: number
  tariffPerKwh?: number
}

export interface CoachInsight {
  id: 'budget' | 'top-appliance' | 'ac-plan' | 'missing-data'
  title: string
  recommendation: string
  reasoning: string
  tone: 'attention' | 'suggestion' | 'steady' | 'information'
}

export interface CoachAnswer {
  title: string
  answer: string
  reasoning: string
}

export interface EnergyCoachSnapshot {
  estimatedKwh: number
  estimatedBill: number
  budgetRemaining: number
  budgetUsedPercent: number
  rankedAppliances: Array<{ appliance: Appliance; estimatedKwh: number; sharePercent: number }>
  acPlan: ReturnType<typeof estimateAcPlan>
  insights: CoachInsight[]
}

export interface EnergyCoachEngine {
  analyze(context: EnergyCoachContext): EnergyCoachSnapshot
  answer(question: string, context: EnergyCoachContext, responseLocale?: string): CoachAnswer
}

export type EnergyCoachTopic = 'bill' | 'ac' | 'budget' | 'largest' | 'summary' | 'reduce' | 'unknown'

export function detectEnergyCoachTopic(question: string): EnergyCoachTopic {
  const normalized = question.toLowerCase().replace(/[?!.,]/g, ' ').replace(/\s+/g, ' ').trim()
  if (/\b(ac|air conditioner|cooling)\b|एसी|ಏಸಿ|ಎಸಿ/.test(normalized)) return 'ac'
  if (/\b(which|what|largest|highest|most)\b|कौन|सबसे|अधिक|ಯಾವ|ಹೆಚ್ಚು|ಅತಿ/.test(normalized) && /\b(appliance|device|consum|use|load)\b|उपकरण|बिजली|ಸಾಧನ|ವಿದ್ಯುತ್|ಬಳಕೆ/.test(normalized)) return 'largest'
  if (/\b(budget|stay within|within my limit|remaining budget)\b|बजट|ಬಜೆಟ್/.test(normalized)) return 'budget'
  if (/\b(reduce|lower|cut|save|less|saving)\b|कम|घटा|बचत|कमी|ಕಡಿಮೆ|ಉಳಿತಾಯ/.test(normalized)) return 'reduce'
  if (/\b(bill|electricity cost|how much.*pay)\b|बिल|ಖರ್ಚು|ಬಿಲ್/.test(normalized)) return 'bill'
  if (/\b(summary|summarize|overview|usage summary|electricity usage)\b|सारांश|खपत|उपयोग|ಬಳಕೆ|ಸಾರಾಂಶ/.test(normalized)) return 'summary'
  return 'unknown'
}

export function isEnergyCoachQuestion(question: string) {
  return detectEnergyCoachTopic(question) !== 'unknown'
}

export function shouldRouteToEnergyCoach(question: string, hasExistingAppAction: boolean) {
  return !hasExistingAppAction && isEnergyCoachQuestion(question)
}

function localizedAnswer(topic: EnergyCoachTopic, context: EnergyCoachContext, snapshot: EnergyCoachSnapshot, locale: string): CoachAnswer | null {
  const highest = snapshot.rankedAppliances[0]
  const hindi = locale === 'hi-IN'
  const kannada = locale === 'kn-IN'
  if (!hindi && !kannada) return null

  if (topic === 'bill') return {
    title: hindi ? 'आपका अनुमानित बिजली बिल' : 'ನಿಮ್ಮ ಅಂದಾಜು ವಿದ್ಯುತ್ ಬಿಲ್',
    answer: hindi
      ? `मौजूदा घरेलू डेटा के अनुसार अनुमानित मासिक बिल ${formatRupees(snapshot.estimatedBill)} है (${formatNumber(snapshot.estimatedKwh)} kWh, नमूना दर ₹${formatNumber(TARIFF_PER_KWH, 2)}/kWh)।`
      : `ಈಗಿನ ಮನೆಯ ಮಾಹಿತಿಯಂತೆ ಅಂದಾಜು ಮಾಸಿಕ ಬಿಲ್ ${formatRupees(snapshot.estimatedBill)} (${formatNumber(snapshot.estimatedKwh)} kWh, ಮಾದರಿ ದರ ₹${formatNumber(TARIFF_PER_KWH, 2)}/kWh).`,
    reasoning: hindi ? 'यह दर्ज किए गए उपकरणों और नमूना दर पर आधारित अनुमान है, प्रदाता का वास्तविक बिल नहीं।' : 'ಇದು ನಮೂದಿಸಿದ ಉಪಕರಣಗಳು ಮತ್ತು ಮಾದರಿ ದರದ ಅಂದಾಜು; ವಿದ್ಯುತ್ ಪೂರೈಕೆದಾರರ ನಿಜವಾದ ಬಿಲ್ ಅಲ್ಲ.',
  }
  if (topic === 'ac') {
    if (!snapshot.acPlan) return { title: hindi ? 'AC योजना के लिए डेटा चाहिए' : 'AC ಯೋಜನೆಗೆ ಮಾಹಿತಿ ಬೇಕು', answer: hindi ? 'कोई AC दर्ज नहीं है। AC की क्षमता Appliances में जोड़ें, फिर योजना का अनुमान देखें।' : 'ಯಾವುದೇ AC ದಾಖಲಾಗಿಲ್ಲ. Appliances ನಲ್ಲಿ AC ಸಾಮರ್ಥ್ಯವನ್ನು ಸೇರಿಸಿ, ನಂತರ ಯೋಜನೆಯ ಅಂದಾಜು ನೋಡಿ.', reasoning: hindi ? 'कोच मौजूदा AC planner और दर्ज किए गए उपकरण डेटा का उपयोग करता है।' : 'ಕೋಚ್ ಈಗಿರುವ AC ಪ್ಲಾನರ್ ಮತ್ತು ದಾಖಲಾಗಿರುವ ಉಪಕರಣದ ಮಾಹಿತಿಯನ್ನು ಬಳಸುತ್ತದೆ.' }
    const plan = snapshot.acPlan
    return { title: hindi ? 'आपकी AC योजना' : 'ನಿಮ್ಮ AC ಯೋಜನೆ', answer: hindi ? `प्लानर में ${formatNumber(plan.extraHours)} अतिरिक्त घंटे हैं। इससे अनुमान में ${formatNumber(plan.extraKwh)} kWh और ${formatRupees(plan.extraCost)} जुड़ते हैं। अनुमानित बिल ${formatRupees(plan.estimatedBill)} है।` : `ಪ್ಲಾನರ್‌ನಲ್ಲಿ ${formatNumber(plan.extraHours)} ಹೆಚ್ಚುವರಿ ಗಂಟೆಗಳಿವೆ. ಇದರಿಂದ ಅಂದಾಜಿಗೆ ${formatNumber(plan.extraKwh)} kWh ಮತ್ತು ${formatRupees(plan.extraCost)} ಸೇರುತ್ತವೆ. ಅಂದಾಜು ಬಿಲ್ ${formatRupees(plan.estimatedBill)}.`, reasoning: hindi ? `यह ${plan.watts} W की दर्ज AC क्षमता और मौजूदा planner घंटे पर आधारित what-if अनुमान है, वास्तविक खपत या निश्चित बचत नहीं।` : `ಇದು ದಾಖಲಾಗಿರುವ ${plan.watts} W AC ಸಾಮರ್ಥ್ಯ ಮತ್ತು ಪ್ಲಾನರ್ ಗಂಟೆಗಳ what-if ಅಂದಾಜು; ನಿಜವಾದ ಬಳಕೆ ಅಥವಾ ಖಚಿತ ಉಳಿತಾಯವಲ್ಲ.` }
  }
  if (topic === 'largest') {
    if (!highest || highest.estimatedKwh <= 0) return { title: hindi ? 'उपकरण डेटा उपलब्ध नहीं' : 'ಉಪಕರಣದ ಮಾಹಿತಿ ಲಭ್ಯವಿಲ್ಲ', answer: hindi ? 'किसी उपकरण की अनुमानित खपत की तुलना करने के लिए पर्याप्त डेटा नहीं है। Appliances में wattage और रोज़ाना उपयोग जोड़ें।' : 'ಯಾವುದೇ ಉಪಕರಣದ ಅಂದಾಜು ಬಳಕೆಯನ್ನು ಹೋಲಿಸಲು ಸಾಕಷ್ಟು ಮಾಹಿತಿ ಇಲ್ಲ. Appliances ನಲ್ಲಿ wattage ಮತ್ತು ದೈನಂದಿನ ಬಳಕೆಯನ್ನು ಸೇರಿಸಿ.', reasoning: hindi ? 'तुलना मौजूदा दर्ज wattage और runtime पर आधारित होती है।' : 'ಹೋಲಿಕೆ ಈಗಿರುವ wattage ಮತ್ತು ಬಳಕೆಯ ಸಮಯದ ಆಧಾರದಲ್ಲಿದೆ.' }
    return { title: hindi ? 'सबसे अधिक अनुमानित खपत वाला उपकरण' : 'ಹೆಚ್ಚಿನ ಅಂದಾಜು ಬಳಕೆಯ ಉಪಕರಣ', answer: hindi ? `${highest.appliance.name} सबसे बड़ा अनुमानित load है: ${formatNumber(highest.estimatedKwh)} kWh प्रति माह (${formatNumber(highest.sharePercent, 0)}%)।` : `${highest.appliance.name} ಅತಿ ಹೆಚ್ಚು ಅಂದಾಜಿನ ಲೋಡ್: ತಿಂಗಳಿಗೆ ${formatNumber(highest.estimatedKwh)} kWh (${formatNumber(highest.sharePercent, 0)}%).`, reasoning: hindi ? `गणना ${highest.appliance.watts} W, ${formatNumber(highest.appliance.hoursPerDay)} घंटे प्रतिदिन और ${formatNumber(highest.appliance.trackedKwh)} kWh logged उपयोग से होती है।` : `ಲೆಕ್ಕಾಚಾರ ${highest.appliance.watts} W, ದಿನಕ್ಕೆ ${formatNumber(highest.appliance.hoursPerDay)} ಗಂಟೆ ಮತ್ತು ${formatNumber(highest.appliance.trackedKwh)} kWh ದಾಖಲಾದ ಬಳಕೆಯನ್ನು ಬಳಸುತ್ತದೆ.` }
  }
  if (topic === 'budget') {
    const status = snapshot.budgetRemaining >= 0
      ? (hindi ? `${formatRupees(context.monthlyBudget)} के बजट में ${formatRupees(snapshot.budgetRemaining)} बाकी हैं।` : `${formatRupees(context.monthlyBudget)} ಬಜೆಟ್‌ನಲ್ಲಿ ${formatRupees(snapshot.budgetRemaining)} ಉಳಿದಿವೆ.`)
      : (hindi ? `अनुमानित बिल बजट से ${formatRupees(Math.abs(snapshot.budgetRemaining))} अधिक है।` : `ಅಂದಾಜು ಬಿಲ್ ಬಜೆಟ್‌ಗಿಂತ ${formatRupees(Math.abs(snapshot.budgetRemaining))} ಹೆಚ್ಚು.`)
    const advice = highest ? (hindi ? `${highest.appliance.name} सबसे बड़ा अनुमानित load है; उसके दर्ज runtime और wattage की जाँच करें।` : `${highest.appliance.name} ಅತಿ ದೊಡ್ಡ ಅಂದಾಜಿನ ಲೋಡ್; ಅದರ ದಾಖಲಾದ ಬಳಕೆಯ ಸಮಯ ಮತ್ತು wattage ಪರಿಶೀಲಿಸಿ.`) : (hindi ? 'उपकरण डेटा जोड़ें ताकि सबसे बड़ा load पता चल सके।' : 'ಅತಿ ದೊಡ್ಡ ಲೋಡ್ ತಿಳಿಯಲು ಉಪಕರಣದ ಮಾಹಿತಿಯನ್ನು ಸೇರಿಸಿ.')
    return { title: hindi ? 'बजट की स्थिति' : 'ಬಜೆಟ್ ಸ್ಥಿತಿ', answer: `${status} ${advice}`, reasoning: hindi ? `तुलना ${formatRupees(snapshot.estimatedBill)} के मौजूदा अनुमान और आपके सहेजे गए बजट के बीच है।` : `ಈ ಹೋಲಿಕೆ ${formatRupees(snapshot.estimatedBill)} ಪ್ರಸ್ತುತ ಅಂದಾಜು ಮತ್ತು ಉಳಿಸಿದ ಬಜೆಟ್ ನಡುವಿನದು.` }
  }
  if (topic === 'summary' || topic === 'reduce') {
    if (context.appliances.length === 0) return { title: hindi ? 'अभी पर्याप्त घरेलू डेटा नहीं' : 'ಇನ್ನೂ ಸಾಕಷ್ಟು ಮನೆಯ ಮಾಹಿತಿ ಇಲ್ಲ', answer: hindi ? 'खपत का सारांश और उपयोगी सुझाव देने के लिए appliances का wattage और runtime चाहिए। Appliances में विवरण जोड़ें।' : 'ಬಳಕೆಯ ಸಾರಾಂಶ ಮತ್ತು ಸಲಹೆಗಳಿಗೆ ಉಪಕರಣಗಳ wattage ಮತ್ತು ಬಳಕೆಯ ಸಮಯ ಬೇಕು. Appliances ನಲ್ಲಿ ವಿವರ ಸೇರಿಸಿ.', reasoning: hindi ? 'अभी कोई उपकरण दर्ज नहीं है।' : 'ಈಗ ಯಾವುದೇ ಉಪಕರಣ ದಾಖಲಾಗಿಲ್ಲ.' }
    const lead = highest ? (hindi ? `${highest.appliance.name} सबसे बड़ा अनुमानित load है (${formatNumber(highest.estimatedKwh)} kWh/माह)। ` : `${highest.appliance.name} ಅತಿ ದೊಡ್ಡ ಅಂದಾಜಿನ ಲೋಡ್ (${formatNumber(highest.estimatedKwh)} kWh/ತಿಂಗಳು). `) : ''
    const recommendation = highest && highest.appliance.hoursPerDay >= 1
      ? (hindi ? `यदि आप तुलना के लिए इसका runtime रोज़ एक घंटा कम रखें, तो अनुमान लगभग ${formatNumber(highest.appliance.watts / 1000 * 30)} kWh और ${formatRupees(highest.appliance.watts / 1000 * 30 * TARIFF_PER_KWH)} प्रति माह कम होगा।` : `ಹೋಲಿಕೆಗಾಗಿ ಇದರ ದಿನದ ಬಳಕೆಯನ್ನು ಒಂದು ಗಂಟೆ ಕಡಿಮೆ ಮಾಡಿದರೆ ಅಂದಾಜು ತಿಂಗಳಿಗೆ ${formatNumber(highest.appliance.watts / 1000 * 30)} kWh ಮತ್ತು ${formatRupees(highest.appliance.watts / 1000 * 30 * TARIFF_PER_KWH)} ಕಡಿಮೆಯಾಗುತ್ತದೆ.`)
      : (hindi ? 'पहले उपकरण के wattage और runtime की जानकारी जाँचें।' : 'ಮೊದಲು ಉಪಕರಣದ wattage ಮತ್ತು ಬಳಕೆಯ ಸಮಯ ಸರಿಯಾಗಿದೆಯೇ ಪರಿಶೀಲಿಸಿ.')
    return { title: topic === 'summary' ? (hindi ? 'घरेलू उपयोग का सारांश' : 'ಮನೆಯ ಬಳಕೆಯ ಸಾರಾಂಶ') : (hindi ? 'बचत के लिए एक व्यावहारिक कदम' : 'ಉಳಿತಾಯಕ್ಕೆ ಒಂದು ಪ್ರಾಯೋಗಿಕ ಹೆಜ್ಜೆ'), answer: `${lead}${hindi ? `मासिक अनुमान ${formatNumber(snapshot.estimatedKwh)} kWh और ${formatRupees(snapshot.estimatedBill)} है। ` : `ಮಾಸಿಕ ಅಂದಾಜು ${formatNumber(snapshot.estimatedKwh)} kWh ಮತ್ತು ${formatRupees(snapshot.estimatedBill)}. `}${recommendation}`, reasoning: hindi ? `यह दर्ज उपकरणों, tracked उपयोग और ${formatRupees(context.monthlyBudget)} बजट के आधार पर है। बदलाव तुलना मात्र है, सुनिश्चित बचत नहीं।` : `ಇದು ದಾಖಲಾಗಿರುವ ಉಪಕರಣಗಳು, ಬಳಕೆ ಮತ್ತು ${formatRupees(context.monthlyBudget)} ಬಜೆಟ್ ಆಧಾರಿತ. ಬದಲಾವಣೆ ಹೋಲಿಕೆ ಮಾತ್ರ, ಖಚಿತ ಉಳಿತಾಯವಲ್ಲ.` }
  }
  return null
}

function createSnapshot(context: EnergyCoachContext): EnergyCoachSnapshot {
  const tariff = context.tariffPerKwh ?? TARIFF_PER_KWH
  const estimatedKwh = householdKwh([...context.appliances])
  const estimatedBill = estimatedKwh * tariff
  const budgetRemaining = context.monthlyBudget - estimatedBill
  const rankedAppliances = [...context.appliances]
    .map((appliance) => ({ appliance, estimatedKwh: applianceKwh(appliance), sharePercent: estimatedKwh > 0 ? applianceKwh(appliance) / estimatedKwh * 100 : 0 }))
    .sort((left, right) => right.estimatedKwh - left.estimatedKwh)
  const acPlan = estimateAcPlan([...context.appliances], context.monthlyBudget, context.extraAcHoursThisMonth)
  const insights: CoachInsight[] = []

  if (context.appliances.length === 0) {
    insights.push({
      id: 'missing-data',
      title: 'Add appliance details to unlock insights',
      recommendation: 'Add appliances and their usual wattage and runtime in Appliances. The coach needs that information to identify the largest estimated loads.',
      reasoning: 'There are no tracked appliances in the current household data.',
      tone: 'information',
    })
    return { estimatedKwh, estimatedBill, budgetRemaining, budgetUsedPercent: context.monthlyBudget > 0 ? estimatedBill / context.monthlyBudget * 100 : 0, rankedAppliances, acPlan, insights }
  }

  const budgetUsedPercent = context.monthlyBudget > 0 ? estimatedBill / context.monthlyBudget * 100 : 0
  if (budgetRemaining < 0) {
    insights.push({
      id: 'budget',
      title: `${formatRupees(Math.abs(budgetRemaining))} over the current budget`,
      recommendation: 'Review the highest estimated appliance load and its entered daily runtime. Changing an estimate is a planning step; it does not change actual meter use.',
      reasoning: `The estimated bill is ${formatRupees(estimatedBill)} against a ${formatRupees(context.monthlyBudget)} monthly budget, using ₹${formatNumber(tariff, 2)} per kWh.`,
      tone: 'attention',
    })
  } else if (budgetUsedPercent >= 90) {
    insights.push({
      id: 'budget',
      title: 'The estimate is close to your budget limit',
      recommendation: 'Check the appliance inputs and consider a lower planned runtime for a high-load appliance, then compare the updated estimate.',
      reasoning: `The estimate uses ${formatNumber(budgetUsedPercent, 0)}% of the ${formatRupees(context.monthlyBudget)} budget and leaves ${formatRupees(budgetRemaining)}.`,
      tone: 'attention',
    })
  } else {
    insights.push({
      id: 'budget',
      title: `${formatRupees(budgetRemaining)} remains in the estimate`,
      recommendation: 'Keep the appliance ratings and runtimes up to date to make this budget comparison more useful.',
      reasoning: `${formatRupees(estimatedBill)} estimated cost is currently modeled against your ${formatRupees(context.monthlyBudget)} budget.`,
      tone: 'steady',
    })
  }

  const highest = rankedAppliances[0]
  if (highest && highest.estimatedKwh > 0) {
    const dailyHourKwh = highest.appliance.watts / 1000 * 30
    const canCompareOneHour = highest.appliance.hoursPerDay >= 1
    insights.push({
      id: 'top-appliance',
      title: `${highest.appliance.name} is the largest modeled load`,
      recommendation: canCompareOneHour
        ? `It represents ${formatNumber(highest.sharePercent, 0)}% of estimated use. If you model one fewer hour per day, the estimate for this appliance changes by about ${formatNumber(dailyHourKwh)} kWh and ${formatRupees(dailyHourKwh * tariff)} per month.`
        : `It represents ${formatNumber(highest.sharePercent, 0)}% of estimated use. Review its wattage and recorded runtime to confirm the inputs match your household.`,
      reasoning: `CURRENTLY estimates ${formatNumber(highest.estimatedKwh)} kWh per month from ${highest.appliance.watts} W, ${formatNumber(highest.appliance.hoursPerDay)} hours per day, and ${formatNumber(highest.appliance.trackedKwh)} kWh of logged usage.`,
      tone: 'suggestion',
    })
  }

  if (acPlan && context.extraAcHoursThisMonth > 0) {
    insights.push({
      id: 'ac-plan',
      title: `Your AC plan adds about ${formatRupees(acPlan.extraCost)}`,
      recommendation: `The planned ${formatNumber(acPlan.extraHours)} extra hours add ${formatNumber(acPlan.extraKwh)} kWh to the estimate. Adjust the hours in the existing AC planner to compare another scenario.`,
      reasoning: `At ${acPlan.watts} W and ₹${formatNumber(tariff, 2)} per kWh, the plan projects a ${formatRupees(acPlan.estimatedBill)} bill. This is a what-if estimate, not logged usage or a promised saving.`,
      tone: 'information',
    })
  }

  return { estimatedKwh, estimatedBill, budgetRemaining, budgetUsedPercent, rankedAppliances, acPlan, insights: insights.slice(0, 3) }
}

function answerQuestion(question: string, context: EnergyCoachContext, responseLocale = 'en-IN'): CoachAnswer {
  const normalized = question.toLowerCase().replace(/[?!.,]/g, ' ').replace(/\s+/g, ' ').trim()
  const snapshot = createSnapshot(context)
  const highest = snapshot.rankedAppliances[0]
  const topic = detectEnergyCoachTopic(question)

  const localized = localizedAnswer(topic, context, snapshot, responseLocale)
  if (localized) return localized

  if (/\b(exactly|exact amount|guarantee|guaranteed|predict the (?:final|actual) bill|will .* bill .* be)\b/.test(normalized)) return {
    title: 'This is an estimate, not a final bill prediction',
    answer: `CURRENTLY cannot know the exact provider bill. Its current estimate is about ${formatRupees(snapshot.estimatedBill)} using entered appliance details and the sample tariff.`,
    reasoning: 'The app is not connected to your electricity meter or provider, and actual bills can include different tariffs, slabs, taxes, and billing periods.',
  }

  if (topic === 'ac') {
    if (!snapshot.acPlan) return {
      title: 'AC planning needs more information',
      answer: 'I cannot estimate an AC scenario because no AC is currently tracked. Add an AC with its wattage in Appliances first.',
      reasoning: 'The coach uses the same tracked appliance data as the AC planner.',
    }
    return {
      title: 'AC plan based on your current inputs',
      answer: `The planner is set to ${formatNumber(snapshot.acPlan.extraHours)} extra hours this month. That adds about ${formatNumber(snapshot.acPlan.extraKwh)} kWh and ${formatRupees(snapshot.acPlan.extraCost)} to the estimate. The projected monthly bill is ${formatRupees(snapshot.acPlan.estimatedBill)}${snapshot.acPlan.budgetRemaining >= 0 ? `, leaving ${formatRupees(snapshot.acPlan.budgetRemaining)} in your budget.` : `, about ${formatRupees(Math.abs(snapshot.acPlan.budgetRemaining))} above your budget.`}`,
      reasoning: `This is calculated from the tracked AC rating of ${snapshot.acPlan.watts} W, your planner input, and the sample tariff. It is a what-if scenario, not an actual reading.`,
    }
  }

  if (topic === 'largest') {
    if (!highest || highest.estimatedKwh <= 0) return {
      title: 'Not enough appliance data yet',
      answer: 'I do not have estimated use for any tracked appliances to compare. Add appliance wattage and runtime details to see which one is the largest modeled load.',
      reasoning: 'The comparison is based on the current monthly kWh estimate for each tracked appliance.',
    }
    return {
      title: 'Largest modeled appliance load',
      answer: `${highest.appliance.name} is currently the largest estimated load at ${formatNumber(highest.estimatedKwh)} kWh per month (${formatNumber(highest.sharePercent, 0)}% of the household estimate).`,
      reasoning: `Its estimate uses ${formatNumber(highest.appliance.watts, 0)} W, ${formatNumber(highest.appliance.hoursPerDay)} hours per day for 30 days, plus ${formatNumber(highest.appliance.trackedKwh)} kWh of logged usage.`,
    }
  }

  if (topic === 'budget') {
    const status = snapshot.budgetRemaining >= 0
      ? `${formatRupees(snapshot.budgetRemaining)} remains from your ${formatRupees(context.monthlyBudget)} budget.`
      : `The estimated bill is ${formatRupees(Math.abs(snapshot.budgetRemaining))} above your ${formatRupees(context.monthlyBudget)} budget.`
    const loadSuggestion = highest && highest.estimatedKwh > 0
      ? ` ${highest.appliance.name} is the largest modeled load, so reviewing its wattage and daily runtime is a useful place to start.`
      : ' Add appliance details to find which modeled load contributes most.'
    return { title: 'Budget check', answer: `${status}${loadSuggestion}`, reasoning: `This compares the current ${formatRupees(snapshot.estimatedBill)} estimate with your saved budget. It does not predict your provider's final bill.` }
  }

  if (topic === 'summary' || topic === 'reduce') {
    if (context.appliances.length === 0) return {
      title: 'Not enough household data yet',
      answer: 'I need tracked appliance wattage and runtime before I can summarize use or suggest which modeled load to review. Add appliance details in Appliances to get started.',
      reasoning: 'No appliance data is currently available to the coach.',
    }
    const lead = highest && highest.estimatedKwh > 0
      ? `${highest.appliance.name} is the largest modeled load (${formatNumber(highest.estimatedKwh)} kWh/month). `
      : ''
    const nextStep = highest && highest.estimatedKwh > 0 && highest.appliance.hoursPerDay >= 1
      ? `As a comparison only, modeling one fewer daily hour for it changes the estimate by about ${formatNumber(highest.appliance.watts / 1000 * 30)} kWh or ${formatRupees(highest.appliance.watts / 1000 * 30 * (context.tariffPerKwh ?? TARIFF_PER_KWH))} per month.`
      : 'Check that the appliance wattage and runtime entries are accurate before changing usage.'
    return {
      title: topic === 'summary' ? 'Household estimate summary' : 'A practical place to start',
      answer: `${lead}The household estimate is ${formatNumber(snapshot.estimatedKwh)} kWh/month, about ${formatRupees(snapshot.estimatedBill)} at the sample tariff. ${nextStep}`,
      reasoning: `The estimate is calculated from the tracked appliance inputs, logged usage, and the ${formatRupees(context.monthlyBudget)} budget saved in CURRENTLY. A what-if change is not a guaranteed real-world saving.`,
    }
  }

  return {
    title: 'Try a question about your household data',
    answer: 'I can summarize estimated use, compare your estimate with the budget, find the largest modeled appliance load, or explain the current AC planner scenario.',
    reasoning: 'Answers are generated locally from the appliance, budget, tariff, and AC planner values currently available in CURRENTLY.',
  }
}

export const ruleBasedEnergyCoach: EnergyCoachEngine = {
  analyze: createSnapshot,
  answer: answerQuestion,
}
