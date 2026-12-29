import { LANGUAGES, canSpeak, type Check, type Heard, type Lesson, type Reply, type Word } from '../src/types'
import { READ_SCHEMA, REPLIES_SCHEMA, REPLY_SCHEMA, breaths, laidOut, readPrompt, scriptOf, notesPrompt, notesSchema, parse, parts, readLines, readReplies, readReply, repliesPrompt, replyPrompt, shift, spoken } from './learn'

export interface SarvamEnv {
  SARVAM_API_KEY?: string
  SARVAM_URL?: string
  VOICE_MODEL?: string
  VOICE_SPEAKER?: string
}

export class SarvamError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

export class Sarvam {
  constructor(private env: SarvamEnv) {}

  /** Sarvam asks callers to wait and try again when it is busy, so a crowded moment doesn't reach the person. */
  private async post(path: string, body: BodyInit, ms: number, waits = [500, 1500]): Promise<Response> {
    const res = await fetch((this.env.SARVAM_URL || 'https://api.sarvam.ai') + path, {
      method: 'POST', body, signal: AbortSignal.timeout(ms),
      headers: { 'api-subscription-key': this.env.SARVAM_API_KEY!.trim(), ...(typeof body === 'string' && { 'content-type': 'application/json' }) },
    })
    if (res.ok) return res
    const why = (await res.text()).slice(0, 300)
    if (waits.length && [429, 500, 503].includes(res.status)) {
      await new Promise((go) => setTimeout(go, waits[0]))
      return this.post(path, body, ms, waits.slice(1))
    }
    throw new SarvamError(res.status, `Sarvam ${path} answered ${res.status}: ${why}`)
  }

  /** Saaras: the words, and when each one was said. */
  async hear(wav: Blob, language?: string): Promise<Heard> {
    const form = new FormData()
    form.set('file', wav, 'note.wav')
    form.set('model', 'saaras:v4')
    // This mode writes the punctuation, which says where sentences end better than pauses do.
    form.set('mode', 'transcribe')
    form.set('language_code', language || 'unknown')
    form.set('timestamp_granularity', 'word')
    const body = await (await this.post('/speech-to-text', form, 30000)).json<{ transcript?: string; language_code?: string; words?: { text?: string; start?: number | null; end?: number | null }[] }>()
    return { language: language || body.language_code || 'hi-IN', words: timed(body.words?.length ? body.words : (body.transcript ?? '').split(/\s+/).map((text) => ({ text })), (wav.size - 44) / 32000) }
  }

  private async ask(system: string, user: string, name: string, schema: object, size: number) {
    const messages = [{ role: 'system', content: system }, { role: 'user', content: user }]
    const go = async (format: object) => {
      const res = await this.post('/v1/chat/completions', JSON.stringify({ model: 'sarvam-105b', messages, temperature: 0, max_tokens: size, reasoning_effort: null, response_format: format }), 45000)
      const body = await res.json<{ choices: { message: { content: string } }[] }>()
      return parse(body.choices[0].message.content)
    }
    try {
      return await go({ type: 'json_schema', json_schema: { name, strict: true, schema } })
    } catch (e) {
      if (e instanceof SarvamError && [401, 402, 403, 429].includes(e.status)) throw e
      console.error(String(e))
      return go({ type: 'json_object' })
    }
  }

  /** Sarvam 105B: what each word means here, and what you could say back. */
  async teach({ language, words }: Heard): Promise<Lesson> {
    const lost: unknown[] = []
    const all = parts(words)
    const [lines, replies] = await Promise.all([
      Promise.all(all.map(async ([a, b]) => {
        const some = words.slice(a, b)
        const out = await this.ask(notesPrompt(language), laidOut(some), 'notes', notesSchema(some.length, breaths(some).length), 4096).catch((e) => { lost.push(e); return {} })
        return shift(readLines(out, some), a)
      })),
      // The note is still worth learning from if no reply comes.
      this.ask(repliesPrompt(language), spoken(words), 'replies', REPLIES_SCHEMA, 700).then((r) => readReplies(r)).catch((e) => { console.error(String(e)); return [] }),
    ])
    // One lost part of a long note can still be heard and tapped, just without its meaning.
    if (lost.length === all.length) throw lost[0]
    lost.forEach((e) => console.error(String(e)))
    return { lines: lines.flat(), replies }
  }

  async phrase(language: string, note: string, want: string): Promise<Reply> {
    const reply = readReply(await this.ask(replyPrompt(language), `Voice note: ${note}\nThey want to say: ${want}`, 'reply', REPLY_SCHEMA, 300))
    if (!reply) throw new Error('No reply came back')
    return reply
  }

  /** A pasted message, ready to be said: which language it is, in that language's own letters. */
  async readable(text: string, want?: string): Promise<{ language: string; text: string }> {
    const code = scriptOf(text)
    // Most scripts belong to one language. Then not a letter is touched.
    if (code && (!want || want === code)) return { language: code, text }
    const r = await this.ask(readPrompt(want), text, 'read', READ_SCHEMA, 2048)
    const language = want ?? (typeof r.language === 'string' && canSpeak(r.language) ? r.language : 'hi-IN')
    const out = typeof r.text === 'string' ? r.text.replace(/\s+/g, ' ').trim().slice(0, 1200) : ''
    if (!out) throw new Error('No text came back')
    return { language, text: out }
  }

  /** Prism: would they understand what you said, and which words didn't come through? Probabilities, not marks out of ten. */
  async understood(code: string, meant: string, said: string): Promise<Check> {
    const words = meant.split(' ').slice(0, 30)
    const question = (instructions: string, yes: string, no: string) => ({ type: 'noul', instructions, criteria: { true: yes, false: no } })
    const res = await this.post('/v2/systemone', JSON.stringify({
      model: 'sarvam-prism',
      state: { language: LANGUAGES[code], meant_to_say: meant, heard: said },
      questions: {
        same: question('A learner tried to say a sentence. From what was heard, would someone who speaks the language understand the same meaning?',
          'The meaning comes through, small slips and spelling aside', 'Words that carry the meaning are missing or changed'),
        ...Object.fromEntries(words.map((w, i) => [`word${i}`, question(`Word ${i + 1} of the sentence is "${w}". Is it in what was heard?`,
          'It is there, allowing for accent, spelling and how words join', 'It is missing, or a different word was said')])),
      },
    }), 10000)
    const { answers } = await res.json<{ answers: Record<string, { noul?: number } | undefined> }>()
    const sure = (id: string) => answers[id]?.noul ?? 0
    const ok = sure('same') >= 0.6
    return { ok, missed: ok ? [] : words.flatMap((_, i) => (sure(`word${i}`) < 0.5 ? i : [])), heard: ok ? said : await this.latin(said, code) }
  }

  /** What was heard, in letters the learner can read. In a language this can't spell out, it stays in its script. */
  private async latin(text: string, code: string): Promise<string> {
    if (!canSpeak(code) || code === 'en-IN') return text
    try {
      const res = await this.post('/transliterate', JSON.stringify({ input: text, source_language_code: code, target_language_code: 'en-IN' }), 10000, [])
      return (await res.json<{ transliterated_text?: string }>()).transliterated_text || text
    } catch (e) { console.error(String(e)); return text }
  }

  /** Bulbul: how it should sound. */
  async speak(text: string, language: string, voice = 'kavitha'): Promise<Uint8Array> {
    const say = async (model: string, speaker: string) => {
      const res = await this.post('/text-to-speech', JSON.stringify({ text, language_code: language, model, speaker, pace: 0.9, output_audio_codec: 'wav', speech_sample_rate: 24000 }), 30000)
      const { audios } = await res.json<{ audios: string[] }>()
      return Uint8Array.from(atob(audios[0]), (c) => c.charCodeAt(0))
    }
    if (!this.env.VOICE_MODEL) return say('bulbul:v3', voice)
    try { return await say(this.env.VOICE_MODEL, this.env.VOICE_SPEAKER || 'kavitha') } catch (e) {
      console.error(String(e))
      return say('bulbul:v3', voice)
    }
  }
}

/** A word Sarvam couldn't time gets a share of the gap it sits in, so it can still be tapped. */
export function timed(raw: { text?: string; start?: number | null; end?: number | null }[], seconds: number): Word[] {
  const words = raw.filter((w) => w.text?.trim()).map((w) => ({ text: w.text!.trim(), start: w.start ?? null, end: w.end ?? null }))
  for (let i = 0; i < words.length; i++) {
    if (words[i].start !== null && words[i].end !== null) continue
    let j = i
    while (j < words.length && (words[j].start === null || words[j].end === null)) j++
    const from = i ? words[i - 1].end! : 0
    const to = j < words.length ? words[j].start! : Math.max(from, seconds)
    for (let k = i; k < j; k++) {
      words[k].start = from + ((to - from) * (k - i)) / (j - i)
      words[k].end = from + ((to - from) * (k - i + 1)) / (j - i)
    }
  }
  return words as Word[]
}
