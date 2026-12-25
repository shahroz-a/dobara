import { DurableObject } from 'cloudflare:workers'
import type { FromApp, FromServer } from '../src/protocol'
import { Sarvam, type SarvamEnv } from './sarvam'
import { Conversation } from './talk'

export interface Env extends SarvamEnv {
  ASSETS: Fetcher
  TALK: DurableObjectNamespace<Talk>
  METER: DurableObjectNamespace<Meter>
  TALKS_PER_DAY: string
  TALKS_PER_PERSON: string
}

/** The page is told whether there is a voice to talk to. The key itself never leaves the server. */
export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.pathname === '/api/voice') return Response.json({ live: Boolean(env.SARVAM_API_KEY) }, { headers: { 'cache-control': 'no-store' } })
    if (url.pathname !== '/api/talk') return new Response('Not found', { status: 404 })
    if (request.headers.get('upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 })
    // Other sites can't open talks on our credits.
    if (request.headers.get('origin') !== url.origin) return new Response('Forbidden', { status: 403 })
    if (!env.SARVAM_API_KEY) return new Response('No voice yet', { status: 503 })

    const who = request.headers.get('cf-connecting-ip') ?? 'local'
    const allowed = await env.METER.getByName('all').allow(who, Number(env.TALKS_PER_DAY) || 40, Number(env.TALKS_PER_PERSON) || 12)
    if (!allowed) {
      const [client, server] = Object.values(new WebSocketPair())
      server.accept()
      server.send(JSON.stringify({ type: 'problem', reason: 'limit' } satisfies FromServer))
      server.close(1000)
      return new Response(null, { status: 101, webSocket: client })
    }
    return env.TALK.get(env.TALK.newUniqueId()).fetch(request)
  },
} satisfies ExportedHandler<Env>

/** Counts talks per day, in total and per address, so the credits can't be drained. */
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

/** One phone, one talk. Nothing is stored; it is gone when the talk ends. */
export class Talk extends DurableObject<Env> {
  async fetch() {
    const [client, server] = Object.values(new WebSocketPair())
    server.binaryType = 'arraybuffer'
    server.accept()
    const talk = new Conversation(
      new Sarvam(this.env),
      (m) => { try { server.send(m instanceof Uint8Array ? m : JSON.stringify(m)) } catch { talk.stop() } },
      () => { try { server.close(1000) } catch { /* already closed */ } },
    )
    server.addEventListener('message', (e) => {
      if (typeof e.data !== 'string') return talk.audio(e.data as ArrayBuffer)
      let m: FromApp
      try { m = JSON.parse(e.data) } catch { return }
      if (m.type === 'start') void talk.start(m)
      else if (m.type === 'finish') talk.finish()
    })
    server.addEventListener('close', () => talk.stop())
    server.addEventListener('error', () => talk.stop())
    return new Response(null, { status: 101, webSocket: client })
  }
}
