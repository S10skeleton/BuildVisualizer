import { Suspense, createContext, lazy, useContext, useEffect, useState } from 'react'
import BuildsList from './screens/BuildsList'
import BuildEditor from './screens/BuildEditor'
import Catalog from './screens/Catalog'
import Dashboard from './screens/Dashboard'
import Settings from './screens/Settings'
import Staff from './screens/Staff'
import { AuthGate } from './screens/Auth'
import { cloud, supabase } from './lib/supabase'
import { askMyName, displayName } from './lib/dbCloud'

// The Parts Picker (tech app + shop hardware admin) loads only when opened.
const PickerApp = lazy(() => import('./picker/PickerApp'))
const ShopParts = lazy(() => import('./picker/admin/ShopParts'))

const UserContext = createContext(null)
// null in demo mode; otherwise { user_id, email, name, role }
export const useUser = () => useContext(UserContext)
export const canAdmin = (user) => !cloud || user?.role === 'admin'
// Techs only get the Parts Picker; advisors and admins get builds too.
export const canBuild = (user) => !cloud || user?.role === 'advisor' || user?.role === 'admin'

// Opening the site with no page picked lands on the dashboard.
if (!window.location.hash) window.history.replaceState(null, '', '#/dashboard')

function useHash() {
  const [hash, setHash] = useState(() => window.location.hash.slice(1) || '/')
  useEffect(() => {
    const on = () => setHash(window.location.hash.slice(1) || '/')
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return hash
}

export const go = (path) => { window.location.hash = path }

function Main({ user }) {
  const hash = useHash()
  const parts = hash.split('/').filter(Boolean)
  const section = parts[0] || 'builds'
  const admin = canAdmin(user)
  const signOut = cloud ? () => supabase.auth.signOut() : null

  // Techs: the picker, full screen, nothing else.
  if (!canBuild(user)) {
    return (
      <UserContext.Provider value={user}>
        <Suspense fallback={null}><PickerApp user={user} onSignOut={signOut} /></Suspense>
      </UserContext.Provider>
    )
  }

  let screen
  if (section === 'picker') screen = <Suspense fallback={null}><PickerApp user={user} inApp /></Suspense>
  else if (section === 'shop-parts') screen = <Suspense fallback={null}><ShopParts page={parts[1]} admin={admin} /></Suspense>
  else if (section === 'build' && parts[1]) screen = <BuildEditor key={parts[1]} id={parts[1]} step={parts[2] || 'vehicle'} />
  else if (section === 'dashboard') screen = <Dashboard />
  else if (section === 'catalog') screen = <Catalog />
  else if (section === 'settings') screen = <Settings />
  else if (section === 'staff' && cloud && admin) screen = <Staff />
  else screen = <BuildsList />

  const tab = section === 'build' ? 'builds' : section === 'picker' ? 'picker' : section
  return (
    <UserContext.Provider value={user}>
      <header className="topnav">
        <a href="#/dashboard"><img src="/logo.png" alt="3D Offroad" /></a>
        <span className="brand">BUILD VISUALIZER</span>
        <nav>
          <a href="#/dashboard" className={tab === 'dashboard' ? 'on' : ''}><span className="nl">Dashboard</span><span className="ns">Home</span></a>
          <a href="#/" className={tab === 'builds' ? 'on' : ''}>Builds</a>
          <a href="#/catalog" className={tab === 'catalog' ? 'on' : ''}>Catalog</a>
          <a href="#/shop-parts" className={tab === 'shop-parts' ? 'on' : ''}><span className="nl">Shop Parts</span><span className="ns">Shop</span></a>
          <a href="#/settings" className={tab === 'settings' ? 'on' : ''}>Settings</a>
          {cloud && admin && <a href="#/staff" className={tab === 'staff' ? 'on' : ''}>Staff</a>}
        </nav>
        <div className="row topnav-right" style={{ gap: 8 }}>
          <a href="#/picker" className={`btn small picker-shortcut${section === 'picker' ? ' on' : ''}`} title="Open the Parts Picker">Parts Picker</a>
          {cloud && user && <>
            <button type="button" className="linkbtn sub me-name" title={`${user.email} · click to change your name`}
              onClick={() => askMyName(user.name).catch((e) => window.alert(e.message))}>
              {user.name ? displayName(user) : 'Add your name'}{user.role === 'admin' ? ' · admin' : ''}
            </button>
            <button type="button" className="btn small ghost" onClick={signOut}>Sign out</button>
          </>}
        </div>
      </header>
      {screen}
    </UserContext.Provider>
  )
}

export default function App() {
  if (!cloud) return <Main user={null} />
  return <AuthGate>{(user) => <Main user={user} />}</AuthGate>
}
