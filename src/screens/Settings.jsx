import { useEffect, useState } from 'react'
import { GEMINI_MODELS, MODELS, PROVIDERS, getGeminiModel } from '../../shared/models'
import { cloud, getSettings, saveSettings } from '../lib/db'
import { canAdmin, useUser } from '../App'
import { Field } from '../ui'
import { fileToLogo } from '../lib/image'

export default function Settings() {
  const [s, setS] = useState(null)
  const [saved, setSaved] = useState(false)
  const [err, setErr] = useState('')
  const admin = canAdmin(useUser())
  useEffect(() => { getSettings().then(setS) }, [])
  if (!s) return <main className="page"><div className="spinner" /></main>

  const set = (k, v) => { setS((x) => ({ ...x, [k]: v })); setSaved(false) }
  const save = async () => {
    setErr('')
    try { await saveSettings(s); setSaved(true) } catch (e) { setErr(e.message) }
  }
  const model = MODELS.find((m) => m.id === s.modelId) || MODELS[0]
  const gem = getGeminiModel(s.geminiModel)
  const provider = s.provider || 'auto'
  const showGemini = provider !== 'fal'
  const showFal = provider !== 'gemini'

  return (
    <main className="page">
      <div className="row spread">
        <h1 className="h1">Settings</h1>
        <div className="row">{saved && <span className="tag ok">Saved</span>}{admin && <button type="button" className="btn primary" onClick={save}>SAVE</button>}</div>
      </div>
      {err && <div className="error">{err}</div>}
      {!admin && <div className="sub">Only admins can change settings.</div>}
      <fieldset disabled={!admin} style={{ border: 0, padding: 0, margin: 0 }}>
      <div className="grid2">
        <section className="card stack">
          <h2 className="h2">Rendering</h2>
          <Field label="Render service">
            <select className="input" value={provider} onChange={(e) => set('provider', e.target.value)}>
              {PROVIDERS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </Field>
          <div className="sub">Google needs <code>GEMINI_API_KEY</code> in Netlify; fal.ai needs <code>FAL_KEY</code>.</div>
          {showGemini && (
            <>
              <Field label="Google model">
                <select className="input" value={gem.id} onChange={(e) => set('geminiModel', e.target.value)}>
                  {GEMINI_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                </select>
              </Field>
              <div className="sub">{gem.note}</div>
            </>
          )}
          {showFal && (
            <>
              <Field label={provider === 'auto' ? 'fal.ai model (used when there’s no Google key)' : 'fal.ai model'}>
                <select className="input" value={s.modelId} onChange={(e) => set('modelId', e.target.value)}>
                  {MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                </select>
              </Field>
              <div className="sub">{model.note}</div>
            </>
          )}
          <Field label="Versions per pass (more = more choice, more cost)">
            <select className="input" value={s.variants} onChange={(e) => set('variants', Number(e.target.value))}>
              <option value={1}>1</option><option value={2}>2</option><option value={3}>3</option>
            </select>
          </Field>
          {!cloud && (
            <Field label="Shop passcode (must match APP_PASSCODE in Netlify)">
              <input className="input" type="password" autoComplete="off" value={s.passcode} onChange={(e) => set('passcode', e.target.value)} />
            </Field>
          )}
          <details>
            <summary className="sub" style={{ cursor: 'pointer' }}>Advanced: model ids</summary>
            <div className="stack" style={{ marginTop: 10 }}>
              {showGemini && <>
                <div className="sub">Only change this if Google renames the model. Default: <code>{gem.id}</code></div>
                <input className="input" placeholder={gem.id} value={s.geminiModelOverride || ''}
                  onChange={(e) => set('geminiModelOverride', e.target.value.trim())} />
              </>}
              {showFal && <>
                <div className="sub">Only change this if fal.ai renames the model. Default: <code>{model.endpoint}</code></div>
                <input className="input" placeholder={model.endpoint} value={s.endpointOverrides?.[model.id] || ''}
                  onChange={(e) => set('endpointOverrides', { ...s.endpointOverrides, [model.id]: e.target.value.trim() })} />
              </>}
            </div>
          </details>
        </section>
        <section className="card stack">
          <h2 className="h2">Pricing</h2>
          <Field label="Shop labor rate ($/hr)"><input className="input" inputMode="decimal" value={s.laborRate} onChange={(e) => set('laborRate', Number(e.target.value) || 0)} /></Field>
          <Field label="Sales tax %"><input className="input" inputMode="decimal" value={s.taxRate} onChange={(e) => set('taxRate', Number(e.target.value) || 0)} /></Field>
          <label className="row sub" style={{ gap: 6 }}><input type="checkbox" checked={s.taxParts} onChange={(e) => set('taxParts', e.target.checked)} /> Tax parts only (untick to tax labor too)</label>
        </section>
        <section className="card stack">
          <h2 className="h2">Printout</h2>
          <div className="sub">These print on every quote.</div>
          <LogoField s={s} set={set} />
          <Field label="Shop name"><input className="input" value={s.shopName} onChange={(e) => set('shopName', e.target.value)} /></Field>
          <Field label="Address"><input className="input" value={s.shopAddress} onChange={(e) => set('shopAddress', e.target.value)} /></Field>
          <div className="grid2" style={{ gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <Field label="Phone"><input className="input" value={s.shopPhone} onChange={(e) => set('shopPhone', e.target.value)} /></Field>
            <Field label="Email"><input className="input" value={s.shopEmail} onChange={(e) => set('shopEmail', e.target.value)} /></Field>
          </div>
          <Field label="Website"><input className="input" value={s.shopWebsite} onChange={(e) => set('shopWebsite', e.target.value)} placeholder="3doffroad.com" /></Field>
          <Field label="Fine print"><textarea className="input" value={s.disclaimer} onChange={(e) => set('disclaimer', e.target.value)} /></Field>
          <Field label="Terms & conditions (printed under the totals)">
            <textarea className="input" style={{ height: 160 }} value={s.terms} onChange={(e) => set('terms', e.target.value)}
              placeholder="Deposit, warranty, cancellation, storage fees…" />
          </Field>
          <label className="row sub" style={{ gap: 6 }}><input type="checkbox" checked={s.signature !== false} onChange={(e) => set('signature', e.target.checked)} /> Print a customer signature and date line</label>
        </section>
      </div>
      </fieldset>
    </main>
  )
}

function LogoField({ s, set }) {
  const [err, setErr] = useState('')
  const pick = async (file) => {
    if (!file) return
    setErr('')
    try { set('logo', await fileToLogo(file)) } catch { setErr("Couldn't read that image. Use a PNG or JPG.") }
  }
  return (
    <div className="stack" style={{ gap: 8 }}>
      <span className="label">Logo</span>
      <div className="row">
        <span style={{ background: s.logoDark || !s.logo ? '#111' : '#fff', borderRadius: 8, padding: 6, display: 'inline-flex' }}>
          <img src={s.logo || '/logo.png'} alt="Quote logo" style={{ height: 56, maxWidth: 180, objectFit: 'contain' }} />
        </span>
        <label className="btn small" style={{ cursor: 'pointer' }}>
          {s.logo ? 'Replace' : 'Upload logo'}
          <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
        </label>
        {s.logo && <button type="button" className="btn small ghost" onClick={() => set('logo', '')}>Use default</button>}
      </div>
      {s.logo && <label className="row sub" style={{ gap: 6 }}><input type="checkbox" checked={!!s.logoDark} onChange={(e) => set('logoDark', e.target.checked)} /> Light-colored logo: print it on a dark plate</label>}
      {err && <div className="error">{err}</div>}
    </div>
  )
}
