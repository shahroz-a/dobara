import type { Heard } from './domain'
import { VOICE_RATE, type FromApp, type FromServer, type Language, type Problem } from './protocol'

export interface Said { id: number; who: 'app' | 'you'; text: string; marks: string[] }

export interface Live {
  lines: Said[]
  /** Words still being spoken. */
  hearing: string
  heard: Heard[]
  /** Whose turn it is, once the talk is open. */
  turn: 'opening' | 'app' | 'you' | 'closing' | 'ended'
  problem?: Problem
}

export const OPENING: Live = { lines: [], hearing: '', heard: [], turn: 'opening' }

/** How each message from the server changes what is on screen. */
export function follow(live: Live, m: FromServer): Live {
  switch (m.type) {
    case 'hearing': return { ...live, hearing: m.text }
    case 'line': return {
      ...live, hearing: m.who === 'you' ? '' : live.hearing, turn: live.turn === 'closing' ? 'closing' : m.who === 'app' ? 'app' : live.turn,
      lines: [...live.lines, { id: m.id, who: m.who, text: m.text, marks: [] }],
    }
    case 'noted': return {
      ...live,
      lines: live.lines.map((l) => (l.id === m.id ? { ...l, marks: m.marks } : l)),
      heard: [...live.heard.filter((h) => !m.removed.includes(h.id)), ...m.heard],
    }
    case 'spoken': return live.turn === 'app' ? { ...live, turn: 'you' } : live
    case 'end': return { ...live, turn: 'ended', hearing: '' }
    case 'problem': return { ...live, turn: 'ended', hearing: '', problem: m.reason }
  }
}

/** Asks our server whether there is a Sarvam voice behind it. The preview page has no server, so it plays the sample. */
export async function hasVoice(): Promise<boolean> {
  try {
    const res = await fetch('/api/voice')
    return res.ok && ((await res.json()) as { live?: boolean }).live === true
  } catch { return false }
}

export interface Call {
  subscribe: (listen: (live: Live) => void) => void
  pause: (paused: boolean) => void
  finish: () => void
  cancel: () => void
}

/** Opens the microphone and the talk. Call it straight from a tap, or iPhone won't play the voice. */
export function call(language: Language, day: number, week: string[]): Call {
  const session = (navigator as { audioSession?: { type: string } }).audioSession
  if (session) try { session.type = 'play-and-record' } catch { /* older iOS picks for itself */ }
  const audio = new AudioContext()
  void audio.resume()

  let live = OPENING
  let listen = (_: Live) => {}
  let paused = false
  let over = false
  let mic: MediaStream | undefined
  let socket: WebSocket | undefined
  const show = (m: FromServer) => { live = follow(live, m); listen(live) }

  // The voice arrives in pieces; each is lined up behind the last.
  let until = 0
  let spare = new Uint8Array(0)
  const play = (piece: ArrayBuffer) => {
    if (live.turn === 'closing') return
    const bytes = new Uint8Array(spare.length + piece.byteLength)
    bytes.set(spare); bytes.set(new Uint8Array(piece), spare.length)
    const even = bytes.length - (bytes.length % 2)
    spare = bytes.slice(even)
    if (!even) return
    const samples = new Int16Array(bytes.buffer, 0, even / 2)
    const buffer = audio.createBuffer(1, samples.length, VOICE_RATE)
    const out = buffer.getChannelData(0)
    for (let i = 0; i < samples.length; i++) out[i] = samples[i] / 32768
    const source = audio.createBufferSource()
    source.buffer = buffer
    source.connect(audio.destination)
    until = Math.max(until, audio.currentTime + 0.05)
    source.start(until)
    until += buffer.duration
  }
  /** Waits for the voice to finish, also when it was paused half way. */
  const afterVoice = (then: () => void) => {
    const wait = until - audio.currentTime
    if (over || wait <= 0) then()
    else setTimeout(() => afterVoice(then), Math.max(50, wait * 1000))
  }

  const hangUp = () => {
    over = true
    mic?.getTracks().forEach((t) => t.stop())
    socket?.close()
    if (audio.state !== 'closed') void audio.close()
  }
  const stopWith = (reason: Problem) => { if (!over) { show({ type: 'problem', reason }); hangUp() } }
  const tell = (m: FromApp) => { if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(m)) }

  const open = async () => {
    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
    } catch { return stopWith('mic') }
    if (over) return hangUp()
    try {
      await audio.audioWorklet.addModule('/mic.js')
      const frames = new AudioWorkletNode(audio, 'mic', { numberOfOutputs: 0 })
      audio.createMediaStreamSource(mic).connect(frames)
      // Only your turn is sent, so the app never hears itself and quiet costs nothing.
      frames.port.onmessage = (e) => { if (!paused && live.turn === 'you' && socket?.readyState === WebSocket.OPEN) socket.send(e.data as ArrayBuffer) }
      mic.getAudioTracks()[0]?.addEventListener('ended', () => stopWith('lost'))
    } catch { return stopWith('lost') }
    if (over) return hangUp()
    socket = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/api/talk`)
    socket.binaryType = 'arraybuffer'
    socket.onopen = () => tell({ type: 'start', language, day, week })
    socket.onclose = () => { if (live.turn !== 'ended') stopWith('lost') }
    socket.onmessage = (e) => {
      if (over) return
      if (typeof e.data !== 'string') return play(e.data as ArrayBuffer)
      const m = JSON.parse(e.data) as FromServer
      if (m.type === 'spoken') { spare = new Uint8Array(0); afterVoice(() => { if (!over) show(m) }) }
      else if (m.type === 'end') { live = { ...live, turn: 'ended' }; afterVoice(() => { if (!over) { show(m); hangUp() } }) }
      else if (m.type === 'problem') stopWith(m.reason)
      else show(m)
    }
  }
  void open()

  return {
    subscribe: (l) => { listen = l; l(live) },
    pause: (p) => {
      paused = p
      void (p ? audio.suspend() : audio.resume())
    },
    finish: () => {
      if (over) return
      if (socket?.readyState !== WebSocket.OPEN) { show({ type: 'end' }); return hangUp() }
      live = { ...live, turn: 'closing' }
      until = 0 // nothing more to wait for
      listen(live)
      void audio.suspend()
      tell({ type: 'finish' })
    },
    cancel: () => { listen = () => {}; hangUp() },
  }
}
