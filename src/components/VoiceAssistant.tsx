import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from 'react'
import { speechErrorMessage, speechOutputAvailable, speechVoiceUnavailableMessage } from '../features/assistant/speechErrors'
import { findSpeechVoice, resolveSpeechLocale } from '../features/assistant/speechLanguage'
import { APPLIANCE_PRESETS, TARIFF_PER_KWH, formatNumber, formatRupees, type ApplianceKind, type Appliance } from '../features/household/model'
import { estimateAcPlan } from '../features/assistant/acPlanner'
import { Icon } from './Icon'

type AssistantStatus = 'idle' | 'listening' | 'transcribing' | 'processing' | 'responding' | 'error' | 'confirmation'
type Setup = { stage: 'name' | 'watts' | 'hours' | 'confirm'; name: string; kind: ApplianceKind; watts?: number; hours?: number }
type PendingConfirmation = { command: string }
type SpeechResultLike = ArrayLike<{ transcript: string }> & { isFinal: boolean }
type SpeechRecognitionEventLike = { resultIndex: number; results: ArrayLike<SpeechResultLike> }
type SpeechRecognitionLike = {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  onstart: (() => void) | null
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}
type SpeechWindow = Window & { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike }
type PendingSpeech = { text: string; locale: ReturnType<typeof resolveSpeechLocale> }

const prompts = ['How much is my bill?', 'Budget left?', 'Show my usage']

export function VoiceAssistant({ onCommand, externalCommand, language, onLanguageChange, speakResponses, onToggleSpeak, appliances, budget, plannedHours, onPlannedHoursChange, onAddAppliance }: { onCommand: (command: string) => string; externalCommand: { id: number; question: string } | null; language: string; onLanguageChange: (language: string) => void; speakResponses: boolean; onToggleSpeak: () => void; appliances: Appliance[]; budget: number; plannedHours: number; onPlannedHoursChange: (hours: number) => void; onAddAppliance: (appliance: Omit<Appliance, 'id' | 'trackedKwh'>) => void }) {
  const [status, setStatus] = useState<AssistantStatus>('idle')
  const [recognized, setRecognized] = useState('')
  const [interim, setInterim] = useState('')
  const [requestSource, setRequestSource] = useState<'voice' | 'text' | 'prompt' | 'coach'>('text')
  const [reply, setReply] = useState('Try asking about your usage, bill, budget, or appliances.')
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [setup, setSetup] = useState<Setup | null>(null)
  const [pendingConfirmation, setPendingConfirmation] = useState<PendingConfirmation | null>(null)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const speechUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null)
  const cancelledByUserRef = useRef(false)
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const voiceLoadTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendingSpeechRef = useRef<PendingSpeech | null>(null)
  const lastExternalCommandId = useRef<number | null>(null)
  const SpeechCtor = (window as SpeechWindow).SpeechRecognition ?? (window as SpeechWindow).webkitSpeechRecognition
  const supported = Boolean(SpeechCtor)
  const speechOutputSupported = speechOutputAvailable(
    (window as Window & { speechSynthesis?: SpeechSynthesis }).speechSynthesis,
    (window as Window & { SpeechSynthesisUtterance?: typeof SpeechSynthesisUtterance }).SpeechSynthesisUtterance,
  )
  const [speechVoices, setSpeechVoices] = useState<SpeechSynthesisVoice[]>(() => speechOutputSupported ? window.speechSynthesis.getVoices() : [])
  const plan = estimateAcPlan(appliances, budget, plannedHours)

  function speakWithVoice(answer: string, locale: PendingSpeech['locale'], voice: SpeechSynthesisVoice) {
    const synthesis = window.speechSynthesis
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    try {
      synthesis.cancel()
      const utterance = new SpeechSynthesisUtterance(answer)
      speechUtteranceRef.current = utterance
      utterance.lang = locale
      utterance.voice = voice
      utterance.rate = 1.02
      utterance.onstart = () => setStatus('responding')
      utterance.onend = () => {
        if (timeoutRef.current) clearTimeout(timeoutRef.current)
        if (speechUtteranceRef.current === utterance) setStatus((current) => current === 'responding' ? 'idle' : current)
      }
      utterance.onerror = () => {
        if (speechUtteranceRef.current === utterance) {
          if (timeoutRef.current) clearTimeout(timeoutRef.current)
          setError(`The ${locale} voice could not speak this reply. The text response is still available.`)
          setStatus('error')
        }
      }
      synthesis.speak(utterance)
      setStatus('responding')
      timeoutRef.current = setTimeout(() => setStatus((current) => current === 'responding' ? 'idle' : current), 12000)
    } catch {
      setError('Text-to-speech could not start. The reply is shown above.')
      setStatus('error')
    }
  }

  function reportVoiceUnavailable(locale: PendingSpeech['locale']) {
    pendingSpeechRef.current = null
    if (voiceLoadTimeoutRef.current) clearTimeout(voiceLoadTimeoutRef.current)
    setError(speechVoiceUnavailableMessage(locale))
    setStatus('error')
  }

  useEffect(() => {
    if (!speechOutputSupported) return
    const synthesis = window.speechSynthesis
    const refreshVoices = () => setSpeechVoices(synthesis.getVoices())
    refreshVoices()
    synthesis.addEventListener('voiceschanged', refreshVoices)
    return () => synthesis.removeEventListener('voiceschanged', refreshVoices)
  }, [speechOutputSupported])

  useEffect(() => {
    // Settings-page language changes also stop work using the previous locale.
    cancelledByUserRef.current = true
    recognitionRef.current?.stop()
    recognitionRef.current = null
    pendingSpeechRef.current = null
    if (voiceLoadTimeoutRef.current) clearTimeout(voiceLoadTimeoutRef.current)
    if (speechOutputSupported) {
      if (speechUtteranceRef.current) {
        speechUtteranceRef.current.onend = null
        speechUtteranceRef.current.onerror = null
        speechUtteranceRef.current = null
      }
      window.speechSynthesis.cancel()
    }
  }, [language, speechOutputSupported])

  useEffect(() => {
    const pending = pendingSpeechRef.current
    if (!pending || speechVoices.length === 0) return
    const voice = findSpeechVoice(speechVoices, pending.locale)
    if (voice) {
      pendingSpeechRef.current = null
      if (voiceLoadTimeoutRef.current) clearTimeout(voiceLoadTimeoutRef.current)
      speakWithVoice(pending.text, pending.locale, voice)
    } else reportVoiceUnavailable(pending.locale)
  }, [speechVoices])

  useEffect(() => () => {
    recognitionRef.current?.stop()
    if ('speechSynthesis' in window) window.speechSynthesis.cancel()
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    if (voiceLoadTimeoutRef.current) clearTimeout(voiceLoadTimeoutRef.current)
  }, [])

  function runCommand(command: string, source: 'voice' | 'text' | 'prompt' | 'coach' = 'text') {
    const trimmed = command.trim()
    if (!trimmed) return
    setRecognized(trimmed)
    setInterim('')
    setRequestSource(source)
    setError('')
    setStatus('processing')
    const answer = source === 'coach' ? onCommand(trimmed) : interact(trimmed)
    setReply(answer)
    if (speakResponses && speechOutputSupported) {
      const locale = resolveSpeechLocale(language)
      pendingSpeechRef.current = null
      if (voiceLoadTimeoutRef.current) clearTimeout(voiceLoadTimeoutRef.current)
      const voices = window.speechSynthesis.getVoices()
      const voice = findSpeechVoice(voices, locale)
      if (voice) speakWithVoice(answer, locale, voice)
      else if (voices.length === 0) {
        pendingSpeechRef.current = { text: answer, locale }
        setStatus('responding')
        voiceLoadTimeoutRef.current = setTimeout(() => {
          const pending = pendingSpeechRef.current
          if (!pending) return
          const loadedVoices = window.speechSynthesis.getVoices()
          const loadedVoice = findSpeechVoice(loadedVoices, pending.locale)
          if (loadedVoice) {
            pendingSpeechRef.current = null
            speakWithVoice(pending.text, pending.locale, loadedVoice)
          } else reportVoiceUnavailable(pending.locale)
        }, 2000)
      } else reportVoiceUnavailable(locale)
    } else if (speakResponses) {
      setError('Text-to-speech is not supported in this browser. The reply is shown above.')
      setStatus('error')
    }
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
  }

  const runExternalCommand = useEffectEvent((question: string) => runCommand(question, 'coach'))

  useEffect(() => {
    if (!externalCommand || lastExternalCommandId.current === externalCommand.id) return
    lastExternalCommandId.current = externalCommand.id
    runExternalCommand(externalCommand.question)
  }, [externalCommand])

  function interact(command: string): string {
    if (pendingConfirmation) {
      if (/^(yes|confirm|do it|हाँ|हां|ಸರಿ|ಹೌದು)$/i.test(command.trim())) {
        const confirmed = pendingConfirmation.command
        setPendingConfirmation(null)
        setStatus('responding')
        return onCommand(confirmed)
      }
      if (/^(no|cancel|stop|नहीं|रद्द|ರದ್ದು|ಬೇಡ)$/i.test(command.trim())) {
        setPendingConfirmation(null)
        setStatus('responding')
        return 'Cancelled. Nothing was changed.'
      }
      setStatus('confirmation')
      return 'Please say yes to apply that exact change, or cancel to discard it.'
    }
    if (setup) return advanceSetup(command)
    const detected = detectAppliance(command)
    const addVerb = /^\s*(?:(?:i\s+)?(?:want|would like) to add|please add|add|include)\b/i.test(command)
    const genericAppliance = /\b(appliance|device)\b|उपकरण|ಸಾಧನ/i.test(command)
    if ((addVerb && (detected || genericAppliance)) || (/(साधन|उपकरण).*(जोड़|जोड)|एसी.*(जोड़|जोड)|ಸೇರಿಸ/.test(command) && (detected || genericAppliance))) {
      const initial: Setup = detected ? { stage: 'watts', name: detected.name, kind: detected.kind } : { stage: 'name', name: '', kind: 'other' }
      setSetup(initial)
      setStatus('confirmation')
      return initial.stage === 'name' ? 'Let’s add it together. What appliance name should I use? Say cancel to stop.' : `Let’s add ${initial.name}. What wattage should I use? You can say a number in watts, or cancel.`
    }
    const approximate = /\b(about|around|roughly|approximately|maybe|perhaps)\b/i
    if (approximate.test(command)) {
      const numericCount = (command.match(/\d+(?:\.\d+)?/g) ?? []).length
      const budgetChange = /\b(set|change|update)\b.*\bbudget\b|\bbudget\b.*\b(to|change|set)\b/i.test(command)
      const usageChange = /\b(run|ran|use|used|operate|operated)\b.*\bhours?\b/i.test(command)
      if (numericCount === 1 && (budgetChange || usageChange)) {
        const canonical = command.replace(approximate, '').replace(/\s+/g, ' ').trim()
        setPendingConfirmation({ command: canonical })
        setStatus('confirmation')
        return `I heard an approximate value. Confirm this proposed change: “${canonical}”? Say yes to apply it or cancel.`
      }
    }
    const answer = onCommand(command)
    setStatus('responding')
    return answer
  }

  function advanceSetup(command: string): string {
    const current = setup
    if (!current) return onCommand(command)
    const answer = command.trim()
    if (/^(cancel|stop|never mind|नहीं|रद्द|ಬೇಡ|ರದ್ದು)$/i.test(answer)) {
      setSetup(null)
      setStatus('responding')
      return 'Okay, I cancelled appliance setup. Nothing was added.'
    }
    if (current.stage === 'name') {
      if (answer.length < 2 || answer.length > 50) return 'Please give an appliance name between 2 and 50 characters, or say cancel.'
      const detected = detectAppliance(answer)
      setSetup({ stage: 'watts', name: answer, kind: detected?.kind ?? 'other' })
      setStatus('confirmation')
      return `Got it, ${answer}. What is its rated power in watts? You can check its label or use a typical estimate.`
    }
    if (current.stage === 'watts') {
      const watts = parseNumber(answer)
      if (!watts || watts < 1 || watts > 30000) return 'Please enter a wattage from 1 to 30,000 watts, or say cancel.'
      setSetup({ ...current, stage: 'hours', watts })
      setStatus('confirmation')
      return `Thanks. How many hours per day does ${current.name} usually run? Enter a value from 0 to 24.`
    }
    if (current.stage === 'hours') {
      const hours = parseNumber(answer)
      if (hours === null || hours < 0 || hours > 24) return 'Please enter daily usage from 0 to 24 hours, or say cancel.'
      setSetup({ ...current, stage: 'confirm', hours })
      setStatus('confirmation')
      const monthly = current.watts! * hours * 30 / 1000
      return `Please confirm: add ${current.name} at ${current.watts} watts and ${hours} hours per day? That estimates ${formatNumber(monthly)} kWh a month. Say yes to add it, or cancel.`
    }
    if (/^(yes|confirm|add it|हाँ|हां|ಸರಿ|ಹೌದು)$/i.test(answer)) {
      onAddAppliance({ name: current.name, kind: current.kind, watts: current.watts!, hoursPerDay: current.hours! })
      setSetup(null)
      setStatus('responding')
      return `${current.name} was added. Its monthly use is estimated from ${current.watts} watts × ${current.hours} hours a day × 30 days.`
    }
    if (/^(no|cancel|stop|नहीं|ರದ್ದು|ಬೇಡ)$/i.test(answer)) {
      setSetup(null)
      setStatus('responding')
      return 'Cancelled. Nothing was added.'
    }
    setStatus('confirmation')
    return 'Please say yes to add these details, or cancel to discard them.'
  }

  function detectAppliance(command: string): { name: string; kind: ApplianceKind } | null {
    const lower = command.toLowerCase()
    const choices: [RegExp, ApplianceKind][] = [[/\b(ac|air conditioner)\b|एसी|ಏಸಿ/, 'ac'], [/\b(refrigerator|fridge)\b|ಫ್ರಿಜ್/, 'fridge'], [/\bfan\b|ಫ್ಯಾನ್/, 'fan'], [/\b(tv|television)\b|ಟಿವಿ/, 'tv'], [/\b(washing machine|washer)\b|ವಾಷಿಂಗ್/, 'washer'], [/\blights?\b|ದೀಪ|ಲೈಟ್/, 'lights']]
    const found = choices.find(([pattern]) => pattern.test(lower))
    return found ? { kind: found[1], name: APPLIANCE_PRESETS[found[1]].label } : null
  }

  function parseNumber(value: string): number | null {
    const digits = value.replace(/[०-९]/g, (digit) => String('०१२३४५६७८९'.indexOf(digit))).replace(/[೦-೯]/g, (digit) => String('೦೧೨೩೪೫೬೭೮೯'.indexOf(digit)))
    const match = digits.match(/\d+(?:\.\d+)?/)
    if (!match) return null
    const result = Number(match[0])
    return Number.isFinite(result) ? result : null
  }

  function startListening() {
    if (status === 'listening') {
      cancelledByUserRef.current = true
      recognitionRef.current?.stop()
      setStatus('idle')
      return
    }
    if (!SpeechCtor) {
      setError('Voice input is not supported in this browser. Use the text box below or try Chrome or Edge.')
      setStatus('error')
      return
    }
    setError('')
    setRecognized('')
    setInterim('')
    setRequestSource('voice')
    try {
      const recognition = new SpeechCtor()
      let receivedFinalResult = false
      let recognitionFailed = false
      cancelledByUserRef.current = false
      recognition.lang = resolveSpeechLocale(language)
      recognition.interimResults = true
      recognition.maxAlternatives = 1
      recognition.onstart = () => setStatus('listening')
      recognition.onresult = (event) => {
        let finalTranscript = ''
        let interimTranscript = ''
        for (let index = event.resultIndex; index < event.results.length; index += 1) {
          const result = event.results[index]
          const transcript = result[0]?.transcript ?? ''
          if (result.isFinal) finalTranscript += transcript
          else interimTranscript += transcript
        }
        if (finalTranscript.trim()) {
          receivedFinalResult = true
          recognition.stop()
          runCommand(finalTranscript, 'voice')
        } else {
          setInterim(interimTranscript.trim())
          if (interimTranscript.trim()) setStatus('transcribing')
        }
      }
      recognition.onerror = (event) => {
        recognitionFailed = true
        setError(speechErrorMessage(event.error))
        setStatus('error')
      }
      recognition.onend = () => {
        if (!receivedFinalResult && !recognitionFailed && !cancelledByUserRef.current) {
          setError('I did not hear a clear request. Try speaking again or use the text box.')
          setStatus('error')
        } else setStatus((current) => current === 'listening' ? 'idle' : current)
      }
      recognitionRef.current = recognition
      recognition.start()
    } catch {
      setError('The microphone could not start. Check browser permissions or use the text box.')
      setStatus('error')
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!text.trim()) return
    runCommand(text)
    setText('')
  }

  function changeLanguage(nextLanguage: string) {
    cancelledByUserRef.current = true
    recognitionRef.current?.stop()
    recognitionRef.current = null
    pendingSpeechRef.current = null
    if (voiceLoadTimeoutRef.current) clearTimeout(voiceLoadTimeoutRef.current)
    if (speechOutputSupported) {
      if (speechUtteranceRef.current) {
        speechUtteranceRef.current.onend = null
        speechUtteranceRef.current.onerror = null
        speechUtteranceRef.current = null
      }
      window.speechSynthesis.cancel()
    }
    setStatus('idle')
    setError('')
    onLanguageChange(resolveSpeechLocale(nextLanguage))
  }

  const statusText: Record<AssistantStatus, string> = {
    idle: 'READY WHEN YOU ARE', listening: 'LISTENING', transcribing: 'TRANSCRIBING', processing: 'PROCESSING', responding: 'RESPONDING', error: 'NEEDS A HAND', confirmation: 'AWAITING CONFIRMATION',
  }

  return <aside className="assistant-panel panel relative flex flex-col overflow-y-auto p-5 sm:p-6 xl:sticky xl:top-6 xl:max-h-[calc(100vh-3rem)]">
    <div className="assistant-glow pointer-events-none absolute -right-20 -top-24 size-64 rounded-full" />
    <div className="relative flex flex-wrap items-center justify-between gap-2">
      <div><div className="flex items-center gap-2"><span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-cyan-300 opacity-40" /><span className="relative inline-flex size-2 rounded-full bg-cyan-300" /></span><p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-cyan-200">CURRENTLY assistant</p></div><p className="mt-1.5 text-xs text-slate-500">Your energy, in your words.</p></div>
      <div className="flex items-center gap-1.5"><label className="sr-only" htmlFor="assistant-language">Assistant language</label><select id="assistant-language" aria-label="Assistant language" value={language} onChange={(event) => changeLanguage(event.target.value)} className="max-w-28 rounded-lg border border-white/[0.08] bg-[#080e18] px-2 py-1.5 text-[10px] text-slate-300"><option value="en-IN">English</option><option value="hi-IN">हिन्दी</option><option value="kn-IN">ಕನ್ನಡ</option></select><button type="button" disabled={!speechOutputSupported} aria-label={!speechOutputSupported ? 'Spoken replies unavailable in this browser' : speakResponses ? 'Turn spoken replies off' : 'Turn spoken replies on'} onClick={onToggleSpeak} title={!speechOutputSupported ? 'Text-to-speech is unavailable in this browser' : `Spoken replies ${speakResponses ? 'on' : 'off'}`} className={`rounded-lg p-2 transition hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40 ${speakResponses ? 'text-cyan-200' : 'text-slate-600'}`}><Icon name="volume" size={16} /></button></div>
    </div>

    <div className="relative mt-5 rounded-2xl border border-white/[0.06] bg-[#080e18]/70 px-4 py-3">
      <div className="flex items-center gap-2"><span className={`status-dot status-${status}`} /><span className={`text-[9px] font-semibold tracking-[0.15em] ${status === 'listening' || status === 'transcribing' ? 'text-cyan-200' : status === 'error' ? 'text-rose-300' : status === 'confirmation' ? 'text-violet-200' : 'text-slate-500'}`}>{statusText[status]}</span>{status === 'processing' && <span className="loading-dots ml-auto"><i /><i /><i /></span>}</div>
      {recognized || interim ? <div className="mt-3 border-t border-white/[0.06] pt-2.5"><p className="text-[9px] font-medium uppercase tracking-wider text-slate-600">{requestSource === 'voice' ? 'Heard' : requestSource === 'coach' ? 'Energy Coach question' : 'Your request'}</p><p aria-live="polite" className="mt-1 text-xs leading-5 text-slate-300">“{recognized || interim}”{interim && <span className="ml-1 text-slate-600">…</span>}</p></div> : <p className="mt-2 text-[11px] leading-5 text-slate-500">Tap the mic and ask naturally. I’ll keep the numbers clear.</p>}
    </div>

    <div className="mic-stage relative mt-5 flex min-h-[218px] flex-col items-center justify-center overflow-hidden rounded-[22px] border border-cyan-300/[0.08]">
      <div className={`mic-orbit orbit-one ${status === 'listening' ? 'orbit-active' : ''}`} /><div className={`mic-orbit orbit-two ${status === 'listening' ? 'orbit-active' : ''}`} />
      <button type="button" onClick={startListening} disabled={status === 'processing'} aria-label={status === 'listening' ? 'Stop listening' : 'Start voice input'} className={`mic-button relative z-10 grid size-[82px] place-items-center rounded-full text-white transition hover:scale-[1.04] disabled:opacity-50 ${status === 'listening' ? 'mic-listening' : ''}`}><Icon name={status === 'listening' ? 'close' : 'mic'} size={29} /></button>
      <div className={`voice-wave relative z-10 mt-4 flex h-5 items-center gap-[3px] ${status === 'listening' ? 'wave-active' : ''}`} aria-hidden="true">{Array.from({ length: 23 }, (_, index) => <i key={index} style={{ '--bar': `${7 + ((index * 19) % 15)}px`, '--delay': `${index * 0.045}s` } as React.CSSProperties} />)}</div>
      <p className="relative z-10 mt-2 text-[10px] text-slate-500">{status === 'listening' ? 'Listening for your question…' : status === 'transcribing' ? 'Transcribing your words…' : status === 'processing' ? 'Checking your home energy…' : status === 'confirmation' ? 'Reply yes, provide the requested detail, or cancel.' : 'Tap to speak'}</p>
    </div>

    <div className="mt-4 min-h-[62px] rounded-xl border border-violet-300/[0.08] bg-gradient-to-r from-violet-400/[0.045] to-cyan-300/[0.035] px-3.5 py-3">
      <p className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-wider text-violet-200/80"><Icon name="spark" size={12} /> Assistant</p><p aria-live="polite" className="mt-1.5 text-[11px] leading-[1.6] text-slate-300">{reply}</p>
    </div>

    {error && <p role="alert" className="mt-3 rounded-lg border border-rose-400/10 bg-rose-400/[0.045] px-3 py-2 text-[10px] leading-4 text-rose-200/90">{error}</p>}

    <form onSubmit={submit} className="mt-4 flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#080e18]/80 p-1.5 pl-3 focus-within:border-cyan-300/30">
      <input value={text} onChange={(event) => setText(event.target.value)} aria-label="Type a question or command" placeholder="Or type what you need…" className="min-w-0 flex-1 bg-transparent py-1.5 text-[11px] text-slate-200 outline-none placeholder:text-slate-600" />
      <button type="submit" disabled={!text.trim()} aria-label="Send command" className="grid size-8 place-items-center rounded-lg bg-cyan-300 text-[#07101a] transition hover:bg-cyan-200 disabled:cursor-not-allowed disabled:opacity-30"><Icon name="send" size={15} /></button>
    </form>
    <section className="mt-4 rounded-xl border border-cyan-300/[0.08] bg-[#080e18]/60 p-3.5" aria-label="AC usage planner">
      <div className="flex items-center justify-between gap-2"><div><h3 className="text-[11px] font-semibold text-slate-200">AC cost planner</h3><p className="mt-1 text-[9px] text-slate-500">Estimate extra usage this month</p></div><span className="rounded-md bg-cyan-300/[0.08] px-2 py-1 text-[9px] text-cyan-200">ESTIMATE</span></div>
      {plan ? <><label className="mt-3 flex items-center justify-between gap-3 text-[10px] text-slate-400">Extra AC hours this month<input aria-label="Planned extra AC hours this month" type="number" min="0" max="300" step="1" value={plannedHours} onChange={(event) => onPlannedHoursChange(Math.min(300, Math.max(0, Number(event.target.value) || 0)))} className="form-control w-20 py-1.5 text-right text-xs" /></label><div className="mt-3 grid grid-cols-2 gap-2"><div className="rounded-lg bg-white/[0.025] p-2.5"><p className="text-[9px] text-slate-500">Extra energy</p><p className="mt-1 text-xs font-semibold text-slate-200">{formatNumber(plan.extraKwh)} kWh</p></div><div className="rounded-lg bg-white/[0.025] p-2.5"><p className="text-[9px] text-slate-500">Additional cost</p><p className="mt-1 text-xs font-semibold text-cyan-100">{formatRupees(plan.extraCost)}</p></div></div><p className="mt-2 text-[9px] leading-4 text-slate-500">Estimated monthly bill with plan: {formatRupees(plan.estimatedBill)} · {plan.budgetRemaining >= 0 ? `${formatRupees(plan.budgetRemaining)} budget remaining` : `${formatRupees(-plan.budgetRemaining)} over budget`}. Uses {plan.watts} W and ₹{TARIFF_PER_KWH}/kWh; not a meter reading.</p></> : <p className="mt-3 text-[10px] leading-4 text-slate-500">Add an AC in Appliances to estimate its planned usage and cost.</p>}
    </section>
    {!supported && <p className="mt-2 text-[9px] leading-4 text-amber-200/70">Voice input may not be available in this browser. Text commands still work.</p>}
    {!speechOutputSupported && <p className="mt-2 text-[9px] leading-4 text-amber-200/70">Spoken replies are not supported in this browser; responses remain visible as text.</p>}
    <div className="mt-4">
      <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-600">Try asking</p>
      <div className="mt-2 flex flex-wrap gap-1.5">{prompts.map((prompt) => <button type="button" key={prompt} onClick={() => runCommand(prompt, 'prompt')} className="rounded-lg border border-white/[0.07] px-2.5 py-1.5 text-[9px] text-slate-400 transition hover:border-cyan-300/20 hover:text-cyan-100">{prompt}</button>)}</div>
    </div>
  </aside>
}
