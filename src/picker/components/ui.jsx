import { swatch } from '../lib/colors'

const PATHS = {
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></>,
  back: <path d="M15 5l-7 7 7 7" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="M5 12l5 5L20 7" />,
  send: <path d="M3 11l18-8-8 18-2-8-8-2z" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
}

export function Icon({ name, size = 22, color = 'currentColor', width = 2.2 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={width}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  )
}

// A clean, consistent stand-in until real photos are added in Admin.
export function PartThumb({ part }) {
  if (part?.image_url) {
    return <span className="thumb"><img src={part.image_url} alt="" loading="lazy" /></span>
  }
  const c = swatch(part?.color)
  const ring = part?.color === 'black' ? '#5A5C61' : c
  return (
    <span className="thumb" aria-hidden="true">
      <svg width="44" height="44" viewBox="0 0 44 44">
        <rect x="9" y="16" width="26" height="12" rx="4" fill={c} stroke={ring} strokeWidth="1.5" />
        <rect x="17" y="14" width="10" height="16" rx="2" fill="none" stroke="#0E0E0F" strokeOpacity="0.35" strokeWidth="2" />
      </svg>
    </span>
  )
}

export function Stepper({ qty, unit, onChange, label }) {
  const showUnit = unit && unit !== 'each'
  return (
    <div className="stepper">
      <button type="button" className="minus" aria-label={`One less ${label}`} onClick={() => onChange(qty - 1)}>−</button>
      <span className="qty" aria-live="polite">
        {qty}
        {showUnit && <small>{unit}</small>}
      </span>
      <button type="button" className="plus" aria-label={`One more ${label}`} onClick={() => onChange(qty + 1)}>+</button>
    </div>
  )
}

export function TopBar({ title, sub, onBack, right }) {
  return (
    <div className="row">
      {onBack && (
        <button type="button" className="icon-btn" aria-label="Back" onClick={onBack}>
          <Icon name="back" />
        </button>
      )}
      <div style={{ flex: 1, minWidth: 0 }}>
        <h1 className="title">{title}</h1>
        {sub && <div className="sub">{sub}</div>}
      </div>
      {right}
    </div>
  )
}

export function CartBar({ count, onReview }) {
  return (
    <div style={{ position: 'sticky', bottom: 'calc(12px + env(safe-area-inset-bottom))' }}>
      <button type="button" className="btn-primary split" style={{ width: '100%' }} disabled={!count} onClick={onReview}>
        <span>{count ? `${count} ${count === 1 ? 'LINE' : 'LINES'} ON RO` : 'NOTHING PICKED YET'}</span>
        <span>REVIEW →</span>
      </button>
    </div>
  )
}
