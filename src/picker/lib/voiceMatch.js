// Offline voice matcher: turns what a tech said into catalog lines.
// "three yellow butt connectors and a two pin deutsch set" ->
//   [{ part HSC, qty 3 }, { kit dt-2, qty 1 }]
// Good enough for common phrasing; the AI matcher (supabase/functions/match-voice)
// handles the messy stuff once it is switched on.

const PHRASES = [
  [/\bone and three eighths?\b/g, '1-3/8'],
  [/\bone and a quarter\b/g, '1-1/4'],
  [/\bthree quarters?\b/g, '3/4'],
  [/\bthree eighths?\b/g, '3/8'],
  [/\bfive eighths?\b/g, '5/8'],
  [/\bthree sixteenths?\b/g, '3/16'],
  [/\bfive sixteenths?\b/g, '5/16'],
  [/\b(an? )?eighth\b/g, '1/8'],
  [/\b(a )?quarter( inch)?\b/g, '1/4'],
  [/\b(a )?half( inch)?\b/g, '1/2'],
  [/\b2 ?aught\b|\btwo aught\b|\b2\/0\b|\btwo zero\b/g, '2/0'],
  [/\bweather ?pack\b/g, 'weatherpack'],
  [/\bzip ?ties?\b/g, 'zip tie'],
  [/\bheat ?shrink\b/g, 'heatshrink'],
  [/\bwedge ?locks?\b/g, 'wedge'],
  [/\bdeutsche?\b|\bdoitch\b|\bdutch\b/g, 'deutsch'],
  [/\bbut\b/g, 'butt'],
  [/\bnumber (\d+)\b/g, '#$1'],
  [/"/g, ' in '],
  [/\binch(es)?\b/g, 'in'],
  [/\b(feet|foot)\b/g, 'ft'],
  [/\bamps?\b/g, 'a'],
]

const NUMBER_WORDS = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, hundred: 100,
  dozen: 12, couple: 2, few: 3, to: null, too: null,
}

const STOP = new Set(['of', 'the', 'some', 'and', 'add', 'i', 'used', 'use', 'put', 'please', 'with', 'for', 'on', 'it', 'them', 'those', 'these', 'pieces', 'piece', 'pcs', 'ft', 'in', 'connectors', 'connector', 'terminals', 'terminal', 'ga'])
const SPECIFIC = /^(\d|#)|\//

export function normalize(text) {
  let t = ` ${String(text).toLowerCase()} `
  for (const [re, rep] of PHRASES) t = t.replace(re, rep)
  // number words -> digits ("twenty two" -> 22)
  t = t.replace(/\b(twenty|thirty|forty|fifty|sixty) (one|two|three|four|five|six|seven|eight|nine)\b/g,
    (_, a, b) => String(NUMBER_WORDS[a] + NUMBER_WORDS[b]))
  t = t.replace(/\b[a-z]+\b/g, (w) => (NUMBER_WORDS[w] != null ? String(NUMBER_WORDS[w]) : w))
  // "12 10" or "12 to 10" -> gauge range
  t = t.replace(/\b(22|20|18|16|14|12) (?:to |too )?(18|16|14|12|10)\b/g, (m, a, b) => (Number(a) > Number(b) ? `${a}-${b}` : m))
  t = t.replace(/\b(\d+) ?(?:-| )?pins?\b/g, '$1pin')
  t = t.replace(/\b(\d+(?:\/\d+)?) ?(?:gauge|ga|awg)\b/g, '$1ga')
  t = t.replace(/\b(\d+) ?(?:position|pos|cavity|cav|way)\b/g, '$1pin')
  t = t.replace(/[^a-z0-9#/.\- ]+/g, ' ')
  return t.replace(/\s+/g, ' ').trim()
}

function tokens(text) {
  return normalize(text).split(' ').filter(Boolean)
}

function stem(w) {
  return w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w
}

function buildIndex(catalog) {
  const entries = []
  for (const p of catalog.parts) {
    if (!p.active) continue
    const words = new Set(tokens(`${p.name} ${p.keywords} ${p.part_number} ${p.drawer} ${p.color}`).map(stem))
    entries.push({ type: 'part', id: p.part_number, label: p.name, unit: p.unit, words })
  }
  for (const k of catalog.kits) {
    if (k.active === false) continue
    const words = new Set(tokens(`${k.name} ${k.keywords} set kit`).map(stem))
    entries.push({ type: 'kit', id: k.id, label: k.name, unit: 'set', words })
  }
  return entries
}

function splitSegments(norm) {
  return norm
    .split(/\b(?:and|plus|also|then|an also)\b|,|;/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function readQty(words) {
  const first = words[0]
  const next = words[1]
  if (first === 'a' || first === 'an') return { qty: 1, rest: words.slice(1) }
  if (/^\d+$/.test(first) && next && !/^(pin|ga|in|a|lb)$/.test(next) && !/^\d*pin$/.test(next)) {
    return { qty: Number(first), rest: words.slice(1) }
  }
  if (/^\d+$/.test(first) && next === 'ft') return { qty: Number(first), rest: words.slice(2) }
  return { qty: 1, rest: words }
}

export function matchVoice(transcript, catalog) {
  const index = buildIndex(catalog)
  const lines = []
  for (const seg of splitSegments(normalize(transcript))) {
    const { qty, rest } = readQty(seg.split(' '))
    const words = rest.map(stem).filter((w) => !STOP.has(w))
    if (!words.length) continue
    const scored = index
      .map((e) => {
        let score = 0
        let hits = 0
        for (const w of words) {
          if (e.words.has(w)) {
            score += SPECIFIC.test(w) ? 2.5 : 2
            hits++
          } else if (SPECIFIC.test(w)) {
            score -= 1 // said a size this item doesn't have
          }
        }
        return { e, score, hits }
      })
      .filter((s) => s.hits > 0 && s.score > 1)
      .sort((a, b) => b.score - a.score)
    if (!scored.length) {
      lines.push({ heard: seg, match: null, qty, alternatives: [] })
      continue
    }
    const best = scored[0]
    const ties = scored.filter((s) => s.score === best.score)
    lines.push({
      heard: seg,
      qty,
      match: { type: best.e.type, id: best.e.id, label: best.e.label, unit: best.e.unit },
      unsure: ties.length > 1 || best.hits < Math.min(2, words.length),
      alternatives: scored.slice(1, 4).map((s) => ({ type: s.e.type, id: s.e.id, label: s.e.label, unit: s.e.unit })),
    })
  }
  return lines
}
