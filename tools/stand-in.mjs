// A pretend Sarvam for local work: same addresses and message shapes, no key and no credits.
// Every second of sound it is sent counts as the next scripted sentence.
import { createServer } from 'node:http'
import { WebSocketServer } from 'ws'

const SAID = ['Aaj lunch bahar kiya, 450 rupaye.', 'Aur chai pe do sau.', 'Nahi, lunch 400 ka tha. Gym bhi ho gaya, 45 minute.', 'Ghar kal phone karunga.']
const item = (goal, label, amount, detail, said, check = '', yes = '', no = '') => ({ goal, label, amount, detail, said, check, yes, no })
const turns = [
  () => ({ items: [item('money', 'Lunch out', 450, '', 'lunch bahar kiya, 450 rupaye')], remove: [], reply: 'Theek hai. Aur kuch kharcha?', spoken: 'ठीक है। और कुछ खर्चा?', finished: false }),
  () => ({ items: [item('money', 'Chai', 200, '', 'chai pe do sau', 'Extra, or part of lunch?', 'Extra', 'Part of lunch')], remove: [], reply: 'Likh liya. Gym gaye?', spoken: 'लिख लिया। Gym गए?', finished: false }),
  (noted) => ({ items: [item('money', 'Lunch out', 400, '', 'lunch 400 ka tha'), item('gym', 'Gym', 1, '45 min', 'Gym bhi ho gaya, 45 minute')], remove: [noted.match(/(\S+): money, Lunch out/)?.[1] ?? ''], reply: 'Badhiya. Ghar pe baat hui?', spoken: 'बढ़िया। घर पे बात हुई?', finished: false }),
  () => ({ items: [item('home', 'Call home', 0, 'Tomorrow', 'Ghar kal phone karunga')], remove: [], reply: 'Kal yaad dila dunga. Good night.', spoken: 'कल याद दिला दूँगा। Good night.', finished: true }),
]
const read = async (req) => { let b = ''; for await (const c of req) b += c; return JSON.parse(b) }

const server = createServer(async (req, res) => {
  if (req.headers['api-subscription-key'] !== 'stand-in') { res.writeHead(403); return res.end('{"error":"wrong key"}') }
  const body = await read(req)
  const json = (o) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)) }
  if (req.url === '/v1/chat/completions') {
    const n = body.messages.filter((m) => m.role === 'user').length - 1
    return json({ choices: [{ message: { content: JSON.stringify(turns[Math.min(n, 3)](body.messages.at(-1).content)) } }] })
  }
  if (req.url === '/v2/systemone') return json({ answers: Object.fromEntries(Object.entries(body.questions).map(([k, q]) => [k, { type: 'noul', noul: q.instructions.note.label === 'Chai' ? 0.55 : 0.96 }])) })
  if (req.url === '/text-to-speech/stream') {
    // A soft tone where the voice would be, in odd-sized pieces the way a network cuts them.
    const pcm = Buffer.from(new Int16Array(24000).map((_, i) => Math.sin(i / 17) * 3000 * Math.sin((i / 24000) * Math.PI)).buffer)
    for (let i = 0; i < pcm.length; i += 4001) res.write(pcm.subarray(i, i + 4001))
    return res.end()
  }
  res.writeHead(404); res.end()
})
new WebSocketServer({ server }).on('connection', (ws) => {
  let bytes = 0, n = 0
  const send = (m) => ws.send(JSON.stringify(m))
  send({ event: 'session.begin', request_id: 'stand-in' })
  ws.on('message', (data, binary) => {
    if (!binary) { if (JSON.parse(data).event === 'end') { send({ event: 'session.end', request_id: 'stand-in' }) } return }
    bytes += data.length
    if (n >= SAID.length) return
    if (bytes === 16000) send({ event: 'transcript.partial', utterance_idx: n, text: SAID[n].split(' ').slice(0, 3).join(' ') })
    if (bytes >= 32000) { send({ event: 'transcript.final', utterance_idx: n, text: SAID[n++] }); bytes = 0 }
  })
})
server.listen(8790, () => console.log('Stand-in Sarvam on http://localhost:8790'))
