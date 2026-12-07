import { useEffect, useState } from 'react'
import { cancelInvite, invite, listStaff, removeStaff, setMyName, setStaff } from '../lib/dbCloud'
import { useUser } from '../App'
import { Field } from '../ui'

export default function Staff() {
  const user = useUser()
  const [data, setData] = useState(null)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('advisor')
  const [err, setErr] = useState('')
  const load = () => listStaff().then(setData).catch((e) => setErr(e.message))
  useEffect(() => { load() }, [])

  const run = async (fn) => {
    setErr('')
    try { await fn(); await load() } catch (e) { setErr(e.message) }
  }
  const add = (e) => {
    e.preventDefault()
    if (!/^\S+@\S+\.\S+$/.test(email)) { setErr('Enter a full email address.'); return }
    run(async () => { await invite(email, role); setEmail('') })
  }

  return (
    <main className="page">
      <div>
        <h1 className="h1">Staff</h1>
        <div className="sub">Only people on this list can sign in. Techs get the Parts Picker only. Advisors also get builds, quotes and send history. Admins can edit the catalogs, settings and staff.</div>
      </div>
      {err && <div className="error">{err}</div>}
      <form className="card row" onSubmit={add} style={{ alignItems: 'flex-end' }}>
        <div className="grow"><Field label="Invite by email"><input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="advisor@shop.com" /></Field></div>
        <Field label="Role">
          <select className="input" value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="tech">Tech</option><option value="advisor">Advisor</option><option value="admin">Admin</option>
          </select>
        </Field>
        <button type="submit" className="btn primary">INVITE</button>
      </form>
      <div className="sub">After you invite someone, send them the site link. They choose "Create an account" with that same email.</div>
      {data && (
        <div className="list">
          {data.staff.map((s) => (
            <div key={s.user_id} className="part">
              <div className="info">
                <div className="name">{s.name || s.email}{s.user_id === user?.user_id ? ' (you)' : ''}</div>
                <div className="meta">{s.name ? s.email : 'No name yet: the Parts Picker shows the email instead'}</div>
              </div>
              <button type="button" className="btn small" onClick={() => {
                const name = window.prompt(`Name for ${s.email}:`, s.name || '')
                if (name == null || !name.trim()) return
                run(() => s.user_id === user?.user_id ? setMyName(name) : setStaff(s.user_id, { name: name.trim().slice(0, 60) }))
              }}>{s.name ? 'Rename' : 'Add name'}</button>
              <select className="input" style={{ width: 130 }} value={s.role} disabled={s.user_id === user?.user_id}
                onChange={(e) => run(() => setStaff(s.user_id, { role: e.target.value }))}>
                <option value="tech">Tech</option><option value="advisor">Advisor</option><option value="admin">Admin</option>
              </select>
              {s.user_id !== user?.user_id && (
                <button type="button" className="btn small ghost danger" onClick={() => window.confirm(`Remove ${s.email}? They lose access right away.`) && run(() => removeStaff(s.user_id))}>Remove</button>
              )}
            </div>
          ))}
          {data.invites.map((i) => (
            <div key={i.email} className="part">
              <div className="info">
                <div className="name">{i.email}</div>
                <div className="meta">Invited as {i.role} · hasn't signed up yet</div>
              </div>
              <span className="tag orange">Invited</span>
              <button type="button" className="btn small ghost danger" onClick={() => run(() => cancelInvite(i.email))}>Cancel</button>
            </div>
          ))}
        </div>
      )}
    </main>
  )
}
