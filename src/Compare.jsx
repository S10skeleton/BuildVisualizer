// Before/after view: one picture with a drag slider, or the two side by side.
import { useState } from 'react'
import './compare.css'

export default function Compare({ before, after, beforeLabel = 'Before', afterLabel = 'After', initial = 'slider', onEnlarge, mark }) {
  const [mode, setMode] = useState(initial)
  const [pos, setPos] = useState(50)
  if (!before || !after) return null
  return (
    <div className="cmp">
      <div className="cmp-modes" role="group" aria-label="Compare view">
        <button type="button" className={mode === 'slider' ? 'on' : ''} onClick={() => setMode('slider')}>Slider</button>
        <button type="button" className={mode === 'side' ? 'on' : ''} onClick={() => setMode('side')}>Side by side</button>
        {onEnlarge && <button type="button" onClick={() => onEnlarge(after)}>Enlarge</button>}
      </div>
      {mode === 'slider' ? (
        <div className="cmp-slider" style={{ '--pos': `${pos}%` }}>
          <img src={after} alt={afterLabel} draggable="false" />
          <img className="cmp-before" src={before} alt={beforeLabel} draggable="false" />
          <span className="cmp-line" aria-hidden="true"><span className="cmp-knob">‹ ›</span></span>
          <span className="cmp-tag left">{beforeLabel}</span>
          <span className="cmp-tag right">{afterLabel}</span>
          {mark && <span className="cmp-mark">{mark}</span>}
          <input type="range" min="0" max="100" step="0.5" value={pos} aria-label={`Drag to compare ${beforeLabel} and ${afterLabel}`}
            onChange={(e) => setPos(Number(e.target.value))} />
        </div>
      ) : (
        <div className="cmp-side">
          <figure><img src={before} alt={beforeLabel} /><figcaption>{beforeLabel}</figcaption></figure>
          <figure><img src={after} alt={afterLabel} />{mark && <span className="cmp-mark">{mark}</span>}<figcaption>{afterLabel}</figcaption></figure>
        </div>
      )}
    </div>
  )
}
