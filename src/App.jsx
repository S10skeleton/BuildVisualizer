import { useEffect, useState } from 'react'
import BuildsList from './screens/BuildsList'
import BuildEditor from './screens/BuildEditor'
import Catalog from './screens/Catalog'
import Settings from './screens/Settings'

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

export default function App() {
  const hash = useHash()
  const parts = hash.split('/').filter(Boolean)
  const section = parts[0] || 'builds'

  let screen
  if (section === 'build' && parts[1]) screen = <BuildEditor key={parts[1]} id={parts[1]} step={parts[2] || 'vehicle'} />
  else if (section === 'catalog') screen = <Catalog />
  else if (section === 'settings') screen = <Settings />
  else screen = <BuildsList />

  const tab = section === 'build' ? 'builds' : section
  return (
    <>
      <header className="topnav">
        <a href="#/"><img src="/logo.png" alt="3D Offroad" /></a>
        <span className="brand">BUILD VISUALIZER</span>
        <nav>
          <a href="#/" className={tab === 'builds' ? 'on' : ''}>Builds</a>
          <a href="#/catalog" className={tab === 'catalog' ? 'on' : ''}>Catalog</a>
          <a href="#/settings" className={tab === 'settings' ? 'on' : ''}>Settings</a>
        </nav>
      </header>
      {screen}
    </>
  )
}
