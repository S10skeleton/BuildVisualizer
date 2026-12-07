import { useState } from 'react'
import { demoMode, sendList } from '../lib/api'
import { Icon, PartThumb, Stepper, TopBar } from '../components/ui'

export default function Review({ partsById, tech, ro, lines, note, setNote, setQty, onBack, onSent }) {
  const [sending, setSending] = useState(false)
  const [error, setError] = useState(null)

  async function send() {
    setSending(true)
    setError(null)
    try {
      const res = await sendList({ ro, tech, note: note.trim(), lines })
      onSent({ ...res, ro, count: lines.length })
    } catch (e) {
      setError(`Send failed: ${e.message}. Your list is still on this phone, so try again.`)
    } finally {
      setSending(false)
    }
  }

  return (
    <main className="screen">
      <TopBar title={`REVIEW · RO #${ro}`} sub={`${tech} · ${lines.length} ${lines.length === 1 ? 'line' : 'lines'}`} onBack={onBack} />

      {lines.length === 0 ? (
        <div className="sub">Nothing on this RO yet.</div>
      ) : (
        <div className="list">
          {lines.map((l) => {
            const p = partsById[l.part_number]
            return (
              <div key={l.part_number} className="part-row">
                <PartThumb part={p} />
                <div className="info"><div className="name">{p?.name || l.part_number}</div><div className="pn">{l.part_number}</div></div>
                <Stepper qty={l.qty} unit={p?.unit} label={p?.name || l.part_number} onChange={(n) => setQty(l.part_number, n)} />
              </div>
            )
          })}
        </div>
      )}

      <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <label className="label" htmlFor="note">Note to advisor (optional)</label>
        <textarea id="note" className="input" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)}
          placeholder="Anything the advisor should know" />
      </section>

      <div className="spacer" />
      {error && <div className="error" role="alert">{error}</div>}
      <div className="sub" style={{ textAlign: 'center' }}>
        {demoMode ? 'Demo mode: the list is saved on this phone, not emailed.' : 'Sends to the advisor email set in Shop Parts → Email.'}
      </div>
      <button type="button" className="btn-primary" disabled={!lines.length || sending} onClick={send}>
        <Icon name="send" color="#111" />
        {sending ? 'SENDING…' : 'SEND TO ADVISOR'}
      </button>
    </main>
  )
}
