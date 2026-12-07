// Shop dashboard: open builds, quotes waiting on the customer, recent approvals, and the
// shop hardware techs pulled this week.
import { useEffect, useState } from 'react'
import { cloud, getSettings, listBuilds, listCatalog, listPickLists, listShares, newBuild, saveBuild } from '../lib/db'
import { lineItems, money, totals } from '../lib/quote'
import { SHARE_LABELS, agoText, isOpenBuild, latestByBuild, partsUsed, shareState, statusLabel, statusOf } from '../lib/share'
import { vehicleLabel } from '../../shared/pipeline'
import { go } from '../App'
import './jobs.css'

const WEEK_MS = 7 * 86400000
const jump = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

export default function Dashboard() {
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    const since = new Date(Date.now() - WEEK_MS).toISOString()
    Promise.all([listBuilds(), listCatalog(), getSettings(), listShares(), listPickLists({ since })])
      .then(([builds, catalog, settings, shares, lists]) => setData({ builds, catalog, settings, shares, lists }))
      .catch((e) => setErr(e.message))
  }, [])

  if (err) return <main className="page"><div className="error">{err}</div></main>
  if (!data) return <main className="page"><div className="spinner" /></main>

  const { builds, catalog, settings, shares, lists } = data
  const latest = latestByBuild(shares)
  const now = Date.now()
  const total = (b) => totals(lineItems(b, catalog), settings).total
  const rows = builds.map((b) => {
    const share = latest.get(b.id) || null
    return { b, share, state: shareState(share, now) }
  })

  const waiting = rows.filter((r) => (r.state === 'sent' || r.state === 'viewed') && isOpenBuild(r.b))
  const answered = rows
    .filter((r) => (r.state === 'approved' || r.state === 'declined') && now - new Date(r.share.responded_at).getTime() < 2 * WEEK_MS)
    .sort((x, y) => new Date(y.share.responded_at) - new Date(x.share.responded_at))
  const open = rows.filter((r) => isOpenBuild(r.b))
  const approvedWeek = answered.filter((r) => r.state === 'approved' && now - new Date(r.share.responded_at).getTime() < WEEK_MS)
  const used = partsUsed(lists)
  const roToBuild = new Map(builds.filter((b) => b.ro).map((b) => [b.ro, b]))
  const ros = [...new Set(lists.map((l) => l.ro_number.toUpperCase()))]

  return (
    <main className="page">
      <div className="row spread">
        <div>
          <h1 className="h1">Dashboard</h1>
          <div className="sub">Open jobs, quotes out with customers, and shop hardware pulled in the last 7 days.</div>
        </div>
        <NewBuildButton />
      </div>
      {!cloud && <div className="banner">Demo mode: customer links and tech hardware lists need the shop database.</div>}

      <div className="stats">
        <a className="stat" href="#/"><span className="n">{open.length}</span><span className="label">Open builds</span></a>
        <button type="button" className="stat hot" onClick={() => jump('dash-waiting')}><span className="n">{waiting.length}</span><span className="label">Waiting on customer</span></button>
        <button type="button" className="stat" onClick={() => jump('dash-answered')}><span className="n">{approvedWeek.length}</span><span className="label">Approved this week</span></button>
        <button type="button" className="stat" onClick={() => jump('dash-parts')}><span className="n">{lists.length}</span><span className="label">Hardware lists this week</span></button>
      </div>

      <section className="stack" id="dash-answered">
        <h2 className="h2">Customer answers</h2>
        <div className="list">
          {answered.length === 0 && <div className="dash-empty">No approvals or change requests in the last two weeks.</div>}
          {answered.map(({ b, share, state }) => (
            <JobRow key={b.id} b={b} total={total(b)} onOpen={() => go(`/build/${b.id}/quote`)}>
              <span className={`tag ${SHARE_LABELS[state][0]}`}>{state === 'approved' ? 'Approved' : 'Wants changes'}</span>
              <span className="sub">{share.responder_name} · {agoText(share.responded_at, now)}</span>
            </JobRow>
          ))}
        </div>
      </section>

      <section className="stack" id="dash-waiting">
        <h2 className="h2">Waiting on customer approval</h2>
        <div className="list">
          {waiting.length === 0 && <div className="dash-empty">No quotes out. Make a customer link from a build's Quote step.</div>}
          {waiting
            .sort((x, y) => new Date(x.share.created_at) - new Date(y.share.created_at))
            .map(({ b, share, state }) => (
              <JobRow key={b.id} b={b} total={total(b)} onOpen={() => go(`/build/${b.id}/quote`)}>
                <span className={`tag ${state === 'viewed' ? 'orange' : ''}`}>{state === 'viewed' ? `Opened ${agoText(share.last_viewed_at, now)}` : 'Not opened'}</span>
                <span className="sub">sent {agoText(share.created_at, now)}</span>
              </JobRow>
            ))}
        </div>
      </section>

      <section className="stack">
        <div className="row spread">
          <h2 className="h2">Open builds</h2>
          <a href="#/" className="sub">All builds →</a>
        </div>
        <div className="list">
          {open.length === 0 && <div className="dash-empty">No open builds.</div>}
          {open.slice(0, 25).map(({ b, state }) => (
            <JobRow key={b.id} b={b} total={total(b)} onOpen={() => go(`/build/${b.id}/vehicle`)}>
              <span className="tag">{statusLabel(statusOf(b))}</span>
              {state !== 'none' && <span className={`tag ${SHARE_LABELS[state][0]}`}>{SHARE_LABELS[state][1]}</span>}
              <span className="sub">updated {agoText(new Date(b.updatedAt).toISOString(), now)}</span>
            </JobRow>
          ))}
        </div>
      </section>

      <section className="stack" id="dash-parts">
        <div className="row spread">
          <h2 className="h2">Shop hardware used this week</h2>
          <span className="sub">{lists.length} {lists.length === 1 ? 'list' : 'lists'} on {ros.length} {ros.length === 1 ? 'RO' : 'ROs'}</span>
        </div>
        <div className="card" style={{ padding: 8 }}>
          {used.length === 0
            ? <div className="dash-empty">Techs haven't sent any hardware lists in the last 7 days.</div>
            : (
              <table className="hwtable">
                <thead><tr><th className="num">Qty</th><th>Part #</th><th>Name</th><th>ROs</th></tr></thead>
                <tbody>
                  {used.slice(0, 40).map((p) => (
                    <tr key={p.part_number}>
                      <td className="num"><strong>{p.qty}{p.unit !== 'each' ? ` ${p.unit}` : ''}</strong></td>
                      <td>{p.part_number}</td>
                      <td>{p.name}</td>
                      <td>
                        {p.ros.map((ro, i) => {
                          const b = roToBuild.get(ro.toUpperCase())
                          return <span key={ro}>{i > 0 && ', '}{b ? <a href={`#/build/${b.id}/vehicle`}>{ro}</a> : ro}</span>
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
        </div>
      </section>
    </main>
  )
}

function JobRow({ b, total, onOpen, children }) {
  return (
    <div className="jobrow" role="link" tabIndex={0} onClick={onOpen} onKeyDown={(e) => { if (e.key === 'Enter') onOpen() }}>
      <div className="who">
        <strong>{b.customer?.name || 'Unnamed customer'}</strong>
        <span className="sub">{[vehicleLabel(b.vehicle) || 'No vehicle yet', b.ro && `RO ${b.ro}`].filter(Boolean).join(' · ')}</span>
      </div>
      <div className="row" style={{ gap: 8 }}>{children}</div>
      <span className="price">{money(total)}</span>
    </div>
  )
}

// The dashboard is the landing page, so a new build starts from here too.
function NewBuildButton() {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const start = async () => {
    setBusy(true); setErr('')
    try { const b = await saveBuild(newBuild()); go(`/build/${b.id}/vehicle`) } catch (e) { setErr(e.message); setBusy(false) }
  }
  return (
    <div className="stack" style={{ gap: 4, alignItems: 'flex-end' }}>
      <button type="button" className="btn primary new-build" disabled={busy} onClick={start}>{busy ? 'STARTING…' : '+ NEW BUILD'}</button>
      {err && <div className="error">Couldn't start a build: {err}</div>}
    </div>
  )
}
