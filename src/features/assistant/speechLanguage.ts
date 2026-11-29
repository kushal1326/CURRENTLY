export const SPEECH_LOCALES = ['en-IN', 'hi-IN', 'kn-IN'] as const

export type SpeechLocale = (typeof SPEECH_LOCALES)[number]

export interface SpeechVoiceLike {
  lang: string
}

export function resolveSpeechLocale(value: string): SpeechLocale {
  return SPEECH_LOCALES.includes(value as SpeechLocale) ? value as SpeechLocale : 'en-IN'
}

export function findSpeechVoice<T extends SpeechVoiceLike>(voices: readonly T[], locale: string): T | null {
  const selectedLocale = resolveSpeechLocale(locale).toLowerCase()
  const languageCode = selectedLocale.split('-')[0]
  return voices.find((voice) => voice.lang.toLowerCase().replace('_', '-') === selectedLocale)
    ?? voices.find((voice) => voice.lang.toLowerCase().replace('_', '-').split('-')[0] === languageCode)
    ?? null
}

export function speechVoiceUnavailableMessage(locale: string): string {
  const selectedLocale = resolveSpeechLocale(locale)
  const languageName: Record<SpeechLocale, string> = {
    'en-IN': 'English (India)',
    'hi-IN': 'Hindi (India)',
    'kn-IN': 'Kannada (India)',
  }
  return `A ${languageName[selectedLocale]} speech voice is not available in this browser. Your selected language is unchanged; the reply is shown as text.`
}
