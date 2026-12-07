import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { claimInvite, clearMe, me } from '../lib/dbCloud'
import { Field } from '../ui'

// Wraps the app: shows sign-in until there's a session, and a "no access" screen
// until the account is on the shop's staff list.
export function AuthGate({ children }) {
  const [state, setState] = useState({ loading: true, user: null, recovery: false })

  const refresh = async (recovery = false) => {
    clearMe()
    const u = await me().catch(() => null)
    setState({ loading: false, user: u, recovery })
  }

  useEffect(() => {
    refresh()
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setTimeout(() => refresh(true), 0)
      else if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') setTimeout(() => refresh(), 0)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  if (state.loading) return <Shell><div className="spinner" /></Shell>
  if (state.recovery) return <NewPassword onDone={() => refresh()} />
  if (!state.user) return <SignIn />
  if (!state.user.role) return <NoAccess user={state.user} onRetry={() => refresh()} />
  return children(state.user)
}

function Shell({ children }) {
  return (
    <main className="page" style={{ maxWidth: 440, minHeight: '100vh', justifyContent: 'center' }}>
      <img src="/logo.png" alt="3D Offroad" style={{ width: 120, alignSelf: 'center' }} />
      <h1 className="h1" style={{ textAlign: 'center' }}>3D OFFROAD SHOP</h1>
      <div className="sub" style={{ textAlign: 'center', marginTop: -8 }}>Build Visualizer · Parts Picker</div>
      {children}
    </main>
  )
}

function SignIn() {
  const [mode, setMode] = useState('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setErr(''); setMsg(''); setBusy(true)
    try {
      if (mode === 'in') {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
      } else if (mode === 'up') {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: window.location.origin } })
        if (error) throw error
        if (!data.session) setMsg('Check your email for a confirmation link, then come back and sign in.')
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin })
        if (error) throw error
        setMsg('If that email has an account, a reset link is on its way.')
      }
    } catch (e2) {
      setErr(e2.message === 'Invalid login credentials' ? 'Wrong email or password.' : e2.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell>
      <form className="card stack" onSubmit={submit}>
        <h2 className="h2">{mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create your account' : 'Reset password'}</h2>
        {mode === 'up' && <div className="sub">Use the email the shop invited. Accounts that weren't invited can't see anything.</div>}
        {mode === 'up' && <Field label="Your name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required /></Field>}
        <Field label="Email"><input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></Field>
        {mode !== 'reset' && (
          <Field label="Password"><input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === 'up' ? 'new-password' : 'current-password'} minLength={mode === 'up' ? 8 : undefined} required /></Field>
        )}
        {err && <div className="error">{err}</div>}
        {msg && <div className="banner">{msg}</div>}
        <button type="submit" className="btn primary" disabled={busy}>
          {busy ? '…' : mode === 'in' ? 'SIGN IN' : mode === 'up' ? 'CREATE ACCOUNT' : 'SEND RESET LINK'}
        </button>
        <div className="row spread">
          {mode !== 'in' ? <button type="button" className="btn ghost small" onClick={() => setMode('in')}>Back to sign in</button>
            : <button type="button" className="btn ghost small" onClick={() => setMode('up')}>Create an account</button>}
          {mode === 'in' && <button type="button" className="btn ghost small" onClick={() => setMode('reset')}>Forgot password?</button>}
        </div>
      </form>
    </Shell>
  )
}

function NewPassword({ onDone }) {
  const [password, setPassword] = useState('')
  const [err, setErr] = useState('')
  const save = async (e) => {
    e.preventDefault()
    const { error } = await supabase.auth.updateUser({ password })
    if (error) setErr(error.message)
    else onDone()
  }
  return (
    <Shell>
      <form className="card stack" onSubmit={save}>
        <h2 className="h2">Set a new password</h2>
        <Field label="New password"><input className="input" type="password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required /></Field>
        {err && <div className="error">{err}</div>}
        <button type="submit" className="btn primary">SAVE PASSWORD</button>
      </form>
    </Shell>
  )
}

function NoAccess({ user, onRetry }) {
  const [checking, setChecking] = useState(false)
  const [note, setNote] = useState('')
  const check = async () => {
    setChecking(true); setNote('')
    try {
      const r = await claimInvite()
      if (r === 'staff') onRetry()
      else setNote('Still no invite for this email.')
    } catch (e) {
      setNote(e.message)
    } finally {
      setChecking(false)
    }
  }
  return (
    <Shell>
      <div className="card stack">
        <h2 className="h2">Waiting for access</h2>
        <div>You're signed in as <strong>{user.email}</strong>, but this account isn't on the shop's staff list yet.</div>
        <div className="sub">Ask a shop admin to invite this exact email under Settings → Staff, then check again.</div>
        {note && <div className="error">{note}</div>}
        <button type="button" className="btn primary" onClick={check} disabled={checking}>CHECK AGAIN</button>
        <button type="button" className="btn ghost" onClick={() => supabase.auth.signOut()}>Sign out</button>
      </div>
    </Shell>
  )
}
