import { checkBuild } from '../../shared/fitment'

export function buildIssues(build, lines) {
  return checkBuild({ vehicle: build.vehicle, parts: lines.filter((l) => !l.custom) })
}

const TAG = { error: ['err', 'Won\'t work'], warn: ['warn', 'Check'], info: ['orange', 'Tip'] }

// Fitment warnings for the advisor. Rules of thumb, never printed on the quote.
export default function FitmentCheck({ issues, compact }) {
  if (!issues.length) {
    return (
      <div className="card stack no-print" style={{ gap: 6 }}>
        <strong>Fitment check</strong>
        <div className="sub"><span className="tag ok">OK</span> No fitment problems found on this build.</div>
      </div>
    )
  }
  const counts = issues.reduce((m, i) => ({ ...m, [i.level]: (m[i.level] || 0) + 1 }), {})
  return (
    <div className="card stack no-print" style={{ gap: 8 }} aria-live="polite">
      <div className="row spread">
        <strong>Fitment check</strong>
        <span className="sub">{[counts.error && `${counts.error} won't work`, counts.warn && `${counts.warn} to check`, counts.info && `${counts.info} tips`].filter(Boolean).join(' · ')}</span>
      </div>
      {issues.slice(0, compact ? 3 : undefined).map((i, n) => (
        <div key={n} className="stack" style={{ gap: 2 }}>
          <div><span className={`tag ${TAG[i.level][0]}`}>{TAG[i.level][1]}</span> <strong>{i.title}</strong></div>
          <div className="sub">{i.detail}</div>
        </div>
      ))}
      {compact && issues.length > 3 && <div className="sub">…and {issues.length - 3} more on the Parts step.</div>}
      <div className="sub" style={{ fontSize: 12 }}>Rules of thumb only. Confirm fitment with the vendor before ordering.</div>
    </div>
  )
}
