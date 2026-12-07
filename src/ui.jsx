export function Thumb({ src, label, size }) {
  const style = size ? { width: size, height: size } : undefined
  if (src) return <span className="thumb" style={style}><img src={src} alt="" loading="lazy" /></span>
  return <span className="thumb empty" style={style} aria-hidden="true">{(label || '').slice(0, 3).toUpperCase()}</span>
}

export function Qty({ value, onChange, label }) {
  return (
    <span className="qty">
      <button type="button" aria-label={`One less ${label}`} onClick={() => onChange(value - 1)}>−</button>
      <span aria-live="polite">{value}</span>
      <button type="button" className="plus" aria-label={`One more ${label}`} onClick={() => onChange(value + 1)}>+</button>
    </span>
  )
}

export function Field({ label, children }) {
  return <label className="field"><span>{label}</span>{children}</label>
}

export function CameraIcon() {
  return (
    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="4" />
    </svg>
  )
}
