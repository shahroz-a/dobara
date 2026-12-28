import type { Heard, Lesson, Reply, Word } from '../src/types'
import { LINES_SCHEMA, REPLIES_SCHEMA, REPLY_SCHEMA, linesPrompt, parse, parts, readLines, readReplies, readReply, repliesPrompt, replyPrompt, shift } from './learn'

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

  private async post(path: string, body: BodyInit, ms: number) {
    const res = await fetch((this.env.SARVAM_URL || 'https://api.sarvam.ai') + path, {
      method: 'POST', body, signal: AbortSignal.timeout(ms),
      headers: { 'api-subscription-key': this.env.SARVAM_API_KEY!, ...(typeof body === 'string' && { 'content-type': 'application/json' }) },
    })
    if (!res.ok) throw new SarvamError(res.status, `Sarvam ${path} answered ${res.status}: ${(await res.text()).slice(0, 300)}`)
    return res
  }

  /** Saaras: the words, and when each one was said. */
  async hear(wav: Blob, language?: string): Promise<Heard> {
    const form = new FormData()
    form.set('file', wav, 'note.wav')
    form.set('model', 'saaras:v4')
    form.set('mode', 'verbatim')
    form.set('language_code', language || 'unknown')
    form.set('timestamp_granularity', 'word')
    const body = await (await this.post('/speech-to-text', form, 30000)).json<{ transcript?: string; language_code?: string; words?: { text?: string; start?: number | null; end?: number | null }[] }>()
    return { language: language || body.language_code || 'hi-IN', words: timed(body.words?.length ? body.words : (body.transcript ?? '').split(/\s+/).map((text) => ({ text })), (wav.size - 44) / 32000) }
  }

  private async ask(system: string, user: string, name: string, schema: object, size: number) {
    const messages = [{ role: 'system', content: system }, { role: 'user', content: user }]
    const go = async (format: object) => {
      const res = await this.post('/v1/chat/completions', JSON.stringify({ model: 'sarvam-105b', messages, temperature: 0.2, max_tokens: size, reasoning_effort: null, response_format: format }), 45000)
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
    const note = words.map((w) => w.text).join(' ')
    const [lines, replies] = await Promise.all([
      Promise.all(parts(words).map(async ([a, b]) => {
        const some = words.slice(a, b).map((w) => w.text)
        const out = await this.ask(linesPrompt(language), some.map((w, i) => `${i}: ${w}`).join('\n'), 'lines', LINES_SCHEMA, 4096)
        return shift(readLines(out.lines, some), a)
      })),
      // The note is still worth learning from if no reply comes.
      this.ask(repliesPrompt(language), note, 'replies', REPLIES_SCHEMA, 700).then((r) => readReplies(r.replies)).catch((e) => { console.error(String(e)); return [] }),
    ])
    return { lines: lines.flat(), replies }
  }

  async phrase(language: string, note: string, want: string): Promise<Reply> {
    const reply = readReply(await this.ask(replyPrompt(language), `Voice note: ${note}\nThey want to say: ${want}`, 'reply', REPLY_SCHEMA, 300))
    if (!reply) throw new Error('No reply came back')
    return reply
  }

  /** Prism: would the family understand what you said? A probability, not a mark out of ten. */
  async understood(language: string, meant: string, said: string): Promise<number> {
    const res = await this.post('/v2/systemone', JSON.stringify({
      model: 'sarvam-prism',
      state: { language, meant_to_say: meant, heard: said },
      questions: { same: {
        type: 'noul',
        instructions: 'A learner tried to say a sentence. From what was heard, would a family member understand the same meaning?',
        criteria: { true: 'The meaning comes through, small slips and spelling aside', false: 'Words that carry the meaning are missing or changed' },
      } },
    }), 10000)
    const { answers } = await res.json<{ answers: { same?: { noul?: number } } }>()
    return answers.same?.noul ?? 0
  }

  /** Bulbul: how it should sound. */
  async speak(text: string, language: string): Promise<Uint8Array> {
    const say = async (model: string, speaker: string) => {
      const res = await this.post('/text-to-speech', JSON.stringify({ text, language_code: language, model, speaker, pace: 0.9, output_audio_codec: 'wav', speech_sample_rate: 24000 }), 30000)
      const { audios } = await res.json<{ audios: string[] }>()
      return Uint8Array.from(atob(audios[0]), (c) => c.charCodeAt(0))
    }
    if (!this.env.VOICE_MODEL) return say('bulbul:v3', 'kavitha')
    try { return await say(this.env.VOICE_MODEL, this.env.VOICE_SPEAKER || 'kavitha') } catch (e) {
      console.error(String(e))
      return say('bulbul:v3', 'kavitha')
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
