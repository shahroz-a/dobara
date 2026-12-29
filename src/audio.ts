import { MAX_SECONDS, PIECE_SECONDS, type Unit, type Word } from './types'

const RATE = 16000

/** Any file a phone can save, as 16 kHz mono samples. */
export async function decode(file: Blob): Promise<Float32Array> {
  const bytes = await file.arrayBuffer()
  const context = new AudioContext()
  let buffer: AudioBuffer
  try {
    // decodeAudioData empties what it is given, so it gets a copy.
    buffer = await context.decodeAudioData(bytes.slice(0))
  } catch (e) {
    // WhatsApp saves Ogg Opus, which Safari doesn't open.
    if (new TextDecoder().decode(bytes.slice(0, 4)) !== 'OggS') throw e
    const { OggOpusDecoder } = await import('ogg-opus-decoder')
    const decoder = new OggOpusDecoder()
    await decoder.ready
    const out = await decoder.decodeFile(new Uint8Array(bytes))
    decoder.free()
    buffer = new AudioBuffer({ numberOfChannels: 1, length: out.samplesDecoded, sampleRate: out.sampleRate })
    buffer.copyToChannel(out.channelData[0] as Float32Array<ArrayBuffer>, 0)
  } finally {
    void context.close()
  }
  const seconds = Math.min(buffer.duration, MAX_SECONDS)
  const offline = new OfflineAudioContext(1, Math.max(1, Math.ceil(seconds * RATE)), RATE)
  const source = offline.createBufferSource()
  source.buffer = buffer
  source.connect(offline.destination)
  source.start()
  return (await offline.startRendering()).getChannelData(0)
}

export const seconds = (samples: Float32Array) => samples.length / RATE

/** Pieces short enough for Sarvam, cut in the quietest moment so no word is split. Each is [first, last) sample. */
export function pieces(samples: Float32Array): [number, number][] {
  const most = PIECE_SECONDS * RATE
  const step = RATE / 10
  const out: [number, number][] = []
  let start = 0
  while (samples.length - start > most) {
    let cut = start + most
    let quiet = Infinity
    for (let at = start + most * 0.6; at + 2 * step <= start + most; at += step) {
      let sum = 0
      for (let i = at; i < at + 2 * step; i++) sum += samples[i] * samples[i]
      if (sum < quiet) { quiet = sum; cut = at + step }
    }
    out.push([start, cut])
    start = cut
  }
  out.push([start, samples.length])
  return out
}

export function wav(samples: Float32Array): ArrayBuffer {
  const buffer = new ArrayBuffer(44 + samples.length * 2)
  const view = new DataView(buffer)
  const word = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)))
  word(0, 'RIFF'); view.setUint32(4, 36 + samples.length * 2, true); word(8, 'WAVEfmt ')
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true)
  view.setUint32(24, RATE, true); view.setUint32(28, RATE * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true)
  word(36, 'data'); view.setUint32(40, samples.length * 2, true)
  samples.forEach((s, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true))
  return buffer
}

/** A piece of a recording as its own sound. Phones are slow and loose at jumping inside a file; a piece starts and ends exactly. */
export function cut(recording: ArrayBuffer, from: number, to: number): Blob {
  const all = new Int16Array(recording, 44)
  const piece = Float32Array.from(all.subarray(Math.max(0, Math.round(from * RATE)), Math.round(to * RATE)), (s) => s / 32767)
  // Ten milliseconds in and out, so the cut doesn't click.
  const edge = Math.min(RATE / 100, piece.length / 2)
  for (let i = 0; i < edge; i++) { piece[i] *= i / edge; piece[piece.length - 1 - i] *= i / edge }
  return new Blob([wav(piece)], { type: 'audio/wav' })
}

/** Where a tapped word sits in the recording: a little air on each side, without running into the next word. */
export function span(words: Word[], total: number, u: Pick<Unit, 'from' | 'to'>): [number, number] {
  const from = Math.max(words[u.from - 1]?.end ?? 0, words[u.from].start - 0.06)
  const to = Math.min(words[u.to + 1]?.start ?? total, words[u.to].end + 0.1)
  return [Math.min(from, words[u.from].start), Math.max(to, words[u.to].end)]
}

/** The times Saaras gave, or an even share of the note if it heard a different number of words. */
export const timedBy = (words: Word[], heard: Word[]): Word[] => {
  if (heard.length === words.length) return words.map((w, i) => ({ ...w, start: heard[i].start, end: heard[i].end }))
  const from = heard[0]?.start ?? 0
  const all = words.reduce((n, w) => n + w.text.length, 0)
  let at = from
  return words.map((w) => { const start = at; at += (((heard.at(-1)?.end ?? 1) - from) * w.text.length) / all; return { ...w, start, end: at } })
}

/** One sound at a time, in the whole app. */
export class Player {
  private el = new Audio()
  private frame = 0
  private stopped?: () => void

  /** A slower rate keeps the pitch, so it still sounds like them. */
  play(sound: Blob, rate = 1, time?: (at: number) => void, done: () => void = () => {}) {
    this.stop()
    this.stopped = done
    if (this.el.src) URL.revokeObjectURL(this.el.src)
    this.el.src = URL.createObjectURL(sound)
    // Setting a source puts the rate back to its default, so both are set.
    this.el.defaultPlaybackRate = this.el.playbackRate = rate
    this.el.onended = () => this.stop()
    const tick = () => { time?.(this.el.currentTime); this.frame = requestAnimationFrame(tick) }
    this.el.play().then(() => { if (time && this.stopped === done) tick() }, () => { if (this.stopped === done) this.stop() })
  }

  get playing() { return this.stopped !== undefined }

  /** An iPhone lets a sound start later only if this same tap already played one. */
  ready() {
    this.stop()
    this.el.src = URL.createObjectURL(new Blob([wav(new Float32Array(160))], { type: 'audio/wav' }))
    this.el.onended = null
    this.el.play().catch(() => {})
  }

  stop() {
    cancelAnimationFrame(this.frame)
    this.el.pause()
    const done = this.stopped
    this.stopped = undefined
    done?.()
  }
}
export const player = new Player()

export interface Recording { stop: () => Promise<Blob>; cancel: () => void }

export async function record(): Promise<Recording> {
  player.stop()
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  // m4a plays everywhere, WhatsApp included.
  const type = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported(t))
  const recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined)
  const chunks: Blob[] = []
  recorder.ondataavailable = (e) => chunks.push(e.data)
  recorder.start()
  const off = () => stream.getTracks().forEach((t) => t.stop())
  return {
    stop: () => new Promise((resolve) => {
      recorder.onstop = () => { off(); resolve(new Blob(chunks, { type: recorder.mimeType.split(';')[0] })) }
      recorder.stop()
    }),
    cancel: () => { recorder.onstop = null; if (recorder.state !== 'inactive') recorder.stop(); off() },
  }
}
