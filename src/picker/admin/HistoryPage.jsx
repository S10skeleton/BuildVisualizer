import { useEffect, useState } from 'react'
import { getHistory } from '../lib/adminApi'
import { PageHead, errorText } from './kit'

const STATUS = { sent: ['ok', 'Emailed'], saved: ['off', 'Saved, not emailed'], failed: ['bad', 'Email failed'], pending: ['warn', 'Sending'], demo: ['off', 'Demo'] }

function asText(h) {
  return [`RO ${h.ro_number} · ${h.tech_name}`, ...h.lines.map((l) => `${l.qty}${l.unit && l.unit !== 'each' ? ` ${l.unit}` : ''}  ${l.part_number}  ${l.name || ''}`), ...(h.note ? [`Note: ${h.note}`] : [])].join('\n')
}

export default function HistoryPage() {
  const [ro, setRo] = useState('')
  const [rows, setRows] = useState(null)
  const [open, setOpen] = useState(null)
  const [error, setError] = useState(null)
  const [copied, setCopied] = useState(null)

  useEffect(() => {
    const t = setTimeout(() => {
      getHistory(ro.trim()).then((r) => { setRows(r); setError(null) }).catch((e) => setError(errorText(e)))
    }, 250)
    return () => clearTimeout(t)
  }, [ro])

  return (
    <>
      <PageHead title="SEND HISTORY" sub="Every list techs sent, newest first. Use it when the advisor says “I never got it.”">
        <label className="sr-only" htmlFor="hr">Search RO number</label>
        <input id="hr" className="input" type="search" inputMode="numeric" placeholder="Find RO #" value={ro} onChange={(e) => setRo(e.target.value)} style={{ width: 160 }} />
      </PageHead>
      {error && <div className="error" role="alert">{error}</div>}
      {rows && !rows.length && <div className="sub">No lists {ro ? `for RO ${ro}` : 'sent yet'}.</div>}
      {rows && rows.length > 0 && (
        <div className="list">
          {rows.map((h) => {
            const [cls, label] = STATUS[h.status] || ['off', h.status]
            const isOpen = open === h.id
            return (
              <div key={h.id} style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <button type="button" onClick={() => setOpen(isOpen ? null : h.id)} aria-expanded={isOpen}
                  style={{ display: 'flex', alignItems: 'center', gap: 12, border: 0, background: 'none', padding: 0, textAlign: 'left', flexWrap: 'wrap' }}>
                  <span className="title" style={{ fontSize: 22 }}>RO #{h.ro_number}</span>
                  <span>{h.tech_name}</span>
                  <span className="sub">{new Date(h.created_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span>
                  <span className="sub">{h.lines.length} {h.lines.length === 1 ? 'line' : 'lines'}</span>
                  <span className={`pill ${cls}`}>{label}</span>
                  <span className="linkbtn" style={{ marginLeft: 'auto' }}>{isOpen ? 'Hide' : 'Show'}</span>
                </button>
                {isOpen && (
                  <div className="stack">
                    <table className="atable" style={{ background: 'var(--bg)', borderRadius: 10 }}>
                      <thead><tr><th>Qty</th><th>Part #</th><th>Name</th></tr></thead>
                      <tbody>
                        {h.lines.map((l) => (
                          <tr key={l.part_number}>
                            <td style={{ fontWeight: 700 }}>{l.qty}{l.unit && l.unit !== 'each' ? ` ${l.unit}` : ''}</td>
                            <td>{l.part_number}</td>
                            <td>{l.name || ''}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {h.note && <div><b>Note:</b> {h.note}</div>}
                    {h.sent_to?.length > 0 && <div className="sub">To: {h.sent_to.join(', ')}</div>}
                    {h.error && <div className="error">Email error: {h.error}</div>}
                    <button type="button" className="abtn small" style={{ alignSelf: 'flex-start' }}
                      onClick={async () => {
                        try { await navigator.clipboard.writeText(asText(h)); setCopied(h.id) } catch { setCopied(null) }
                      }}>
                      {copied === h.id ? 'Copied' : 'Copy as text'}
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}
