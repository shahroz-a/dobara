// A pretend Sarvam for working offline: same shapes, made-up answers. Run `npm run stand-in`,
// then `npm run server` with SARVAM_URL=http://localhost:8790 and any SARVAM_API_KEY in .dev.vars.
import { createServer } from 'node:http'

const words = 'కన్నా, ఎలా ఉన్నావు? అన్నం తిన్నావా? పండక్కి ఇంటికి ఎప్పుడు వస్తున్నావు?'.split(' ')
const lines = [
  { english: 'How are you, dear?', units: [[0, 0, 'kanna', 'dear, for a child'], [1, 2, 'ela unnavu', 'how are you']] },
  { english: 'Have you eaten?', units: [[3, 3, 'annam', 'rice, a meal'], [4, 4, 'tinnava', 'did you eat']] },
  { english: 'When are you coming home for the festival?', units: [[5, 5, 'pandakki', 'for the festival'], [6, 6, 'intiki', 'to the house'], [7, 7, 'eppudu', 'when'], [8, 8, 'vastunnavu', 'are you coming']] },
].map((l) => ({ ...l, units: l.units.map(([from, to, roman, meaning]) => ({ from, to, roman, meaning })) }))
const replies = [
  { text: 'తిన్నాను అమ్మా', roman: 'tinnanu amma', english: 'I’ve eaten, Mom' },
  { text: 'మీరు తిన్నారా?', roman: 'meeru tinnara?', english: 'Have you eaten?' },
  { text: 'త్వరలో వస్తాను', roman: 'tvaralo vastanu', english: 'I’ll come soon' },
]

/** A run of tones, one per word, so playback has something to play. */
function tones(seconds) {
  const rate = 24000, n = seconds * rate, b = Buffer.alloc(44 + n * 2)
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22)
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) b.writeInt16LE(6000 * Math.sin((2 * Math.PI * i * (220 + 40 * Math.floor((i * words.length) / n))) / rate), 44 + i * 2)
  return b
}

let tries = 0
createServer(async (req, res) => {
  const chunks = []
  for await (const c of req) chunks.push(c)
  const body = Buffer.concat(chunks)
  const json = (v, status = 200) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(v)) }
  if (!req.headers['api-subscription-key']) return json({ error: { message: 'no key' } }, 403)
  if (req.url === '/speech-to-text') {
    const sec = body.length / 32000
    return json({ transcript: words.join(' '), language_code: 'te-IN', words: words.map((text, i) => ({ text, start: (i * sec) / words.length, end: ((i + 0.85) * sec) / words.length })) })
  }
  if (req.url === '/text-to-speech') return json({ audios: [tones(JSON.parse(body).text.length > 60 ? 9 : 2).toString('base64')] })
  // Every other try misses its last word, so both answers can be seen.
  if (req.url === '/v2/systemone') {
    const ids = Object.keys(JSON.parse(body).questions), miss = tries++ % 2 === 0
    return json({ answers: Object.fromEntries(ids.map((id, i) => [id, { type: 'noul', noul: miss && (id === 'same' || i === ids.length - 1) ? 0.1 : 0.9 }])) })
  }
  if (req.url === '/transliterate') return json({ transliterated_text: 'tvaralo' })
  if (req.url === '/v1/chat/completions') {
    const name = JSON.parse(body).response_format.json_schema?.name
    const out = { lines: { lines }, replies: { replies }, reply: replies[2] }[name]
    return json({ choices: [{ message: { content: JSON.stringify(out) } }] })
  }
  json({}, 404)
}).listen(8790, () => console.log('Pretend Sarvam on http://localhost:8790'))
