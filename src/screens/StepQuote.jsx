import { ANGLES, vehicleLabel } from '../../shared/pipeline'
import { money } from '../lib/quote'
import { angleState } from '../lib/renderState'
import FitmentCheck, { buildIssues } from './FitmentCheck'
import ShareCard from './ShareCard'

export default function StepQuote({ build, lines, totals: t, settings, share, reloadShares, flush }) {
  const renderParts = lines.filter((l) => !l.custom)
  const approved = ANGLES.map((a) => ({ a, st: angleState(build, a.id, renderParts) }))
    .filter((x) => x.st?.approved)
  const hero = approved[0]
  const rest = approved.slice(1)
  const anyDemo = approved.some((x) => x.st.passes.some((p) => p.st?.variants?.some((v) => v.demo)))
  const quoteNo = build.id.slice(0, 6).toUpperCase()
  const date = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })

  const issues = buildIssues(build, lines).filter((i) => i.level !== 'info')
  return (
    <div className="stack">
      {issues.length > 0 && <FitmentCheck issues={issues} compact />}
      <div className="card row spread no-print">
        <div className="stack" style={{ gap: 4 }}>
          <strong>Printable quote</strong>
          <div className="sub">Print it, or choose "Save as PDF" in the print window. Only approved renders appear.</div>
          {approved.length === 0 && <div className="sub"><span className="tag warn">No approved renders</span> The quote will print with the parts list only.</div>}
          {anyDemo && <div className="sub"><span className="tag warn">Demo renders</span> These are placeholders, not real renders. Don't hand this one to a customer.</div>}
          {(!settings.shopAddress || !settings.terms) && <div className="sub"><span className="tag">Tip</span> Add the shop's logo, address and terms in Settings → Printout.</div>}
        </div>
        <button type="button" className="btn primary" onClick={() => window.print()}>PRINT / SAVE PDF</button>
      </div>

      <ShareCard build={build} lines={lines} totals={t} settings={settings} approved={approved} anyDemo={anyDemo}
        share={share} reloadShares={reloadShares} flush={flush} />

      <div className="quote-scroll">
      <article className="quote">
        <header className="qhead">
          <img src={settings.logo || '/logo.png'} alt={settings.shopName} className={settings.logo && !settings.logoDark ? 'plain' : ''} />
          <div>
            <h1 className="qtitle">BUILD QUOTE</h1>
            <div>{settings.shopName}{settings.shopAddress ? ` · ${settings.shopAddress}` : ''}</div>
            <div>{[settings.shopPhone, settings.shopEmail, settings.shopWebsite].filter(Boolean).join(' · ')}</div>
          </div>
          <div className="qmeta">
            <div><strong>Quote #{quoteNo}</strong></div>
            {build.ro && <div>RO {build.ro}</div>}
            <div>{date}</div>
            <div style={{ marginTop: 6 }}><strong>{build.customer.name || 'Customer'}</strong></div>
            {vehicleLabel(build.vehicle) && <div>{vehicleLabel(build.vehicle)}</div>}
            {build.vehicle.vin && <div>VIN {build.vehicle.vin}</div>}
            <div>{[build.customer.phone, build.customer.email].filter(Boolean).join(' · ')}</div>
          </div>
        </header>

        {hero && (
          <div className="ba">
            <figure><img src={hero.st.photo.dataUrl} alt="Vehicle today" /><figcaption>TODAY · {hero.a.label.toUpperCase()}</figcaption></figure>
            <figure><img src={hero.st.final} alt="Vehicle after the build" /><span className="mark">CONCEPT RENDERING</span><figcaption>YOUR BUILD · {hero.a.label.toUpperCase()}</figcaption></figure>
          </div>
        )}
        {rest.length > 0 && (
          <div className="ba" style={{ gridTemplateColumns: `repeat(${Math.max(2, rest.length)}, 1fr)` }}>
            {rest.map(({ a, st }) => (
              <figure key={a.id}><img src={st.final} alt={`${a.label} after the build`} /><span className="mark">CONCEPT RENDERING</span><figcaption>YOUR BUILD · {a.label.toUpperCase()}</figcaption></figure>
            ))}
          </div>
        )}

        <table>
          <thead>
            <tr><th style={{ width: 44 }}></th><th>Part</th><th>Part #</th><th className="num">Qty</th><th className="num">Each</th><th className="num">Amount</th></tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.id}>
                <td>{l.image ? <img className="qthumb" src={l.image} alt="" /> : null}</td>
                <td>{l.custom ? l.desc : <><strong>{l.brand}</strong> {l.name}</>}</td>
                <td>{l.custom ? 'Custom' : l.sku}</td>
                <td className="num">{l.qty}</td>
                <td className="num">{money(l.price)}</td>
                <td className="num">{money(l.price * l.qty)}</td>
              </tr>
            ))}
            <tr>
              <td></td>
              <td colSpan={2}><strong>Installation labor</strong> ({t.hours.toFixed(1)} hrs at {money(settings.laborRate)}/hr)</td>
              <td className="num"></td><td className="num"></td>
              <td className="num">{money(t.labor)}</td>
            </tr>
          </tbody>
        </table>

        <div className="qtotals">
          <span>Parts</span><span className="num">{money(t.parts)}</span>
          <span>Labor</span><span className="num">{money(t.labor)}</span>
          {t.tax > 0 && <><span>Tax ({settings.taxRate}%)</span><span className="num">{money(t.tax)}</span></>}
          <span className="g">Total</span><span className="g num">{money(t.total)}</span>
        </div>

        {build.notes && <p style={{ marginTop: 12 }}><strong>Notes:</strong> {build.notes}</p>}
        <p className="fine">{settings.disclaimer}</p>
        {settings.terms?.trim() && (
          <section className="terms"><h3>TERMS &amp; CONDITIONS</h3>{settings.terms.trim()}</section>
        )}
        {settings.signature !== false && (
          <div className="sign">
            <div>Customer approval (signature)</div>
            <div>Date</div>
          </div>
        )}
        <div className="qfoot">
          {[settings.shopName, settings.shopAddress, settings.shopPhone, settings.shopWebsite].filter(Boolean).join(' · ')}
        </div>
      </article>
      </div>
    </div>
  )
}
