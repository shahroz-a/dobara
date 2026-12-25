// Has one whole talk with the local server, the way the phone would, and prints it.
import WebSocket from 'ws'
const url = process.argv[2] ?? 'http://localhost:8787'
const early = process.argv.includes('--finish-early')
const ws = new WebSocket(url.replace('http', 'ws') + '/api/talk', { origin: url })
let sound = 0, timer
ws.on('open', () => ws.send(JSON.stringify({ type: 'start', language: 'hinglish', day: 3, week: ['Monday: Groceries, ₹1,240'] })))
ws.on('message', (data, binary) => {
  if (binary) { sound += data.length; return }
  const m = JSON.parse(data)
  console.log(JSON.stringify(m))
  if (m.type === 'line' && m.who === 'app') clearInterval(timer)
  if (m.type === 'spoken') {
    clearInterval(timer)
    let frames = 0
    timer = setInterval(() => {
      if (early && frames === 7) { clearInterval(timer); return ws.send('{"type":"finish"}') }
      if (frames++ < 10) ws.send(Buffer.alloc(3200))
    }, 20)
  }
})
ws.on('unexpected-response', (_, r) => { console.log('refused', r.statusCode); process.exit(1) })
ws.on('close', () => { console.log('closed, seconds of voice:', (sound / 48000).toFixed(1)); process.exit() })
