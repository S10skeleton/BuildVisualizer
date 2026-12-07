import { createContext, useContext, useEffect, useState } from 'react'
import BuildsList from './screens/BuildsList'
import BuildEditor from './screens/BuildEditor'
import Catalog from './screens/Catalog'
import Settings from './screens/Settings'
import Staff from './screens/Staff'
import { AuthGate } from './screens/Auth'
import { cloud, supabase } from './lib/supabase'

const UserContext = createContext(null)
// null in demo mode; otherwise { user_id, email, name, role }
export const useUser = () => useContext(UserContext)
export const canAdmin = (user) => !cloud || user?.role === 'admin'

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

  let screen
  if (section === 'build' && parts[1]) screen = <BuildEditor key={parts[1]} id={parts[1]} step={parts[2] || 'vehicle'} />
  else if (section === 'catalog') screen = <Catalog />
  else if (section === 'settings') screen = <Settings />
  else if (section === 'staff' && cloud && admin) screen = <Staff />
  else screen = <BuildsList />

  const tab = section === 'build' ? 'builds' : section
  return (
    <UserContext.Provider value={user}>
      <header className="topnav">
        <a href="#/"><img src="/logo.png" alt="3D Offroad" /></a>
        <span className="brand">BUILD VISUALIZER</span>
        <nav>
          <a href="#/" className={tab === 'builds' ? 'on' : ''}>Builds</a>
          <a href="#/catalog" className={tab === 'catalog' ? 'on' : ''}>Catalog</a>
          <a href="#/settings" className={tab === 'settings' ? 'on' : ''}>Settings</a>
          {cloud && admin && <a href="#/staff" className={tab === 'staff' ? 'on' : ''}>Staff</a>}
        </nav>
        {cloud && user && (
          <div className="row" style={{ gap: 8 }}>
            <span className="sub" title={user.email}>{user.name || user.email}{user.role === 'admin' ? ' · admin' : ''}</span>
            <button type="button" className="btn small ghost" onClick={() => supabase.auth.signOut()}>Sign out</button>
          </div>
        )}
      </header>
      {screen}
    </UserContext.Provider>
  )
}

export default function App() {
  if (!cloud) return <Main user={null} />
  return <AuthGate>{(user) => <Main user={user} />}</AuthGate>
}
