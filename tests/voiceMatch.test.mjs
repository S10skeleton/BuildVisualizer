import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { matchVoice } from '../src/picker/lib/voiceMatch.js'
const catalog = JSON.parse(readFileSync(new URL('../src/picker/data/catalog.json', import.meta.url)))
const cases = [
  ['three yellow butt connectors and a two pin deutsch set', [['HSC', 3], ['dt-2', 1]]],
  ['12 feet of 14 gauge black wire', [['PW14C2', 12]]],
  ['six seven inch zip ties', [['2TY7', 6]]],
  ['two blue butts', [['HSB', 2]]],
  ['a 3/8 yellow ring', [['HSRC38', 1]]],
  ['one twenty amp micro fuse', [['MIC2-20', 1]]],
  ['2 three eighths cushion clamps', [['C12', 0]], 'clamp'],
  ['four weather pack female terminals 16 14', [['WPFTB', 4]]],
  ['a 3 pin deutsch kit', [['dt-3', 1]]],
  ['two foot of half inch braided loom', [['X12SBT', 2]]],
  ['one 2 aught lug', [['L2038', 1]]],
]
let fail = 0
for (const [said, want, mustInclude] of cases) {
  const got = matchVoice(said, catalog).map((l) => [l.match?.id, l.qty])
  const ok = (!mustInclude || got.every(([id]) => catalog.parts.find((p) => p.part_number === id)?.keywords.includes(mustInclude))) && want.every(([id, q], i) => q === 0 || (got[i] && got[i][0] === id && got[i][1] === q))
  console.log(ok ? 'ok  ' : 'FAIL', JSON.stringify(said), '->', JSON.stringify(got))
  if (!ok) fail++
}
process.exit(fail ? 1 : 0)
