import { useEffect, useState } from 'react'
import { demoMode, getSettings, saveSettings } from '../lib/adminApi'
import { Field, PageHead, errorText } from './kit'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const splitEmails = (s) => s.split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean)

export default function SettingsPage() {
  const [s, setS] = useState(null)
  const [to, setTo] = useState('')
  const [cc, setCc] = useState('')
  const [from, setFrom] = useState('')
  const [emailMsg, setEmailMsg] = useState(null)
  const [emailErr, setEmailErr] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    getSettings().then((x) => {
      setS(x)
      setTo((x.advisor_emails || []).join(', '))
      setCc((x.cc_emails || []).join(', '))
      setFrom(x.from_email || '')
    }).catch((e) => setEmailErr(errorText(e)))
  }, [])

  async function saveEmails(e) {
    e.preventDefault()
    setEmailMsg(null)
    setEmailErr(null)
    const advisor_emails = splitEmails(to)
    const cc_emails = splitEmails(cc)
    const bad = [...advisor_emails, ...cc_emails].filter((x) => !EMAIL.test(x))
    if (!advisor_emails.length) return setEmailErr('Add at least one advisor email')
    if (bad.length) return setEmailErr(`Not an email: ${bad.join(', ')}`)
    const fromAddr = from.match(/<([^>]+)>/)?.[1] || from.trim()
    if (from.trim() && !EMAIL.test(fromAddr)) return setEmailErr('The "send from" address isn’t a valid email')
    setBusy(true)
    try {
      await saveSettings({ advisor_emails, cc_emails, from_email: from.trim() })
      setEmailMsg('Saved')
    } catch (err) {
      setEmailErr(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHead title="EMAIL" sub="Where techs' pick lists go. Until email is set up, lists still save to Send history." />
      <form className="section" style={{ maxWidth: 640 }} onSubmit={saveEmails}>
        <h2>WHERE LISTS GO</h2>
        {!s && !emailErr && <div className="sub">Loading…</div>}
        <Field label="Advisor email(s)" id="to" hint="Separate several with commas.">
          <input id="to" className="input" value={to} onChange={(e) => setTo(e.target.value)} placeholder="advisor@3doffroad.com" />
        </Field>
        <Field label="CC (optional)" id="cc" hint="Service manager, parts, whoever else wants a copy.">
          <input id="cc" className="input" value={cc} onChange={(e) => setCc(e.target.value)} />
        </Field>
        <Field label="Send from" id="from" hint='Must be on a domain verified in Resend, e.g. "Parts Picker <parts@3doffroad.com>".'>
          <input id="from" className="input" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        {demoMode && <div className="sub">Demo mode doesn't send email.</div>}
        <div className="sub">Sending also needs a Resend API key on the server (Netlify: RESEND_API_KEY).</div>
        {emailErr && <div className="error" role="alert">{emailErr}</div>}
        {emailMsg && <div className="okmsg">{emailMsg}</div>}
        <button type="submit" className="abtn primary" style={{ alignSelf: 'flex-start' }} disabled={busy}>Save emails</button>
      </form>

    </>
  )
}
