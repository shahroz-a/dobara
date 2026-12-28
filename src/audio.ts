import { MAX_SECONDS, PIECE_SECONDS } from './types'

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

/** One sound at a time, in the whole app. */
export class Player {
  private el = new Audio()
  private loaded?: ArrayBuffer | Blob
  private frame = 0
  private stopped?: () => void

  load(sound: ArrayBuffer | Blob) {
    if (this.loaded === sound) return
    this.stop()
    if (this.el.src) URL.revokeObjectURL(this.el.src)
    this.loaded = sound
    this.el.src = URL.createObjectURL(sound instanceof Blob ? sound : new Blob([sound], { type: 'audio/wav' }))
  }

  /** Plays from one second to another. A slower rate keeps the pitch, so it still sounds like them. */
  play(from: number, to: number, rate: number, time: (at: number) => void, done: () => void) {
    this.stop()
    this.stopped = done
    this.el.currentTime = from
    this.el.playbackRate = rate
    const tick = () => {
      if (this.el.ended || this.el.currentTime >= to) return this.stop()
      time(this.el.currentTime)
      this.frame = requestAnimationFrame(tick)
    }
    this.el.play().then(() => { if (this.stopped === done) this.frame = requestAnimationFrame(tick) }, () => { if (this.stopped === done) this.stop() })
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
  const type = ['audio/mp4', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported(t))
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
