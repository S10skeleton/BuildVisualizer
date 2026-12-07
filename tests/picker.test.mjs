import test from 'node:test'
import assert from 'node:assert/strict'
import { buildEmail, sendPickList } from '../netlify/lib/picker.mjs'
import { matchVoice, toLines } from '../netlify/lib/pickerVoice.mjs'

const cfg = { url: 'https://sb.test', key: 'pk' }
const post = (body, headers = { authorization: 'Bearer a.b.c' }) =>
  new Request('https://x.test/f', { method: 'POST', headers, body: JSON.stringify(body) })
const ok = (data) => new Response(JSON.stringify(data), { status: 200 })
const snapshot = [{ part_number: 'HSC', name: 'Butt connector 12-10', description: 'TERMINAL BUTT 12-10', unit: 'each', qty: 3 }]

function fakeDb({ to = ['adv@shop.test'], from = 'Parts <parts@shop.test>', resend = ok({ id: 'em1' }) } = {}) {
  const calls = []
  const fetchImpl = async (url, init) => {
    const body = init.body ? JSON.parse(init.body) : null
    calls.push({ url, body, auth: init.headers.Authorization })
    if (url.endsWith('rpc/bv_submit_pick_list')) return ok({ id: 'L1', lines: snapshot, to, cc: [], from })
    if (url.endsWith('rpc/bv_mark_pick_list')) return new Response(null, { status: 204 })
    if (url.startsWith('https://api.resend.com')) return resend
    throw new Error(`unexpected ${url}`)
  }
  return { calls, deps: { cfg, fetchImpl } }
}

test('send: needs a sign-in', async () => {
  const res = await sendPickList(post({ ro: '1', tech: 'A', lines: [] }, {}), {}, fakeDb().deps)
  assert.equal(res.status, 401)
})

test('send: saves without emailing when Resend is not set up', async () => {
  const db = fakeDb()
  const res = await sendPickList(post({ ro: '4512', tech: 'Shane', note: '', lines: [{ part_number: 'HSC', qty: 3 }] }), {}, db.deps)
  assert.equal(res.status, 200)
  assert.equal((await res.json()).status, 'saved')
  assert.equal(db.calls[0].auth, 'Bearer a.b.c')
  assert.deepEqual(db.calls[0].body.lines, [{ part_number: 'HSC', qty: 3 }])
  assert.equal(db.calls[1].body.new_status, 'saved')
  assert.ok(!db.calls.some((c) => c.url.includes('resend')))
})

test('send: emails and marks sent', async () => {
  const db = fakeDb()
  const res = await sendPickList(post({ ro: '4512', tech: 'Shane', note: 'hi', lines: [{ part_number: 'HSC', qty: 3 }] }), { RESEND_API_KEY: 're_x' }, db.deps)
  const body = await res.json()
  assert.equal(body.status, 'sent')
  assert.equal(body.sent_to, 'adv@shop.test')
  const email = db.calls.find((c) => c.url.includes('resend')).body
  assert.deepEqual(email.to, ['adv@shop.test'])
  assert.match(email.subject, /RO 4512/)
  assert.equal(db.calls.at(-1).body.new_status, 'sent')
})

test('send: email failure is recorded', async () => {
  const db = fakeDb({ resend: new Response(JSON.stringify({ message: 'domain not verified' }), { status: 403 }) })
  const res = await sendPickList(post({ ro: '1', tech: 'A', lines: [{ part_number: 'HSC', qty: 1 }] }), { RESEND_API_KEY: 're_x' }, db.deps)
  assert.equal(res.status, 502)
  assert.equal(db.calls.at(-1).body.new_status, 'failed')
})

test('send: email service unreachable is recorded, not left pending', async () => {
  const db = fakeDb()
  const inner = db.deps.fetchImpl
  db.deps.fetchImpl = async (url, init) => { if (url.startsWith('https://api.resend.com')) throw new Error('timeout'); return inner(url, init) }
  const res = await sendPickList(post({ ro: '1', tech: 'A', lines: [{ part_number: 'HSC', qty: 1 }] }), { RESEND_API_KEY: 're_x' }, db.deps)
  assert.equal(res.status, 502)
  assert.match((await res.json()).error, /Send history/)
  assert.equal(db.calls.at(-1).body.new_status, 'failed')
})

test('send: database refusal passes its message through', async () => {
  const fetchImpl = async () => new Response(JSON.stringify({ message: 'unknown parts: NOPE' }), { status: 400 })
  const res = await sendPickList(post({ ro: '1', tech: 'A', lines: [{ part_number: 'NOPE', qty: 1 }] }), {}, { cfg, fetchImpl })
  assert.equal(res.status, 400)
  assert.equal((await res.json()).error, 'unknown parts: NOPE')
})

test('email escapes html', () => {
  const { html, text } = buildEmail({ ro: '1', tech: '<b>', note: '', lines: snapshot })
  assert.ok(html.includes('&lt;b&gt;'))
  assert.ok(text.includes('3        HSC'))
})

test('voice: drops ids not in the catalog', () => {
  const parts = [{ part_number: 'HSC', name: 'Butt 12-10', unit: 'each' }]
  const kits = [{ id: 'dt-2', name: 'DT 2-pin set' }]
  const lines = toLines([
    { heard: 'three yellow', id: 'HSC', qty: 3, unsure: false, alternatives: ['FAKE', 'dt-2'] },
    { heard: 'a thing', id: 'MADEUP', qty: 0, unsure: true, alternatives: [] },
  ], parts, kits)
  assert.equal(lines[0].match.id, 'HSC')
  assert.deepEqual(lines[0].alternatives.map((a) => a.id), ['dt-2'])
  assert.equal(lines[1].match, null)
  assert.equal(lines[1].qty, 1)
})

test('voice: no key means the app falls back to offline matching', async () => {
  const res = await matchVoice(post({ transcript: 'two blue butts' }), {})
  assert.equal(res.status, 503)
})

test('voice: asks the model with the catalog and returns matched lines', async () => {
  const fetchImpl = async (url) => url.includes('bv_hw_parts')
    ? ok([{ part_number: 'HSB', name: 'Butt 16-14', unit: 'each', drawer: 'Butt Connectors', keywords: 'blue' }])
    : ok([])
  let sent
  const anthropic = { beta: { messages: { create: async (p) => { sent = p; return { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ lines: [{ heard: 'two blue butts', id: 'HSB', qty: 2, unsure: false, alternatives: [] }] }) }] } } } } }
  const res = await matchVoice(post({ transcript: 'two blue butts' }), { ANTHROPIC_API_KEY: 'k' }, { cfg, fetchImpl, anthropic })
  const body = await res.json()
  assert.equal(body.lines[0].match.id, 'HSB')
  assert.equal(body.lines[0].qty, 2)
  assert.equal(sent.model, 'claude-opus-5-5')
  assert.equal(sent.output_config.format.type, 'json_schema')
  assert.ok(sent.system[1].text.includes('HSB | Butt 16-14'))
})
