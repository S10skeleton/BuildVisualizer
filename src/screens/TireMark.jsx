// Tap the top and bottom of one tire on the photo. That gives the photo's scale, so the stance
// pass can ask for the real height change instead of a guess.
import { useState } from 'react'

export default function TireMark({ photo, stockTire, onSave, onClose }) {
  const [pts, setPts] = useState([])
  const tap = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    const p = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }
    setPts((cur) => (cur.length >= 2 ? [p] : [...cur, p]))
  }
  const done = pts.length === 2
  const save = () => {
    const [a, b] = pts
    onSave({ x: (a.x + b.x) / 2, top: Math.min(a.y, b.y), bottom: Math.max(a.y, b.y) })
  }
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="h2">Mark a tire for scale</div>
        <div className="sub">
          {pts.length === 0 && 'Tap the very top of one tire (the tread, not the fender).'}
          {pts.length === 1 && 'Now tap the very bottom of the same tire, where it meets the ground.'}
          {done && `Got it. That tire counts as about ${stockTire} inches tall (the factory size for this vehicle).`}
        </div>
        <div style={{ position: 'relative', cursor: 'crosshair' }} onClick={tap}>
          <img src={photo} alt="Customer photo" style={{ display: 'block', width: '100%', borderRadius: 8 }} draggable="false" />
          {pts.map((p, i) => (
            <span key={i} style={{ position: 'absolute', left: `${p.x * 100}%`, top: `${p.y * 100}%`, width: 14, height: 14, marginLeft: -7, marginTop: -7, borderRadius: '50%', background: '#ff6a13', border: '2px solid #fff', pointerEvents: 'none' }} />
          ))}
        </div>
        <div className="row">
          <button type="button" className="btn primary" disabled={!done} onClick={save}>SAVE</button>
          <button type="button" className="btn ghost" onClick={() => setPts([])}>Start over</button>
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  )
}
