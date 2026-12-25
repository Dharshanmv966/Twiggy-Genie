import { useEffect, useRef, useState } from 'react'
import { Mic, Square, Volume2 } from 'lucide-react'

type Listener = {
  lang: string
  start(): void
  abort(): void
  onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void
  onerror: () => void
  onend: () => void
}

export function recognition(browser: object) {
  const api = browser as {
    SpeechRecognition?: new () => Listener
    webkitSpeechRecognition?: new () => Listener
  }
  return api.SpeechRecognition ?? api.webkitSpeechRecognition
}

// Keep the draft marked as dictated until cleared, even if the user edits it.
export function canSendDraft(text: string, dictated: boolean) {
  return !!text.trim() && text.length <= 650 && !(dictated && /^yes[.!?]*$/i.test(text.trim()))
}

export function useVoice(setText: (value: string) => void) {
  const Recognition = recognition(window)
  const current = useRef<Listener | null>(null)
  const [dictated, mark] = useState(false)
  const [notice, notify] = useState('')
  const [listening, listen] = useState(false)

  function cancel() {
    const active = current.current
    current.current = null
    active?.abort()
    window.speechSynthesis?.cancel()
  }
  useEffect(() => cancel, [])
  function clear() {
    cancel()
    listen(false)
    mark(false)
    notify('')
  }
  function start() {
    clear()
    if (!Recognition || listening) return
    const failed = () => {
      listen(false)
      notify('Couldn’t hear you. Check microphone access, retry or type instead.')
    }
    try {
      const mic = new Recognition()
      current.current = mic
      mic.lang = 'en-IN'
      mic.onresult = (event) => {
        if (current.current !== mic) return
        const text = event.results[0]?.[0]?.transcript.trim()
        if (!text) return failed()
        current.current = null
        listen(false)
        mark(true)
        setText(text)
        notify('Review the transcript before sending.')
      }
      mic.onerror = mic.onend = () => {
        if (current.current !== mic) return
        current.current = null
        failed()
      }
      listen(true)
      notify('Listening… Tap stop to cancel.')
      mic.start()
    } catch {
      current.current = null
      failed()
    }
  }
  const button = Recognition && (
    <button type="button" aria-label={listening ? 'Stop listening' : 'Dictate message'} onClick={start}>
      {listening ? <Square size={20} /> : <Mic size={21} />}
    </button>
  )
  return { button, listening, notice, dictated, clear }
}

export function ReadReply({ text }: { text: string }) {
  const [playing, play] = useState(false)
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return null
  function toggle() {
    speechSynthesis.cancel()
    if (playing) return play(false)
    const line = new SpeechSynthesisUtterance(text)
    line.lang = 'en-IN'
    line.onend = line.onerror = () => play(false)
    play(true)
    speechSynthesis.speak(line)
  }
  return (
    <button type="button" onClick={toggle}>
      {playing ? <Square size={16} /> : <Volume2 size={16} />}
      {playing ? 'Stop reading' : 'Read aloud'}
    </button>
  )
}
