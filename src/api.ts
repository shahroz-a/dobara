import { pieces, wav } from './audio'
import type { Check, Heard, Lesson, Reply } from './types'

const WORDS: Record<string, string> = {
  off: 'The voice service isn’t connected yet.',
  key: 'The voice service didn’t accept the app’s key.',
  limit: 'That’s all it can take today. Try again tomorrow.',
  quiet: 'I couldn’t hear any words in that one.',
  file: 'That file didn’t open. Try a voice note or a recording.',
  mic: 'It needs the microphone. You can allow it in your browser’s settings.',
  lost: 'That didn’t go through. Try again.',
}
export class Problem extends Error { constructor(reason: string) { super(WORDS[reason] ?? WORDS.lost) } }
export const why = (e: unknown) => (e instanceof Problem ? e.message : WORDS.lost)

async function post(path: string, body?: BodyInit) {
  const res = await fetch(path, { method: 'POST', body, headers: typeof body === 'string' ? { 'content-type': 'application/json' } : {} })
  if (!res.ok) throw new Problem((await res.json().catch(() => ({}))).reason)
  return res
}
const json = async <T>(path: string, body: unknown): Promise<T> => (await post(path, JSON.stringify(body))).json()

/** The words of the whole note. The first piece settles the language for the rest. */
export async function hear(samples: Float32Array, language?: string): Promise<Heard> {
  const one = async ([a, b]: [number, number], known?: string): Promise<Heard> => {
    const heard: Heard = await (await post('/api/hear' + (known ? `?language=${known}` : ''), wav(samples.subarray(a, b)))).json()
    const by = a / 16000
    return { ...heard, words: heard.words.map((w) => ({ text: w.text, start: w.start + by, end: w.end + by })) }
  }
  const [first, ...rest] = pieces(samples)
  const start = await one(first, language)
  const more = await Promise.all(rest.map((p) => one(p, start.language)))
  const words = [start, ...more].flatMap((h) => h.words)
  if (!words.length) throw new Problem('quiet')
  return { language: start.language, words }
}

export const teach = (heard: Heard) => json<Lesson>('/api/teach', heard)
export const phrase = (language: string, note: string, want: string) => json<Reply>('/api/phrase', { language, note, want })
export const check = (language: string, meant: string, said: string) => json<Check>('/api/check', { language, meant, said })

const said = new Map<string, Promise<Blob>>()
export function say(language: string, text: string) {
  const key = language + text
  if (!said.has(key)) {
    const sound = post('/api/say', JSON.stringify({ language, text })).then((r) => r.blob())
    sound.catch(() => said.delete(key))
    said.set(key, sound)
  }
  return said.get(key)!
}

export const sample = async (language: string) => (await post(`/api/sample?language=${language}`)).blob()
