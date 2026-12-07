import { activePasses, partsForPass } from '../../shared/pipeline'
import { canon } from './media'

// Cheap fingerprint of an image string, to notice when a pass's input changed.
export function keyOf(raw) {
  const s = canon(raw)
  if (!s) return ''
  let h = 5381
  const step = Math.max(1, Math.floor(s.length / 4000))
  for (let i = 0; i < s.length; i += step) h = ((h << 5) + h + s.charCodeAt(i)) | 0
  return `${s.length}:${(h >>> 0).toString(36)}`
}

export const partsKey = (parts) => parts.map((p) => p.id).sort().join(',')

// What a pass's result depends on besides its base image. The stance pass also depends on the
// tire marked for scale, so re-marking makes it out of date.
export function passKey(parts, passId, mark) {
  const k = partsKey(parts)
  if (passId !== 'stance' || !mark) return k
  return `${k}|${[mark.x, mark.top, mark.bottom].map((n) => Math.round(n * 1000)).join(',')}`
}

/**
 * Work out where one angle stands: each pass's base image, whether its saved result is
 * still valid for the current parts and earlier picks, and the final image if all passes are done.
 */
export function angleState(build, angle, renderParts, runningIds = new Set()) {
  const photo = build.photos?.[angle]
  if (!photo) return null
  const saved = build.renders?.[angle] || {}
  let base = photo.dataUrl
  let blocked = false
  const passes = activePasses(renderParts, angle).map((pass) => {
    const parts = partsForPass(renderParts, pass.id, angle)
    const st = saved.passes?.[pass.id]
    const running = runningIds.has(`${angle}:${pass.id}`)
    const stale = !!st && !running && st.status === 'done' && (st.baseKey !== keyOf(base) || st.partsKey !== passKey(parts, pass.id, photo.tireMark))
    const interrupted = st?.status === 'running' && !running
    const done = st?.status === 'done' && !stale && st.variants?.length > 0
    const entry = { pass, parts, st, base, running, stale, interrupted, done, blocked }
    if (done) base = st.variants[Math.min(st.picked ?? 0, st.variants.length - 1)].url
    else blocked = true
    return entry
  })
  const final = passes.length && passes.every((p) => p.done) ? base : null
  const approved = !!final && saved.approvedKey === keyOf(final)
  return { photo, passes, final, approved }
}
