import { useCallback, useEffect, useRef, useState } from 'react'

// Wraps the phone's built-in speech-to-text (Chrome on Android, Safari on iOS 14.5+).
export function useSpeech() {
  const Recognition = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)
  const recRef = useRef(null)
  const [listening, setListening] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [error, setError] = useState(null)

  useEffect(() => () => recRef.current?.abort(), [])

  const start = useCallback(() => {
    if (!Recognition) return
    setError(null)
    setTranscript('')
    const rec = new Recognition()
    rec.lang = 'en-US'
    rec.interimResults = true
    rec.continuous = false
    rec.onresult = (e) => {
      let text = ''
      for (const r of e.results) text += r[0].transcript
      setTranscript(text)
    }
    rec.onerror = (e) => {
      if (e.error !== 'aborted' && e.error !== 'no-speech') {
        setError(e.error === 'not-allowed' ? 'Microphone is blocked. Allow it in your browser settings.' : 'Did not catch that. Try again.')
      }
    }
    rec.onend = () => setListening(false)
    recRef.current = rec
    rec.start()
    setListening(true)
  }, [Recognition])

  const stop = useCallback(() => recRef.current?.stop(), [])

  return { supported: Boolean(Recognition), listening, transcript, setTranscript, error, start, stop }
}
