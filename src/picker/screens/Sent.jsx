import { Icon } from '../components/ui'

export default function Sent({ result, onNext }) {
  return (
    <main className="screen" style={{ justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}>
      <div style={{ width: 104, height: 104, borderRadius: 52, background: 'var(--orange)', display: 'grid', placeItems: 'center' }}>
        <Icon name="check" color="#111" size={56} width={3} />
      </div>
      <h1 className="title" style={{ fontSize: 34 }}>{result.saved ? 'SAVED' : 'SENT'}</h1>
      <div style={{ fontSize: 17 }}>
        RO #{result.ro} · {result.count} {result.count === 1 ? 'line' : 'lines'}
      </div>
      <div className="sub">{result.demo ? 'Demo mode: saved on this device.' : result.saved ? (result.notice || 'Saved to Send history. Email isn’t set up yet, so the advisor sees it there.') : `Emailed to ${result.sentTo}`}</div>
      <div className="spacer" style={{ flex: 'none', height: 24 }} />
      <button type="button" className="btn-primary" style={{ width: '100%' }} onClick={onNext}>NEXT RO</button>
    </main>
  )
}
