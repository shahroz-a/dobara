import { DurableObject } from 'cloudflare:workers'
import { LANGUAGES, MAX_LETTERS, canSpeak, type Word } from '../src/types'
import { Sarvam, SarvamError, type SarvamEnv } from './sarvam'

export interface Env extends SarvamEnv {
  ASSETS: Fetcher
  METER: DurableObjectNamespace<Meter>
  CALLS_PER_DAY: string
  CALLS_PER_PERSON: string
}

/** Samples a visitor can try: a landlord in Kannada, a neighbour in Marathi, a friend in Tamil, family in the rest. Bulbul reads them; they are nobody's real voice notes, and the app says so. */
const SAMPLES: Record<string, string> = {
  'hi-IN': 'बेटा, कैसे हो? खाना खाया? दिवाली पर घर कब आ रहे हो? तुम्हारी पसंद की खीर बनाऊँगी। अपना ध्यान रखना।',
  'bn-IN': 'সোনা, কেমন আছ? ভাত খেয়েছ? পুজোয় বাড়ি কবে আসছ? তোমার জন্য পায়েস বানাব। সাবধানে থেকো।',
  'kn-IN': 'ನಮಸ್ಕಾರ. ನಾಳೆ ಬೆಳಿಗ್ಗೆ ನೀರು ಬರಲ್ಲ. ಇವತ್ತು ರಾತ್ರಿ ನೀರು ತುಂಬಿಸಿಕೊಳ್ಳಿ. ಬಾಡಿಗೆ ಯಾವಾಗ ಕೊಡ್ತೀರಾ?',
  'ml-IN': 'മോനേ, സുഖമാണോ? ഭക്ഷണം കഴിച്ചോ? ഓണത്തിന് വീട്ടിൽ എപ്പോഴാ വരുന്നത്? നിനക്ക് ഇഷ്ടമുള്ള പായസം ഉണ്ടാക്കാം. ആരോഗ്യം നോക്കണേ.',
  'mr-IN': 'नमस्कार, मी शेजारून बोलतेय. तुमचं पार्सल माझ्याकडे आहे. संध्याकाळी घरी असाल का? येऊन घेऊन जा.',
  'od-IN': 'ପୁଅ, କେମିତି ଅଛୁ? ଖାଇଲୁ କି? ରଜରେ ଘରକୁ କେବେ ଆସୁଛୁ? ତୋ ପାଇଁ ପୋଡ଼ପିଠା କରିବି। ଭଲରେ ରହିବୁ।',
  'pa-IN': 'ਪੁੱਤ, ਕੀ ਹਾਲ ਹੈ? ਰੋਟੀ ਖਾ ਲਈ? ਤੂੰ ਲੋਹੜੀ ਤੇ ਘਰ ਕਦੋਂ ਆਵੇਂਗਾ? ਤੇਰੇ ਲਈ ਸਾਗ ਬਣਾਵਾਂਗੀ। ਆਪਣਾ ਖ਼ਿਆਲ ਰੱਖੀਂ।',
  'ta-IN': 'டேய், எங்க இருக்க? நாங்க எல்லாரும் கடைல இருக்கோம். உனக்கும் காபி வாங்கிட்டேன். சீக்கிரம் வா.',
  'te-IN': 'కన్నా, ఎలా ఉన్నావు? అన్నం తిన్నావా? పండక్కి ఇంటికి ఎప్పుడు వస్తున్నావు? నీకు ఇష్టమైన పులిహోర చేస్తాను. జాగ్రత్తగా ఉండు.',
  'gu-IN': 'બેટા, કેમ છે? જમી લીધું? ઉત્તરાયણ પર ઘરે ક્યારે આવે છે? તને ભાવતું ઊંધિયું બનાવીશ. તારું ધ્યાન રાખજે.',
}

const VOICES: Record<string, string> = { 'kn-IN': 'gokul', 'ta-IN': 'vijay' }
const read = (sarvam: Sarvam, code: string) => sarvam.speak(SAMPLES[code], code, VOICES[code])
/** The note on the front page. It is made once and kept, so a visit there costs nothing. A new text makes a new one. */
const FRONT = 'kn-IN'

const str = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '')
const language = (v: unknown) => { if (typeof v !== 'string' || !Object.hasOwn(LANGUAGES, v)) throw new Bad('language'); return v }
class Bad extends Error {}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.pathname === '/api/ready') return Response.json({ ready: Boolean(env.SARVAM_API_KEY?.trim()) }, { headers: { 'cache-control': 'no-store' } })
    if (url.pathname === '/demo.mp4') return part(request, await env.ASSETS.fetch(new Request(url, { method: request.method })))
    if (url.pathname === '/bulbul-v3-kannada.wav') {
      const kept = await env.METER.getByName('all').front(SAMPLES[FRONT])
      return kept ? part(request, sound(Uint8Array.from(atob(kept.audio), (c) => c.charCodeAt(0)))) : problem(404, 'wrong')
    }
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request)
    const front = url.pathname === '/api/front' && request.method === 'GET'
    if (front) {
      const kept = await env.METER.getByName('all').front(SAMPLES[FRONT])
      if (kept) return Response.json(kept, { headers: { 'cache-control': 'public, max-age=3600' } })
    }
    if (!front && request.method !== 'POST') return problem(405, 'wrong')
    // Other sites can't spend our credits.
    if (!front && request.headers.get('origin') !== url.origin) return problem(403, 'wrong')
    if (!env.SARVAM_API_KEY?.trim()) return problem(503, 'off')
    if (Number(request.headers.get('content-length')) > 2_000_000) return problem(413, 'long')

    const who = request.headers.get('cf-connecting-ip') ?? 'local'
    if (!(await env.METER.getByName('all').allow(who, Number(env.CALLS_PER_DAY) || 1500, Number(env.CALLS_PER_PERSON) || 200))) return problem(429, 'limit')

    const sarvam = new Sarvam(env)
    try {
      switch (url.pathname) {
        case '/api/front': {
          const wav = await read(sarvam, FRONT)
          const { words } = await sarvam.hear(new Blob([wav as Uint8Array<ArrayBuffer>], { type: 'audio/wav' }), FRONT)
          const made = { words, audio: base64(wav) }
          await env.METER.getByName('all').front(SAMPLES[FRONT], made)
          return Response.json(made)
        }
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
          return Response.json(await sarvam.understood(language(b.language), str(b.meant, 300), str(b.said, 300)))
        }
        case '/api/say': {
          const b = await request.json<{ language?: unknown; text?: unknown }>()
          const code = language(b.language)
          const text = str(b.text, 200)
          if (!text || !canSpeak(code)) throw new Bad('text')
          return sound(await sarvam.speak(text, code))
        }
        case '/api/read': {
          const b = await request.json<{ language?: unknown; text?: unknown }>()
          // Links and little pictures can't be said.
          const text = str(typeof b.text === 'string' ? b.text.replace(/https?:\/\/\S+|[\p{Extended_Pictographic}\u200d\ufe0f]/gu, ' ').replace(/\s+/g, ' ') : '', MAX_LETTERS)
          const want = b.language ? language(b.language) : undefined
          if (!text || (want && !canSpeak(want))) throw new Bad('text')
          const said = await sarvam.readable(text, want)
          return Response.json({ ...said, audio: base64(await sarvam.speak(said.text, said.language)) })
        }
        case '/api/sample': {
          const code = url.searchParams.get('language') ?? ''
          if (!Object.hasOwn(SAMPLES, code)) throw new Bad('language')
          return sound(await read(sarvam, code))
        }
        default: return problem(404, 'wrong')
      }
    } catch (e) {
      if (e instanceof Bad || e instanceof SyntaxError) return problem(400, 'wrong')
      console.error(String(e))
      // Out of credits or over Sarvam's own limit reads the same to the person: not now.
      const status = e instanceof SarvamError ? e.status : undefined
      return Response.json({ reason: [402, 429].includes(status!) ? 'limit' : [401, 403].includes(status!) ? 'key' : 'lost', sarvam: status }, { status: 502 })
    }
  },
} satisfies ExportedHandler<Env>

const problem = (status: number, reason: string) => Response.json({ reason }, { status })
const base64 = (bytes: Uint8Array) => {
  let out = ''
  for (let i = 0; i < bytes.length; i += 8192) out += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(out)
}
interface Front { words: Word[]; audio: string }
const sound = (wav: Uint8Array) => new Response(wav, { headers: { 'content-type': 'audio/wav' } })

/** iPhones only play a video that can be sent a piece at a time, and static files here always come whole. */
async function part(request: Request, whole: Response) {
  const headers = new Headers(whole.headers)
  headers.set('accept-ranges', 'bytes')
  const asked = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '')
  if (request.method !== 'GET' || !whole.ok || !asked || !(asked[1] || asked[2])) return new Response(whole.body, { status: whole.status, headers })
  const file = await whole.arrayBuffer()
  const size = file.byteLength
  const from = asked[1] ? Number(asked[1]) : Math.max(0, size - Number(asked[2]))
  const to = asked[1] && asked[2] ? Math.min(Number(asked[2]), size - 1) : size - 1
  if (from > to) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } })
  headers.set('content-range', `bytes ${from}-${to}/${size}`)
  headers.set('content-length', String(to - from + 1))
  return new Response(file.slice(from, to + 1), { status: 206, headers })
}

/** Counts calls per day, in total and per address, so the credits can't be drained. Also keeps the front page's note. */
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

  /** The front page's note, kept beside the text it was made from. */
  async front(text: string, made?: Front): Promise<Front | undefined> {
    if (made) await this.ctx.storage.put('front', { text, made })
    const kept = await this.ctx.storage.get<{ text: string; made: Front }>('front')
    return kept?.text === text ? kept.made : undefined
  }
}
