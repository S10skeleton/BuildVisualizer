// The customer's page: /q/<token>. No login. Everything comes from one database function that
// looks up the link by its token, so a customer can only ever see their own quote.
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { money } from '../lib/quote'
import Compare from '../Compare'
import './share.css'

const DEAD = {
  missing: ['Link not found', 'This link is not valid. Check that the whole link was copied, or contact the shop for a new one.'],
  revoked: ['This quote was updated', 'This link is no longer active, usually because the shop sent a newer version. Contact the shop for the latest link.'],
  expired: ['This link has expired', 'Quotes are valid for a limited time. Contact the shop and they will send you a current one.'],
}

function friendly(e) {
  const m = e?.message || String(e)
  return /full name|already answered|no longer active|not found/i.test(m) ? m : 'Something went wrong. Please try again, or call the shop.'
}

export default function SharePage({ token }) {
  const [res, setRes] = useState(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    document.title = 'Your build quote'
    for (const [name, content] of [['referrer', 'no-referrer'], ['robots', 'noindex, nofollow']]) {
      const m = document.createElement('meta')
      m.name = name; m.content = content
      document.head.appendChild(m)
    }
    if (!supabase) { setRes({ state: 'missing' }); return }
    supabase.rpc('bv_share_get', { p_token: token })
      .then(({ data, error }) => { if (error) throw error; setRes(data) })
      .catch(() => setErr('We could not load this quote. Check your connection and try again.'))
  }, [token])

  if (err) return <Shell><div className="sq-card"><h1>Could not load the quote</h1><p>{err}</p></div></Shell>
  if (!res) return <Shell><div className="sq-loading" aria-label="Loading" /></Shell>
  if (res.state !== 'open') {
    const [h, p] = DEAD[res.state] || DEAD.missing
    return <Shell><div className="sq-card"><h1>{h}</h1><p>{p}</p></div></Shell>
  }
  return <Quote token={token} res={res} onAnswered={setRes} />
}

function Shell({ shop, children }) {
  return (
    <div className="sq">
      <header className="sq-top">
        <img src="/logo.png" alt={shop?.name || 'Shop logo'} />
        {shop && (
          <div className="sq-shop">
            <strong>{shop.name}</strong>
            {shop.phone && <a href={`tel:${shop.phone.replace(/[^\d+]/g, '')}`}>{shop.phone}</a>}
          </div>
        )}
      </header>
      <main className="sq-main">{children}</main>
    </div>
  )
}

function Quote({ token, res, onAnswered }) {
  const s = res.snapshot
  const t = s.totals
  const [zoom, setZoom] = useState(null)
  return (
    <Shell shop={s.shop}>
      <section className="sq-hero">
        <div className="sq-kicker">Build quote #{s.quoteNo}</div>
        <h1>{s.customer.name ? `${s.customer.name.split(' ')[0]}'s ${s.vehicle}` : s.vehicle}</h1>
        <div className="sq-total">{money(t.total)}<span> estimated total</span></div>
        <StatusBanner res={res} />
      </section>

      {s.renders.length > 0 && (
        <section className="sq-renders">
          {s.renders.map((r) => (
            <figure key={r.label}>
              {r.before ? (
                <div className="sq-compare">
                  <Compare before={r.before} after={r.after} beforeLabel="Today" afterLabel="Your build" mark="CONCEPT RENDERING" />
                </div>
              ) : <>
                <button type="button" onClick={() => setZoom(r.after)} aria-label={`Enlarge ${r.label}`}>
                  <img src={r.after} alt={`Your build, ${r.label}`} />
                </button>
                <span className="sq-mark">CONCEPT RENDERING</span>
              </>}
              <figcaption>
                Your build · {r.label}
                <button type="button" className="sq-linkbtn" onClick={() => setZoom(r.after)}>Enlarge</button>
              </figcaption>
            </figure>
          ))}
        </section>
      )}

      <section className="sq-card">
        <h2>What's included</h2>
        <ul className="sq-lines">
          {s.lines.map((l, i) => (
            <li key={i}>
              {l.image ? <img src={l.image} alt="" loading="lazy" /> : <span className="sq-noimg" />}
              <div className="sq-what">
                <strong>{l.brand ? `${l.brand} ` : ''}{l.name}</strong>
                <span>{[l.sku, l.qty > 1 ? `${l.qty} × ${money(l.price)}` : ''].filter(Boolean).join(' · ')}</span>
              </div>
              <span className="sq-amt">{money(l.price * l.qty)}</span>
            </li>
          ))}
          <li>
            <span className="sq-noimg" />
            <div className="sq-what"><strong>Installation labor</strong><span>{s.labor.hours.toFixed(1)} hrs</span></div>
            <span className="sq-amt">{money(s.labor.amount)}</span>
          </li>
        </ul>
        <dl className="sq-totals">
          <dt>Parts</dt><dd>{money(t.parts)}</dd>
          <dt>Labor</dt><dd>{money(t.labor)}</dd>
          {t.tax > 0 && <><dt>Tax ({t.taxRate}%)</dt><dd>{money(t.tax)}</dd></>}
          <dt className="g">Total</dt><dd className="g">{money(t.total)}</dd>
        </dl>
        {s.notes && <p className="sq-notes"><strong>Notes:</strong> {s.notes}</p>}
      </section>

      {res.status === 'pending' && <Respond token={token} onAnswered={onAnswered} expires={res.expires_at} />}

      <footer className="sq-fine">
        {s.shop.disclaimer && <p>{s.shop.disclaimer}</p>}
        <p>{[s.shop.name, s.shop.address, s.shop.phone, s.shop.email].filter(Boolean).join(' · ')}</p>
      </footer>

      {zoom && (
        <div className="sq-zoom" role="dialog" aria-modal="true" onClick={() => setZoom(null)}>
          <img src={zoom} alt="" />
          <button type="button" className="sq-close" aria-label="Close">×</button>
        </div>
      )}
    </Shell>
  )
}

function StatusBanner({ res }) {
  const when = res.responded_at && new Date(res.responded_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
  if (res.status === 'approved') return <div className="sq-banner ok" role="status">Approved by {res.responder_name} on {when}. Thank you! The shop will be in touch to schedule.</div>
  if (res.status === 'declined') return <div className="sq-banner" role="status">You asked for changes on {when}. The shop will follow up with a revised quote.</div>
  return null
}

function Respond({ token, onAnswered, expires }) {
  const [mode, setMode] = useState('approve')
  const [name, setName] = useState('')
  const [note, setNote] = useState('')
  const [agree, setAgree] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const approve = mode === 'approve'

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true); setErr('')
    const { data, error } = await supabase.rpc('bv_share_respond', {
      p_token: token, p_decision: approve ? 'approved' : 'declined', p_name: name, p_note: note,
    })
    setBusy(false)
    if (error) { setErr(friendly(error)); return }
    onAnswered(data)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <form className="sq-card sq-respond" onSubmit={submit}>
      <div className="sq-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={approve} className={approve ? 'on' : ''} onClick={() => setMode('approve')}>Approve quote</button>
        <button type="button" role="tab" aria-selected={!approve} className={!approve ? 'on' : ''} onClick={() => setMode('changes')}>Ask for changes</button>
      </div>
      <label className="sq-field">
        <span>Your full name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required minLength={2} maxLength={80} />
      </label>
      <label className="sq-field">
        <span>{approve ? 'Anything the shop should know? (optional)' : 'What would you like changed?'}</span>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} rows={3} required={!approve} />
      </label>
      {approve && (
        <label className="sq-check">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>I approve this quote of the parts and labor above. I understand the renderings are concept images and the final price may change if the shop finds something during the work.</span>
        </label>
      )}
      {err && <div className="sq-err" role="alert">{err}</div>}
      <button type="submit" className="sq-btn" disabled={busy || name.trim().length < 2 || (approve && !agree) || (!approve && !note.trim())}>
        {busy ? 'Sending…' : approve ? 'Approve quote' : 'Send to the shop'}
      </button>
      {expires && <div className="sq-small">This quote is good until {new Date(expires).toLocaleDateString([], { dateStyle: 'long' })}.</div>}
    </form>
  )
}
