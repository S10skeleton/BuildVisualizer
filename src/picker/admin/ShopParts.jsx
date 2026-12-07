import { useCallback, useEffect, useState } from 'react'
import '../picker.css'
import './admin.css'
import { getCatalog } from '../lib/adminApi'
import { errorText } from './kit'
import PartsPage from './PartsPage'
import KitsPage from './KitsPage'
import DrawersPage from './DrawersPage'
import TechsPage from './TechsPage'
import SettingsPage from './SettingsPage'
import HistoryPage from './HistoryPage'

// Shop hardware admin inside Build Visualizer (#/shop-parts/<page>).
// Advisors see Send history; admins also manage the hardware list and where lists go.
const PAGES = [
  ['history', 'Send history', false],
  ['parts', 'Parts', true],
  ['sets', 'Sets', true],
  ['drawers', 'Drawers', true],
  ['techs', 'Tech names', true],
  ['email', 'Email', true],
]

export default function ShopParts({ page, admin }) {
  const pages = PAGES.filter(([, , adminOnly]) => admin || !adminOnly)
  const current = pages.some(([k]) => k === page) ? page : pages[0][0]
  const [catalog, setCatalog] = useState(null)
  const [loadError, setLoadError] = useState(null)
  const needsCatalog = ['parts', 'sets', 'drawers'].includes(current)

  const reload = useCallback(async () => {
    try {
      setCatalog(await getCatalog())
      setLoadError(null)
    } catch (e) {
      setLoadError(errorText(e))
    }
  }, [])

  useEffect(() => {
    if (needsCatalog && !catalog) reload()
  }, [needsCatalog, catalog, reload])

  const props = { catalog, reload }
  return (
    <div className="pp pp-admin">
      <div className="pp-admin-head">
        <a className="abtn primary" href="#/picker">Open Parts Picker</a>
        <nav className="pp-tabs" aria-label="Shop parts sections">
          {pages.map(([key, label]) => (
            <a key={key} href={`#/shop-parts/${key}`} className={current === key ? 'on' : ''} aria-current={current === key ? 'page' : undefined}>{label}</a>
          ))}
        </nav>
      </div>
      <main className="admin-main">
        {needsCatalog && loadError && <div className="error" role="alert">{loadError}</div>}
        {needsCatalog && !catalog && !loadError && <div className="sub">Loading parts…</div>}
        {catalog && current === 'parts' && <PartsPage {...props} />}
        {catalog && current === 'sets' && <KitsPage {...props} />}
        {catalog && current === 'drawers' && <DrawersPage {...props} />}
        {current === 'techs' && <TechsPage />}
        {current === 'history' && <HistoryPage />}
        {current === 'email' && <SettingsPage />}
      </main>
    </div>
  )
}
