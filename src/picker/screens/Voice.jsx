import { useEffect, useRef, useState } from 'react'
import { matchSpoken } from '../lib/api'
import { useSpeech } from '../lib/useSpeech'
import { Icon, Stepper, TopBar } from '../components/ui'

export default function Voice({ catalog, ro, onAdd, onClose }) {
  const speech = useSpeech()
  const [typed, setTyped] = useState('')
  const [lines, setLines] = useState(null)
  const [busy, setBusy] = useState(false)
  const lastMatched = useRef('')
  const [heardText, setHeardText] = useState('')

  async function runMatch(text) {
    const t = text.trim()
    if (!t || t === lastMatched.current) return
    lastMatched.current = t
    setHeardText(t)
    setBusy(true)
    try {
      const res = await matchSpoken(t, catalog)
      setLines(res.lines.map((l, i) => ({ ...l, key: `${i}-${l.match?.id}` })))
    } finally {
      setBusy(false)
    }
  }

  // Match as soon as the phone stops listening.
  useEffect(() => {
    if (!speech.listening && speech.transcript) runMatch(speech.transcript)
  }, [speech.listening, speech.transcript]) // eslint-disable-line react-hooks/exhaustive-deps

  function update(key, patch) {
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)))
  }

  const ready = (lines || []).filter((l) => l.match && l.qty > 0)
  const heard = speech.listening ? speech.transcript : heardText || speech.transcript

  return (
    <main className="screen">
      <TopBar title={`RO #${ro}`} sub="Add by voice"
        right={<button type="button" className="icon-btn" aria-label="Close voice" onClick={onClose}><Icon name="close" /></button>} />

      {speech.supported ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
          <div className={`mic-ring${speech.listening ? ' live' : ''}`}>
            <button type="button" aria-label={speech.listening ? 'Stop listening' : 'Start listening'}
              onClick={speech.listening ? speech.stop : speech.start}>
              <Icon name="mic" color="#111" size={42} />
            </button>
          </div>
          <div className="sub">{speech.listening ? 'Listening… tap to stop' : 'Tap and say what you used'}</div>
          {speech.error && <div className="error" role="alert">{speech.error}</div>}
        </div>
      ) : (
        <div className="banner">This browser can't do speech-to-text. Type it instead, same as you'd say it.</div>
      )}

      <form className="row" onSubmit={(e) => { e.preventDefault(); runMatch(typed) }}>
        <label className="sr-only" htmlFor="typed">Type what you used</label>
        <input id="typed" className="input" placeholder="e.g. 3 yellow butts and a 2 pin deutsch set"
          value={typed} onChange={(e) => setTyped(e.target.value)} />
        <button type="submit" className="btn" disabled={!typed.trim()}>Match</button>
      </form>

      {heard && <div className="card" style={{ padding: '12px 14px', fontSize: 17 }}>“{heard}”</div>}
      {busy && <div className="sub">Matching…</div>}

      {lines && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="label">Here's what I matched · fix anything wrong</div>
          {lines.length === 0 && <div className="sub">Didn't catch any parts. Try again a little slower.</div>}
          <div className="list">
            {lines.map((l) => (
              <div key={l.key} style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div className="row">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, color: l.match ? 'var(--text)' : 'var(--danger)' }}>
                      {l.match ? l.match.label : 'No match'}
                      {l.match?.type === 'kit' && <span className="sub"> · set</span>}
                    </div>
                    <div className="pn sub">heard “{l.heard}”{l.unsure && l.match ? ' · double-check' : ''}</div>
                  </div>
                  {l.match && <Stepper qty={l.qty} unit={l.match.unit} label={l.match.label} onChange={(n) => update(l.key, { qty: Math.max(0, n) })} />}
                </div>
                {l.alternatives?.length > 0 && (
                  <div className="chips">
                    {l.alternatives.map((a) => (
                      <button key={a.id} type="button" className="chip" style={{ minHeight: 40, fontSize: 13 }}
                        onClick={() => update(l.key, { match: a, alternatives: [l.match, ...l.alternatives.filter((x) => x.id !== a.id)].filter(Boolean), unsure: false })}>
                        {a.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="spacer" />
      <div className="row">
        <button type="button" className="btn" style={{ flex: 1, minHeight: 64 }} onClick={() => { setLines(null); lastMatched.current = ''; setHeardText(''); speech.setTranscript(''); setTyped('') }}>Clear</button>
        <button type="button" className="btn-primary" style={{ flex: 2 }} disabled={!ready.length}
          onClick={() => onAdd(ready.map((l) => ({ type: l.match.type, id: l.match.id, qty: l.qty })))}>
          ADD {ready.length || ''} {ready.length === 1 ? 'LINE' : 'LINES'}
        </button>
      </div>
    </main>
  )
}
