// The job at a glance, on every step of a build: RO number, status, the customer link, and the
// shop hardware techs pulled on the same RO in the Parts Picker.
import { useEffect, useState } from 'react'
import { cloud, listPickLists } from '../lib/db'
import { BUILD_STATUSES, SHARE_LABELS, agoText, cleanRo, shareState, statusOf } from '../lib/share'
import { go } from '../App'
import './jobs.css'

export default function JobBar({ build, mutate, share }) {
  const ro = build.ro || ''
  const [lists, setLists] = useState(null)
  const [open, setOpen] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    if (!ro) { setLists(null); return }
    const t = setTimeout(() => {
      listPickLists({ ro }).then((r) => { setLists(r); setErr('') }).catch((e) => setErr(e.message))
    }, 400)
    return () => clearTimeout(t)
  }, [ro])

  const state = shareState(share)
  const [cls, label] = SHARE_LABELS[state]
  const lineCount = lists?.reduce((n, l) => n + l.lines.length, 0) || 0

  return (
    <section className="card jobbar no-print">
      <div className="row" style={{ gap: 14 }}>
        <label className="field" style={{ width: 150 }}>
          <span>RO #</span>
          <input className="input" value={ro} placeholder="e.g. 10452" inputMode="text" autoCapitalize="characters"
            onChange={(e) => mutate((b) => ({ ...b, ro: cleanRo(e.target.value) }))} />
        </label>
        <label className="field" style={{ width: 170 }}>
          <span>Status</span>
          <select className="input" value={statusOf(build)} onChange={(e) => mutate((b) => ({ ...b, status: e.target.value }))}>
            {BUILD_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
        <div className="stack" style={{ gap: 4 }}>
          <span className="fieldlabel">Customer link</span>
          <button type="button" className="linkish" onClick={() => go(`/build/${build.id}/quote`)}>
            <span className={`tag ${cls}`}>{label}</span>
            {share && state === 'approved' && <span className="sub"> by {share.responder_name}, {agoText(share.responded_at)}</span>}
          </button>
        </div>
        {cloud && (
          <div className="stack" style={{ gap: 4, marginLeft: 'auto', alignItems: 'flex-end' }}>
            <span className="fieldlabel">Shop hardware on this RO</span>
            {!ro && <span className="sub">Add the RO number to see what techs pulled.</span>}
            {ro && lists && (lists.length === 0
              ? <span className="sub">No lists from techs for RO {ro} yet.</span>
              : <button type="button" className="btn small ghost" aria-expanded={open} onClick={() => setOpen(!open)}>
                  {lists.length} {lists.length === 1 ? 'list' : 'lists'} · {lineCount} {lineCount === 1 ? 'line' : 'lines'} {open ? '▲' : '▼'}
                </button>)}
          </div>
        )}
      </div>
      {err && <div className="error">{err}</div>}
      {open && lists?.length > 0 && (
        <div className="stack" style={{ marginTop: 12 }}>
          {lists.map((l) => (
            <div key={l.id} className="hwlist">
              <div className="row" style={{ gap: 8 }}>
                <strong>{l.tech_name}</strong>
                <span className="sub">{new Date(l.created_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span>
                {l.status === 'failed' && <span className="tag warn">Email didn't send</span>}
              </div>
              <table className="hwtable">
                <tbody>
                  {l.lines.map((x) => (
                    <tr key={x.part_number}>
                      <td className="num" style={{ width: 70 }}><strong>{x.qty}{x.unit && x.unit !== 'each' ? ` ${x.unit}` : ''}</strong></td>
                      <td style={{ width: 140 }}>{x.part_number}</td>
                      <td>{x.name}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {l.note && <div className="sub">Note: {l.note}</div>}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
