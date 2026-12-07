// Customer link on the Quote step: make a link to this quote and its approved renders, send it,
// and see whether the customer opened or approved it.
import { useState } from 'react'
import { cloud, createShare, revokeShare } from '../lib/db'
import { SHARE_DAYS, SHARE_LABELS, agoText, makeSnapshot, quoteFingerprint, shareState, shareUrl } from '../lib/share'
import { vehicleText } from '../../shared/pipeline'
import './jobs.css'

export default function ShareCard({ build, lines, totals, settings, approved, anyDemo, share, reloadShares, flush }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [copied, setCopied] = useState(false)

  const snapshot = makeSnapshot({
    build, lines, totals, settings, vehicle: vehicleText(build.vehicle),
    renders: approved.map(({ a, st }) => ({ label: a.label, before: st.photo.dataUrl, after: st.final })),
  })
  const fp = quoteFingerprint(snapshot)
  const state = shareState(share)
  const [cls, label] = SHARE_LABELS[state]
  const live = state === 'sent' || state === 'viewed'
  const changed = share && live && share.fingerprint && share.fingerprint !== fp
  const url = share && (live || state === 'approved' || state === 'declined') ? shareUrl(share.token) : ''
  const canMake = cloud && lines.length > 0 && !anyDemo

  const make = async () => {
    if (live && !window.confirm('Make a new link? The link you already sent will stop working.')) return
    setBusy(true); setErr('')
    try {
      await flush?.()
      await createShare(build.id, snapshot, fp, SHARE_DAYS)
      await reloadShares()
    } catch (e) { setErr(e.message) }
    setBusy(false)
  }
  const revoke = async () => {
    if (!window.confirm('Turn off this link? The customer will see that it is no longer active.')) return
    setBusy(true); setErr('')
    try { await revokeShare(share.id); await reloadShares() } catch (e) { setErr(e.message) }
    setBusy(false)
  }
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { setCopied(false) }
  }
  const first = (build.customer.name || '').split(' ')[0]
  const msg = `Hi${first ? ` ${first}` : ''}, here's your build quote from ${settings.shopName || 'the shop'}. You can look it over and approve it here: ${url}`
  const phone = (build.customer.phone || '').replace(/[^\d+]/g, '')

  return (
    <section className="card stack no-print">
      <div className="row spread">
        <div className="stack" style={{ gap: 4 }}>
          <strong>Customer link</strong>
          <div className="sub">A private page with the approved renders and this quote. The customer can approve it online, no login. Links last {SHARE_DAYS} days.</div>
        </div>
        <span className={`tag ${cls}`}>{label}</span>
      </div>

      {!cloud && <div className="sub">Customer links need the shop database; this is demo mode.</div>}
      {anyDemo && <div className="sub"><span className="tag warn">Demo renders</span> Replace the placeholder renders before sending a link.</div>}

      {share && state === 'approved' && (
        <div className="banner" style={{ background: '#16301f', borderColor: '#24543a', color: 'var(--ok)' }}>
          Approved by <strong>{share.responder_name}</strong> on {new Date(share.responded_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}.
          {share.responder_note && <div style={{ marginTop: 4, color: 'var(--text-2)' }}>“{share.responder_note}”</div>}
        </div>
      )}
      {share && state === 'declined' && (
        <div className="banner">
          <strong>{share.responder_name}</strong> asked for changes {agoText(share.responded_at)}.
          {share.responder_note && <div style={{ marginTop: 4 }}>“{share.responder_note}”</div>}
        </div>
      )}
      {share && live && (
        <div className="sub">
          Sent {agoText(share.created_at)}
          {share.first_viewed_at ? ` · opened ${share.view_count} ${share.view_count === 1 ? 'time' : 'times'}, last ${agoText(share.last_viewed_at)}` : ' · not opened yet'}
          {' · '}expires {new Date(share.expires_at).toLocaleDateString()}
        </div>
      )}
      {changed && <div className="sub"><span className="tag warn">Quote changed</span> The customer still sees the old version. Make a new link to send the changes.</div>}

      {url && (
        <div className="sharelink">
          <input className="input" readOnly value={url} onFocus={(e) => e.target.select()} aria-label="Customer link" />
          <button type="button" className="btn small" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
          {phone && <a className="btn small" href={`sms:${phone}?&body=${encodeURIComponent(msg)}`}>Text it</a>}
          {build.customer.email && <a className="btn small" href={`mailto:${build.customer.email}?subject=${encodeURIComponent(`Your build quote from ${settings.shopName || 'the shop'}`)}&body=${encodeURIComponent(msg)}`}>Email it</a>}
          <a className="btn small ghost" href={url} target="_blank" rel="noreferrer">Open</a>
        </div>
      )}

      {err && <div className="error">{err}</div>}
      <div className="row">
        {(!share || !live || changed) && state !== 'approved' && (
          <button type="button" className="btn primary" disabled={!canMake || busy} onClick={make}>
            {busy ? 'WORKING…' : share && live ? 'MAKE A NEW LINK' : 'CREATE CUSTOMER LINK'}
          </button>
        )}
        {state === 'approved' && (
          <button type="button" className="btn small ghost" disabled={!canMake || busy} onClick={make}>Send a revised quote</button>
        )}
        {share && live && <button type="button" className="btn small ghost danger" disabled={busy} onClick={revoke}>Turn off link</button>}
        {approved.length === 0 && <span className="sub">No approved renders yet: the link will show the parts list only.</span>}
      </div>
    </section>
  )
}
