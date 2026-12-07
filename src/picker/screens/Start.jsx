import { useEffect, useRef, useState } from 'react'
import { demoMode, loadTechs } from '../lib/api'
import { Icon } from '../components/ui'
import { useSpeech } from '../lib/useSpeech'
import { normalize } from '../lib/voiceMatch'

export default function Start({ user, me, onName, tech, ro, onSignOut, onTech, onRo, onStart }) {
  const [techs, setTechs] = useState(null)
  const [techError, setTechError] = useState(null)
  const [switching, setSwitching] = useState(!tech)
  const speech = useSpeech()
  const handled = useRef('')

  useEffect(() => {
    loadTechs(me).then(setTechs).catch(() => setTechError('Could not load tech names.'))
  }, [me])

  // "R O forty five twelve" -> 4512
  useEffect(() => {
    if (!speech.listening && speech.transcript && speech.transcript !== handled.current) {
      handled.current = speech.transcript
      const digits = normalize(speech.transcript).replace(/\D/g, '')
      if (digits) onRo(digits)
    }
  }, [speech.listening, speech.transcript, onRo])

  return (
    <main className="screen">
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, marginTop: 12 }}>
        <img src="/logo.png" alt="3D Offroad" width="120" height="120" />
        <div className="title" style={{ fontSize: 30, letterSpacing: 3 }}>PARTS PICKER</div>
      </div>

      {(
        <>
          <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="label">Who's working?</div>
            {tech && !switching ? (
              <div className="row">
                <div className="btn selected" style={{ flex: 1, display: 'flex', alignItems: 'center' }}>{tech}</div>
                <button type="button" className="btn" onClick={() => setSwitching(true)}>Switch tech</button>
              </div>
            ) : (
              <div className="grid3">
                {techError && <div className="error">{techError}</div>}
                {(techs || []).map((name) => (
                  <button key={name} type="button" className={`btn${name === tech ? ' selected' : ''}`}
                    onClick={() => { onTech(name); setSwitching(false) }}>
                    {name}
                  </button>
                ))}
              </div>
            )}
          </section>

          <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <label className="label" htmlFor="ro">Repair order #</label>
            <div className="row">
              <input id="ro" className="input big" inputMode="numeric" autoComplete="off" placeholder="0000"
                value={ro} onChange={(e) => onRo(e.target.value.replace(/[^\dA-Za-z-]/g, '').slice(0, 12))} />
              {speech.supported && (
                <button type="button" className={`icon-btn${speech.listening ? ' orange' : ''}`} style={{ width: 60, height: 60 }}
                  aria-label={speech.listening ? 'Stop listening' : 'Say the RO number'}
                  onClick={speech.listening ? speech.stop : speech.start}>
                  <Icon name="mic" color={speech.listening ? '#111' : 'var(--orange)'} size={26} />
                </button>
              )}
            </div>
          </section>

          <div className="spacer" />
          <button type="button" className="btn-primary" disabled={!tech || !ro} onClick={onStart}>START PICKING</button>
          {user ? (
            <div className="row" style={{ justifyContent: 'center', gap: 6 }}>
              <span className="sub" title={user.email}>Signed in as {me || user.email}</span>
              {onName && <button type="button" className="linkbtn" onClick={onName}>{user.name ? 'Change name' : 'Add your name'}</button>}
              {onSignOut && <button type="button" className="linkbtn" onClick={onSignOut}>Sign out</button>}
            </div>
          ) : demoMode && <div className="sub" style={{ textAlign: 'center' }}>Demo mode · lists are saved on this device</div>}
        </>
      )}
    </main>
  )
}
