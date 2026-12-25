import { MIC_RATE, VOICE_RATE, type Language } from '../src/protocol'
import { TURN_SCHEMA, readTurn, type Turn } from './notes'

export interface SarvamEnv {
  SARVAM_API_KEY?: string
  SARVAM_URL?: string
  VOICE_MODEL?: string
  VOICE_SPEAKER?: string
}
export type Message = { role: 'system' | 'user' | 'assistant'; content: string }

export class Sarvam {
  constructor(private env: SarvamEnv) {}

  private url(path: string) { return (this.env.SARVAM_URL || 'https://api.sarvam.ai') + path }
  private async post(path: string, body: unknown, ms: number) {
    const res = await fetch(this.url(path), {
      method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(ms),
      headers: { 'content-type': 'application/json', 'api-subscription-key': this.env.SARVAM_API_KEY! },
    })
    if (!res.ok) throw new Error(`Sarvam ${path} answered ${res.status}: ${(await res.text()).slice(0, 300)}`)
    return res
  }

  /** Saaras, live. Hinglish comes back in Latin letters, Hindi in Devanagari. */
  async listen(language: Language): Promise<WebSocket> {
    const query = new URLSearchParams({
      language_code: 'hi-IN', model: 'saaras:v4', mode: language === 'hindi' ? 'transcribe' : 'translit',
      encoding: 'linear16', sample_rate: String(MIC_RATE), silence_duration_ms: '900',
    })
    const res = await fetch(this.url(`/speech-to-text-realtime/ws?${query}`), { headers: { upgrade: 'websocket', 'api-subscription-key': this.env.SARVAM_API_KEY! } })
    if (!res.webSocket) throw new Error(`Sarvam listening answered ${res.status}: ${(await res.text()).slice(0, 300)}`)
    res.webSocket.accept()
    return res.webSocket
  }

  /** Sarvam 105B: what was said, turned into notes and one reply. The quick model first, the bigger one if that fails. */
  async think(messages: Message[]): Promise<Turn> {
    const ask = async (model: string, format: object, ms: number) => {
      const res = await this.post('/v1/chat/completions', { model, messages, temperature: 0.3, max_tokens: 900, reasoning_effort: null, response_format: format }, ms)
      const body = await res.json<{ choices: { message: { content: string } }[] }>()
      return readTurn(body.choices[0].message.content)
    }
    try {
      return await ask('sarvam-105b-conversations', { type: 'json_schema', json_schema: { name: 'turn', strict: true, schema: TURN_SCHEMA } }, 8000)
    } catch (e) {
      console.error(String(e))
      return ask('sarvam-105b', { type: 'json_object' }, 15000)
    }
  }

  /** Prism: how likely each note is right, 0 to 1. If it can't say, we count as unsure and ask. */
  async sure(said: string, noted: string[], items: Turn['items']): Promise<number[]> {
    if (!items.length) return []
    try {
      const res = await this.post('/v2/systemone', {
        model: 'sarvam-prism',
        state: { said, already_noted: noted },
        questions: Object.fromEntries(items.map(({ goal, label, detail, amount }, n) => [`n${n}`, {
          type: 'noul',
          instructions: { question: 'Is this note exactly what the person said, and separate from what is already noted?', note: { goal, label, detail, amount } },
          criteria: { true: 'They clearly said it, the amount matches, and it is a separate thing', false: 'The amount or meaning is unclear, or it may be part of something already noted' },
        }])),
      }, 6000)
      const { answers } = await res.json<{ answers: Record<string, { noul?: number }> }>()
      return items.map((_, n) => answers[`n${n}`]?.noul ?? 0)
    } catch (e) {
      console.error(String(e))
      return items.map(() => 0)
    }
  }

  /** Bulbul, streamed as raw PCM so the first word plays before the last one is made. */
  async speak(text: string): Promise<ReadableStream<Uint8Array>> {
    const say = async (model: string, speaker: string) => (await this.post('/text-to-speech/stream', {
      text, language_code: 'hi-IN', model, speaker, output_audio_codec: 'linear16', speech_sample_rate: VOICE_RATE,
    }, 20000)).body!
    try {
      return await say(this.env.VOICE_MODEL || 'bulbul:v3', this.env.VOICE_SPEAKER || 'simran')
    } catch (e) {
      console.error(String(e))
      return say('bulbul:v3', 'simran')
    }
  }
}
