import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import './picker.css'
import { cachedCatalog, loadCatalog } from './lib/api'
import { load, save } from './lib/store'
import Start from './screens/Start'
import Picker from './screens/Picker'
import Drawer from './screens/Drawer'
import Voice from './screens/Voice'
import Review from './screens/Review'
import Sent from './screens/Sent'
import { askMyName, displayName } from '../lib/dbCloud'

const EMPTY_DRAFT = { ro: '', lines: [], note: '' }

// The tech-facing Parts Picker. Sign-in is Build Visualizer's: whoever is signed in is the
// default tech, and a shared shop tablet can switch to any name on the shop's list.
export default function PickerApp({ user, onSignOut, inApp = false }) {
  const me = displayName(user)
  const emailName = user?.email?.split('@')[0] || ''
  const [catalog, setCatalog] = useState(cachedCatalog)
  const [catalogError, setCatalogError] = useState(null)
  // A phone that remembered the email-name from before you set your real name switches to the real one.
  const [tech, setTech] = useState(() => { const t = load('tech', ''); return !t || (t === emailName && me !== emailName) ? me : t })
  const [draft, setDraft] = useState(() => ({ ...EMPTY_DRAFT, ...load('draft', {}) }))
  const [recents, setRecents] = useState(() => load('recents', []))
  const [screen, setScreen] = useState('start')
  const [drawer, setDrawer] = useState(null)
  const [sent, setSent] = useState(null)

  useEffect(() => {
    loadCatalog().then(setCatalog).catch(() => setCatalogError('Could not load the parts list.'))
  }, [])

  useEffect(() => save('tech', tech), [tech])
  // Renamed yourself while signed in: if the picker had your old name (or email) picked, follow the new one.
  const prevMe = useRef(me)
  useEffect(() => {
    const old = prevMe.current
    prevMe.current = me
    if (me && old !== me) setTech((t) => (!t || t === old || t === emailName ? me : t))
  }, [me, emailName])
  useEffect(() => save('draft', draft), [draft])
  useEffect(() => save('recents', recents), [recents])

  const partsById = useMemo(() => Object.fromEntries((catalog?.parts || []).map((p) => [p.part_number, p])), [catalog])
  const kitsById = useMemo(() => Object.fromEntries((catalog?.kits || []).map((k) => [k.id, k])), [catalog])

  const qtyOf = useCallback((pn) => draft.lines.find((l) => l.part_number === pn)?.qty || 0, [draft.lines])

  const bumpRecent = useCallback((pn) => {
    setRecents((r) => [pn, ...r.filter((x) => x !== pn)].slice(0, 8))
  }, [])

  const setQty = useCallback((pn, qty) => {
    setDraft((d) => {
      const others = d.lines.filter((l) => l.part_number !== pn)
      if (qty <= 0) return { ...d, lines: others }
      const exists = d.lines.some((l) => l.part_number === pn)
      return { ...d, lines: exists ? d.lines.map((l) => (l.part_number === pn ? { ...l, qty } : l)) : [...d.lines, { part_number: pn, qty }] }
    })
    if (qty > 0) bumpRecent(pn)
  }, [bumpRecent])

  const addPart = useCallback((pn, n) => {
    setDraft((d) => {
      const line = d.lines.find((l) => l.part_number === pn)
      return { ...d, lines: line ? d.lines.map((l) => (l === line ? { ...l, qty: l.qty + n } : l)) : [...d.lines, { part_number: pn, qty: n }] }
    })
    bumpRecent(pn)
  }, [bumpRecent])

  const addKit = useCallback((kitId, sets = 1) => {
    const kit = kitsById[kitId]
    if (!kit) return
    for (const it of kit.items) addPart(it.part_number, it.qty * sets)
  }, [kitsById, addPart])

  return <div className={`pp${inApp ? ' in-app' : ''}`}>{screenFor()}</div>

  function screenFor() {
  if (!catalog) {
    return (
      <main className="screen" style={{ justifyContent: 'center', textAlign: 'center' }}>
        <img src="/logo.png" alt="3D Offroad" width="120" height="120" style={{ margin: '0 auto' }} />
        <div className={catalogError ? 'error' : 'sub'}>{catalogError || 'Loading parts…'}</div>
      </main>
    )
  }

  const common = { catalog, partsById, ro: draft.ro, tech, lines: draft.lines, qtyOf, setQty }

  if (sent) {
    return <Sent result={sent} onNext={() => { setSent(null); setScreen('start') }} />
  }

  if (screen === 'start') {
    return (
      <Start user={user} me={me} onName={() => askMyName(user?.name).catch((e) => window.alert(e.message))} tech={tech} ro={draft.ro} onSignOut={onSignOut}
        onTech={setTech}
        onRo={(ro) => setDraft((d) => ({ ...d, ro }))}
        onStart={() => setScreen('picker')} />
    )
  }

  switch (screen) {
    case 'drawer':
      return <Drawer {...common} drawer={drawer} addKit={addKit} onBack={() => setScreen('picker')} onReview={() => setScreen('review')} />
    case 'voice':
      return (
        <Voice catalog={catalog} ro={draft.ro} onClose={() => setScreen('picker')}
          onAdd={(items) => {
            for (const it of items) {
              if (it.type === 'kit') addKit(it.id, it.qty)
              else addPart(it.id, it.qty)
            }
            setScreen('picker')
          }} />
      )
    case 'review':
      return (
        <Review {...common} note={draft.note}
          setNote={(note) => setDraft((d) => ({ ...d, note }))}
          onBack={() => setScreen('picker')}
          onSent={(res) => { setDraft(EMPTY_DRAFT); setSent(res) }} />
      )
    default:
      return (
        <Picker {...common} recents={recents} addPart={addPart}
          onDrawer={(d) => { setDrawer(d); setScreen('drawer') }}
          onVoice={() => setScreen('voice')}
          onReview={() => setScreen('review')}
          onExit={() => setScreen('start')} />
      )
  }
  }
}
