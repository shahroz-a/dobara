import { DurableObject } from 'cloudflare:workers'
import { LANGUAGES, canSpeak, type Word } from '../src/types'
import { Sarvam, SarvamError, type SarvamEnv } from './sarvam'

export interface Env extends SarvamEnv {
  ASSETS: Fetcher
  METER: DurableObjectNamespace<Meter>
  CALLS_PER_DAY: string
  CALLS_PER_PERSON: string
}

/** The sample a visitor can try. Bulbul reads it; it is nobody's real voice note, and the app says so. */
const SAMPLE = {
  language: 'te-IN',
  text: 'కన్నా, ఎలా ఉన్నావు? అన్నం తిన్నావా? పండక్కి ఇంటికి ఎప్పుడు వస్తున్నావు? నీకు ఇష్టమైన పులిహోర చేస్తాను. జాగ్రత్తగా ఉండు.',
}

const str = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '')
const language = (v: unknown) => { if (typeof v !== 'string' || !(v in LANGUAGES)) throw new Bad('language'); return v }
class Bad extends Error {}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.pathname === '/api/ready') return Response.json({ ready: Boolean(env.SARVAM_API_KEY) }, { headers: { 'cache-control': 'no-store' } })
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request)
    if (request.method !== 'POST') return problem(405, 'wrong')
    // Other sites can't spend our credits.
    if (request.headers.get('origin') !== url.origin) return problem(403, 'wrong')
    if (!env.SARVAM_API_KEY) return problem(503, 'off')
    if (Number(request.headers.get('content-length')) > 2_000_000) return problem(413, 'long')

    const who = request.headers.get('cf-connecting-ip') ?? 'local'
    if (!(await env.METER.getByName('all').allow(who, Number(env.CALLS_PER_DAY) || 1500, Number(env.CALLS_PER_PERSON) || 200))) return problem(429, 'limit')

    const sarvam = new Sarvam(env)
    try {
      switch (url.pathname) {
        case '/api/hear': {
          const known = url.searchParams.get('language')
          return Response.json(await sarvam.hear(new Blob([await request.arrayBuffer()], { type: 'audio/wav' }), known ? language(known) : undefined))
        }
        case '/api/teach': {
          const b = await request.json<{ language?: unknown; words?: Word[] }>()
          const words = (Array.isArray(b.words) ? b.words : []).slice(0, 500).map((w) => ({ text: str(w?.text, 60), start: Number(w?.start) || 0, end: Number(w?.end) || 0 })).filter((w) => w.text)
          if (!words.length) throw new Bad('words')
          return Response.json(await sarvam.teach({ language: language(b.language), words }))
        }
        case '/api/phrase': {
          const b = await request.json<{ language?: unknown; note?: unknown; want?: unknown }>()
          const want = str(b.want, 300)
          if (!want) throw new Bad('want')
          return Response.json(await sarvam.phrase(language(b.language), str(b.note, 1500), want))
        }
        case '/api/check': {
          const b = await request.json<{ language?: unknown; meant?: unknown; said?: unknown }>()
          return Response.json({ understood: await sarvam.understood(LANGUAGES[language(b.language)], str(b.meant, 300), str(b.said, 300)) })
        }
        case '/api/say': {
          const b = await request.json<{ language?: unknown; text?: unknown }>()
          const code = language(b.language)
          const text = str(b.text, 200)
          if (!text || !canSpeak(code)) throw new Bad('text')
          return sound(await sarvam.speak(text, code))
        }
        case '/api/sample': return sound(await sarvam.speak(SAMPLE.text, SAMPLE.language), { 'x-language': SAMPLE.language })
        default: return problem(404, 'wrong')
      }
    } catch (e) {
      if (e instanceof Bad || e instanceof SyntaxError) return problem(400, 'wrong')
      console.error(String(e))
      // Out of credits or over Sarvam's own limit reads the same to the person: not now.
      return problem(502, e instanceof SarvamError && [402, 429].includes(e.status) ? 'limit' : 'lost')
    }
  },
} satisfies ExportedHandler<Env>

const problem = (status: number, reason: string) => Response.json({ reason }, { status })
const sound = (wav: Uint8Array, headers = {}) => new Response(wav, { headers: { 'content-type': 'audio/wav', ...headers } })

/** Counts calls per day, in total and per address, so the credits can't be drained. */
export class Meter extends DurableObject<Env> {
  async allow(who: string, total: number, each: number) {
    const day = new Date().toISOString().slice(0, 10)
    const saved = await this.ctx.storage.get<{ day: string; all: number; by: Record<string, number> }>('count')
    const count = saved?.day === day ? saved : { day, all: 0, by: {} }
    // Addresses are kept only as a short hash, and only until the day turns.
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(day + who)))
    const key = [...hash.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('')
    if (count.all >= total || (count.by[key] ?? 0) >= each) return false
    count.all++
    count.by[key] = (count.by[key] ?? 0) + 1
    await this.ctx.storage.put('count', count)
    return true
  }
}
