import { hear, Problem, teach } from './api'
import { player, seconds, wav } from './audio'
import type { Note } from './store'
import type { Lesson, Word } from './types'

const RATE = 16000
const STEP = RATE / 10
/** In tenths of a second: the quiet that ends a sentence, the longest we wait for one, and the air kept before the first word. */
const QUIET = 6
const LONG = 100
const AIR = 4

const loudness = (s: Float32Array) => Math.sqrt(s.reduce((n, x) => n + x * x, 0) / s.length)
const join = (all: Float32Array[]) => {
  const out = new Float32Array(all.reduce((n, a) => n + a.length, 0))
  let at = 0
  for (const a of all) { out.set(a, at); at += a.length }
  return out
}

/** Cuts what the microphone hears into sentences, and drops the silence between them. It learns how loud the room is, so a fan isn't taken for a voice. */
export class Cutter {
  private rest = new Float32Array(0)
  private steps: { sound: Float32Array; loud: number }[] = []
  private speaking = false
  private voiced = 0
  private quiet = 0
  private room = 0.004
  constructor(private done: (sound: Float32Array) => void) {}

  push(sound: Float32Array) {
    const all = join([this.rest, sound])
    let at = 0
    for (; at + STEP <= all.length; at += STEP) this.step(all.slice(at, at + STEP))
    this.rest = all.slice(at)
  }

  private step(sound: Float32Array) {
    const loud = loudness(sound)
    const voice = loud > Math.max(0.008, this.room * 2.5)
    this.room = loud < this.room ? loud : this.room + (loud - this.room) * 0.005
    this.steps.push({ sound, loud })
    if (voice) { this.speaking = true; this.voiced++; this.quiet = 0 } else this.quiet++
    if (!this.speaking) { if (this.steps.length > AIR) this.steps.shift(); return }
    if (this.quiet >= QUIET) return this.flush()
    if (this.steps.length < LONG) return
    // Someone who doesn't stop is cut in their quietest moment, and the rest waits for the next piece.
    let cut = LONG
    for (let i = Math.round(LONG * 0.6); i < LONG; i++) if (this.steps[i].loud < (this.steps[cut]?.loud ?? Infinity)) cut = i
    const later = this.steps.splice(cut)
    this.done(join(this.steps.map((s) => s.sound)))
    this.steps = later
    this.voiced = later.length
  }

  /** What was said so far, if anything was. */
  flush() {
    const kept = this.steps.slice(0, this.steps.length - Math.max(0, this.quiet - AIR))
    if (this.speaking && this.voiced >= 3) this.done(join(kept.map((s) => s.sound)))
    this.steps = []
    this.speaking = false
    this.voiced = this.quiet = 0
  }
}

export interface Listening { stop: () => void }

/** The microphone, left open. While the app itself is talking, it doesn't listen. */
export async function listen(piece: (sound: Float32Array) => void): Promise<Listening> {
  player.stop()
  // Made before the question about the microphone, while the tap still counts on an iPhone.
  const context = new AudioContext()
  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } })
  } catch (e) { void context.close(); throw e }
  await context.resume()
  const cutter = new Cutter(piece)
  const source = context.createMediaStreamSource(stream)
  const tap = context.createScriptProcessor(4096, 1, 1)
  const by = context.sampleRate / RATE
  tap.onaudioprocess = (e) => {
    if (player.playing) return
    const from = e.inputBuffer.getChannelData(0)
    // Each new sample is the average of the ones it stands for.
    cutter.push(Float32Array.from({ length: Math.floor(from.length / by) }, (_, i) => {
      const a = Math.floor(i * by), b = Math.max(a + 1, Math.floor((i + 1) * by))
      let sum = 0
      for (let j = a; j < b; j++) sum += from[j]
      return sum / (b - a)
    }))
  }
  source.connect(tap)
  tap.connect(context.destination)
  // The screen stays on while it listens, where the phone allows it.
  const awake = await navigator.wakeLock?.request('screen').catch(() => undefined)
  return {
    stop: () => {
      tap.onaudioprocess = null
      stream.getTracks().forEach((t) => t.stop())
      void context.close()
      void awake?.release()
      cutter.flush()
    },
  }
}

interface Said { sound: Float32Array; words: Word[]; lesson?: Lesson }

/** Everything said so far, as one note. A sentence can be read before its meaning has come. */
export function together(all: Said[], language: string, id: number, kept: number[] = []): Omit<Note, 'audio'> & { samples: Float32Array } {
  const gap = new Float32Array(RATE * 0.3)
  const note = { id, language, kept, words: [] as Word[], lines: [] as Note['lines'], replies: [] as Note['replies'] }
  const sounds: Float32Array[] = []
  let at = 0
  for (const s of all) {
    const first = note.words.length
    note.words.push(...s.words.map((w) => ({ text: w.text, start: w.start + at, end: w.end + at })))
    note.lines.push(...(s.lesson?.lines ?? [{ english: '', units: s.words.map((w, i) => ({ from: i, to: i, roman: w.text.replace(/[,.?!।]+$/, ''), meaning: '' })) }])
      .map((l) => ({ ...l, units: l.units.map((u) => ({ ...u, from: u.from + first, to: u.to + first })) })))
    if (s.lesson?.replies.length) note.replies = s.lesson.replies
    sounds.push(s.sound, gap)
    at += seconds(s.sound) + 0.3
  }
  const samples = join(sounds)
  return { ...note, samples, seconds: seconds(samples) }
}

/** Turns each sentence into words, then into meaning, and says so each time there is more to show. */
export class Live {
  readonly id = Date.now()
  private all: Said[] = []
  private language?: string
  private first = 'hi-IN'
  private line = Promise.resolve()
  private jobs: Promise<void>[] = []
  constructor(private show: (note: ReturnType<typeof together>) => void, private failed: (e: unknown) => void) {}

  get length() { return this.all.reduce((n, s) => n + seconds(s.sound) + 0.3, 0) }

  add(sound: Float32Array) {
    // One at a time, so sentences stay in order.
    this.line = this.line.then(async () => {
      try {
        const heard = await hear(sound, this.language)
        // A word or two is too little to be sure of the language.
        if (heard.words.length >= 3) this.language ??= heard.language
        const said: Said = { sound, words: heard.words }
        this.all.push(said)
        this.first = heard.language
        this.tell(heard.language)
        this.jobs.push(teach({ language: this.language ?? heard.language, words: heard.words })
          .then((lesson) => { said.lesson = lesson; this.tell(heard.language) }, this.failed))
      } catch (e) { if (!(e instanceof Problem && e.reason === 'quiet')) this.failed(e) }
    })
  }
  private tell(heard: string) { this.show(together(this.all, this.language ?? heard, this.id)) }

  note(): Note | undefined {
    if (!this.all.length) return
    const { samples, ...n } = together(this.all, this.language ?? this.first, this.id)
    return { ...n, audio: wav(samples) }
  }

  /** When everything heard has its meaning. */
  async settled() { await this.line; await Promise.all(this.jobs) }
}
