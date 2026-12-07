// Tiny localStorage wrapper. Storage can be missing or full (private mode, old phones),
// so every call is guarded and the app keeps working without it.
const PREFIX = 'pp.'

export function load(key, fallback) {
  try {
    const raw = window.localStorage.getItem(PREFIX + key)
    return raw == null ? fallback : JSON.parse(raw)
  } catch {
    return fallback
  }
}

export function save(key, value) {
  try {
    if (value === undefined || value === null) window.localStorage.removeItem(PREFIX + key)
    else window.localStorage.setItem(PREFIX + key, JSON.stringify(value))
  } catch {
    /* storage unavailable: state just won't survive a reload */
  }
}
