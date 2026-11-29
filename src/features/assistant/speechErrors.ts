import { speechVoiceUnavailableMessage } from './speechLanguage.ts'

export function speechErrorMessage(error: string) {
  const messages: Record<string, string> = {
    'not-allowed': 'Microphone access was blocked. Allow microphone access in your browser, or use the text box.',
    'service-not-allowed': 'Speech recognition is unavailable right now. You can still use the text box.',
    'audio-capture': 'No microphone was found. Connect one or use the text box.',
    'no-speech': 'I did not hear anything. Try again or type your question.',
    network: 'Speech recognition could not connect. Check your connection or use the text box.',
  }
  return messages[error] ?? `Voice input stopped (${error}). Try again or use the text box.`
}

export function speechOutputAvailable(synthesis: { speak?: unknown } | null | undefined, utteranceConstructor: unknown) {
  return typeof synthesis?.speak === 'function' && typeof utteranceConstructor === 'function'
}

export { speechVoiceUnavailableMessage }
