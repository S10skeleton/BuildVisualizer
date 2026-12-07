// Simple outline of the shot each photo slot wants: a boxy 4x4 seen from that angle.
export default function AngleIcon({ angle, size = 120 }) {
  const common = { width: size, height: size * 0.6, viewBox: '0 0 200 120', fill: 'none', stroke: 'currentColor', strokeWidth: 4, strokeLinejoin: 'round', 'aria-hidden': true }
  if (angle === 'side') {
    return (
      <svg {...common}>
        <path d="M14 82 V58 L40 54 L58 24 H140 L150 54 H186 V82 Z" />
        <path d="M66 30 H98 V54 H54 Z M106 30 H134 L142 54 H106 Z" strokeWidth="3" />
        <circle cx="50" cy="86" r="18" fill="var(--bg, #111)" /><circle cx="152" cy="86" r="18" fill="var(--bg, #111)" />
        <line x1="4" y1="104" x2="196" y2="104" strokeWidth="2" strokeDasharray="6 6" />
      </svg>
    )
  }
  const front = angle === 'front34'
  // 3/4 view: a box drawn in perspective, the near face toward the camera.
  const g = (
    <>
      <path d="M20 80 V52 L34 48 L48 22 H118 L128 48 H150 V80 Z" />
      <path d="M150 80 V48 L184 40 V72 Z" />
      <path d="M128 48 L118 22 L150 18 L162 44 L184 40" strokeWidth="3" />
      {front
        ? <><path d="M156 52 H180 M156 60 H180 M156 68 H180" strokeWidth="2.5" /><circle cx="160" cy="46" r="0" /></>
        : <circle cx="168" cy="56" r="11" strokeWidth="3" />}
      <circle cx="46" cy="84" r="16" fill="var(--bg, #111)" /><circle cx="134" cy="84" r="16" fill="var(--bg, #111)" />
      <ellipse cx="176" cy="78" rx="7" ry="13" fill="var(--bg, #111)" />
      <line x1="4" y1="104" x2="196" y2="104" strokeWidth="2" strokeDasharray="6 6" />
    </>
  )
  return <svg {...common}>{front ? g : <g transform="translate(200 0) scale(-1 1)">{g}</g>}</svg>
}
