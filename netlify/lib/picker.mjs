// Server side of the Parts Picker: sending lists to the advisor and AI voice matching.
// Every call carries the signed-in user's Supabase token; the database checks it,
// so these functions never hold a service key.
import { SUPABASE_KEY, SUPABASE_URL } from '../../shared/config.js'

export const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

export function bearer(req) {
  const auth = req.headers.get('authorization') || ''
  return /^Bearer [\w.-]+$/.test(auth) ? auth : null
}

// PostgREST call as the signed-in user.
export async function rest(path, { auth, body, method = 'POST', cfg = { url: SUPABASE_URL, key: SUPABASE_KEY }, fetchImpl = fetch } = {}) {
  const res = await fetchImpl(`${cfg.url}/rest/v1/${path}`, {
    method,
    headers: { apikey: cfg.key, Authorization: auth, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await res.text()
  let data = null
  try { data = text ? JSON.parse(text) : null } catch { data = text }
  return { ok: res.ok, status: res.status, data }
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
}

const qtyText = (l) => (l.unit === 'each' ? `${l.qty}` : `${l.qty} ${l.unit}`)

export function buildEmail({ ro, tech, note, lines }) {
  const subject = `RO ${ro} – Parts used – ${tech}`
  const text = [
    `RO: ${ro}`, `Tech: ${tech}`, '',
    ...lines.map((l) => `${qtyText(l).padEnd(8)} ${l.part_number.padEnd(12)} ${l.description || l.name}`),
    ...(note ? ['', `Note: ${note}`] : []),
  ].join('\n')
  const cell = 'padding:6px 10px;border-bottom:1px solid #ddd'
  const head = 'text-align:left;padding:6px 10px;border-bottom:2px solid #FF6A13'
  const rows = lines.map((l) =>
    `<tr><td style="${cell};font-weight:700">${escapeHtml(qtyText(l))}</td>` +
    `<td style="${cell};font-family:monospace">${escapeHtml(l.part_number)}</td>` +
    `<td style="${cell}">${escapeHtml(l.description || l.name)}</td></tr>`).join('')
  const html =
    `<div style="font-family:Arial,sans-serif;font-size:14px;color:#111">` +
    `<h2 style="margin:0 0 4px">RO ${escapeHtml(ro)}: parts used</h2>` +
    `<div style="color:#555;margin-bottom:12px">Tech: ${escapeHtml(tech)}</div>` +
    `<table style="border-collapse:collapse"><thead><tr><th style="${head}">Qty</th><th style="${head}">Part #</th><th style="${head}">Description</th></tr></thead>` +
    `<tbody>${rows}</tbody></table>` +
    (note ? `<p style="margin-top:12px"><strong>Note:</strong> ${escapeHtml(note)}</p>` : '') +
    `</div>`
  return { subject, text, html }
}

// POST { ro, tech, note, lines: [{ part_number, qty }] }
// Saves the list (the database looks every part up itself), then emails it through Resend
// if the server has a key and Shop Parts → Email is filled in. Otherwise it stays in Send history.
export async function sendPickList(req, env = process.env, deps = {}) {
  if (req.method !== 'POST') return json(405, { error: 'POST only' })
  const auth = bearer(req)
  if (!auth) return json(401, { error: 'Sign in to send' })
  const body = await req.json().catch(() => null)
  const lines = Array.isArray(body?.lines) ? body.lines.map((l) => ({ part_number: String(l?.part_number ?? ''), qty: l?.qty })) : []

  const saved = await rest('rpc/bv_submit_pick_list', {
    auth, ...deps,
    body: { ro: String(body?.ro ?? ''), tech: String(body?.tech ?? ''), note: String(body?.note ?? ''), lines },
  })
  if (!saved.ok) {
    const msg = saved.data?.message || 'Could not save the list'
    return json(saved.status === 401 ? 401 : 400, { error: msg })
  }
  const { id, lines: snapshot, to = [], cc = [], from } = saved.data
  const mark = (status, emailId = null, error = null) =>
    rest('rpc/bv_mark_pick_list', { auth, ...deps, body: { list_id: id, new_status: status, new_email_id: emailId, new_error: error } })

  if (!env.RESEND_API_KEY || !to.length || !from) {
    await mark('saved', null, !env.RESEND_API_KEY ? 'Email not set up on the server' : 'No advisor email or "send from" address in Shop Parts → Email')
    return json(200, { id, status: 'saved', notice: 'Saved to Send history. Email isn’t set up yet, so the advisor sees it there.' })
  }

  const { subject, text, html } = buildEmail({ ro: body.ro.trim(), tech: body.tech.trim(), note: String(body.note || '').trim(), lines: snapshot })
  const fetchImpl = deps.fetchImpl || fetch
  let res
  try {
    res = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to, cc: cc.length ? cc : undefined, subject, html, text }),
    })
  } catch (e) {
    // We can't tell whether the email went out, so don't invite a blind resend.
    await mark('failed', null, `Email service unreachable: ${e?.message || e}`.slice(0, 500))
    return json(502, { error: 'The list is saved, but the email service didn’t answer. Check Send history before sending it again.', id })
  }
  const out = await res.json().catch(() => ({}))
  if (!res.ok) {
    await mark('failed', null, JSON.stringify(out).slice(0, 500))
    return json(502, { error: 'The list is saved, but the email failed. An admin can see why in Send history.', id })
  }
  await mark('sent', out.id ?? null, null)
  return json(200, { id, status: 'sent', sent_to: to.join(', ') })
}
