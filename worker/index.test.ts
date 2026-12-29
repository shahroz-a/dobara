import { afterEach, beforeEach, expect, it, vi } from 'vitest'

vi.mock('cloudflare:workers', () => ({ DurableObject: class { constructor(public ctx: unknown, public env: unknown) {} } }))
const { default: worker, Meter } = await import('./index')
const { SAMPLED } = await import('../src/types')

const meter = () => {
  const kept = new Map()
  return new Meter({ storage: { get: async (k: string) => kept.get(k), put: async (k: string, v: unknown) => void kept.set(k, v) } } as never, {} as never)
}
const env = (more = {}) => { const m = meter(); return { SARVAM_API_KEY: 'k', CALLS_PER_DAY: '5', CALLS_PER_PERSON: '3', METER: { getByName: () => m }, ASSETS: { fetch: async () => new Response('page') }, ...more } as never }
const call = (path: string, body: unknown, e = env(), origin = 'https://app.test') =>
  (worker.fetch as (r: Request, e: never) => Promise<Response>)(new Request('https://app.test' + path, { method: 'POST', body: body instanceof Blob ? body : JSON.stringify(body), headers: { origin } }), e)

const sent: { url: string; body: any }[] = []
beforeEach(() => {
  sent.length = 0
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const body = init.body instanceof FormData ? init.body : JSON.parse(init.body as string)
    sent.push({ url, body })
    if (url.endsWith('/speech-to-text')) return Response.json({ transcript: 'అన్నం', language_code: 'te-IN', words: [{ text: 'అన్నం', start: 0.1, end: 0.5 }] })
    if (url.endsWith('/v2/systemone')) return Response.json({ answers: { same: { noul: body.state.heard === 'క' ? 0.2 : 0.8 }, word0: { noul: 0.9 }, word1: { noul: 0.1 } } })
    if (url.endsWith('/transliterate')) return Response.json({ transliterated_text: 'ka' })
    if (url.endsWith('/text-to-speech')) return Response.json({ audios: [btoa('RIFF')] })
    const name = body.response_format.json_schema?.name
    return Response.json({ choices: [{ message: { content: JSON.stringify(name === 'replies' ? { answer: { text: 'అవును', roman: 'avunu', english: 'yes' } } : { words: { 0: { roman: 'annam', meaning: 'rice' } }, lines: { 0: { literal: 'Rice', natural: 'Rice' } } }) } }] })
  })
})
afterEach(() => vi.unstubAllGlobals())

it('hears a note and asks for word times', async () => {
  const res = await call('/api/hear', new Blob(['x']))
  expect(await res.json()).toEqual({ language: 'te-IN', words: [{ text: 'అన్నం', start: 0.1, end: 0.5 }] })
  expect(sent[0].body.get('timestamp_granularity')).toBe('word')
  expect(sent[0].body.get('language_code')).toBe('unknown')
})
it('teaches the words and offers replies', async () => {
  const res = await call('/api/teach', { language: 'te-IN', words: [{ text: 'అన్నం', start: 0, end: 1 }] })
  expect(await res.json()).toEqual({ lines: [{ english: 'Rice', units: [{ from: 0, to: 0, roman: 'annam', meaning: 'rice' }] }], replies: [{ text: 'అవును', roman: 'avunu', english: 'yes' }] })
})
it('checks a try and says a line', async () => {
  expect(await (await call('/api/check', { language: 'te-IN', meant: 'a b', said: 'a' })).json()).toEqual({ ok: true, missed: [], heard: 'a' })
  expect((await call('/api/say', { language: 'te-IN', text: 'a' })).headers.get('content-type')).toBe('audio/wav')
})
it('says which word to fix, and what was heard in Latin letters', async () => {
  expect(await (await call('/api/check', { language: 'te-IN', meant: 'క ఖ', said: 'క' })).json()).toEqual({ ok: false, missed: [1], heard: 'ka' })
  expect(Object.keys(sent[0].body.questions)).toEqual(['same', 'word0', 'word1'])
  // Urdu can't be spelled out, so what was heard stays as it is.
  expect(await (await call('/api/check', { language: 'ur-IN', meant: 'x y', said: 'క' })).json()).toMatchObject({ heard: 'క' })
})
it('reads a pasted message in its own language, or in the one you ask for', async () => {
  const usual = globalThis.fetch
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => (String(init.body).includes('"name":"read"') ? (sent.push({ url, body: JSON.parse(init.body as string) }), Response.json({ choices: [{ message: { content: '{"language":"kn-IN","text":"ನಾಳೆ"}' } }] })) : usual(url, init)))
  const said = async (body: object) => (await call('/api/read', body)).json()
  // Telugu letters say what they are, so the words stay as they were written.
  expect(await said({ text: 'అన్నం తిన్నావా? ok 🙂 https://x.y/z' })).toEqual({ language: 'te-IN', text: 'అన్నం తిన్నావా? ok', audio: btoa('RIFF') })
  expect(sent.map((s) => s.url.split('/').pop())).toEqual(['text-to-speech'])
  expect(await said({ text: 'naale' })).toMatchObject({ language: 'kn-IN', text: 'ನಾಳೆ' })
  expect(await said({ text: 'అన్నం', language: 'kn-IN' })).toMatchObject({ language: 'kn-IN', text: 'ನಾಳೆ' })
  expect((await call('/api/read', { text: '🙂' })).status).toBe(400)
  expect((await call('/api/read', { text: 'a', language: 'ur-IN' })).status).toBe(400)
})
it('has a sample in ten languages', async () => {
  const e = env({ CALLS_PER_DAY: '50', CALLS_PER_PERSON: '50' })
  expect(SAMPLED).toHaveLength(10)
  for (const code of SAMPLED) expect((await call(`/api/sample?language=${code}`, {}, e)).status).toBe(200)
  expect((await call('/api/sample?language=constructor', {}, e)).status).toBe(400)
})
it('tries again when Sarvam is busy, and keeps the words when one part of a note is lost', async () => {
  const usual = globalThis.fetch
  let busy = 1
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => (busy-- > 0 ? new Response('busy', { status: 429 }) : usual(url, init)))
  expect((await call('/api/say', { language: 'te-IN', text: 'a' })).status).toBe(200)

  const words = Array.from({ length: 60 }, (_, i) => ({ text: `w${i}`, start: i, end: i + 0.5 }))
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => (String(init.body).includes('Line 0: 0 w0') ? new Response('bad', { status: 400 }) : usual(url, init)))
  const { lines } = await (await call('/api/teach', { language: 'te-IN', words })).json() as { lines: { units: unknown[] }[] }
  expect(lines.flatMap((l) => l.units)).toHaveLength(60)
  vi.stubGlobal('fetch', async () => new Response('bad', { status: 400 }))
  expect((await call('/api/teach', { language: 'te-IN', words })).status).toBe(502)
})
it('turns away other sites, bad input, no key, and too many calls', async () => {
  expect((await call('/api/say', {}, env(), 'https://other.test')).status).toBe(403)
  expect((await call('/api/say', { language: 'xx', text: 'a' })).status).toBe(400)
  expect((await call('/api/say', { language: 'ur-IN', text: 'a' })).status).toBe(400)
  expect(await (await call('/api/say', {}, env({ SARVAM_API_KEY: undefined }))).json()).toEqual({ reason: 'off' })
  const e = env()
  for (let i = 0; i < 3; i++) expect((await call('/api/say', { language: 'te-IN', text: 'a' }, e)).status).toBe(200)
  expect((await call('/api/say', { language: 'te-IN', text: 'a' }, e)).status).toBe(429)
  expect(sent).toHaveLength(3)
})
it('says whether the key is in', async () => {
  const ready = async (e: never) => (await (worker.fetch as (r: Request, e: never) => Promise<Response>)(new Request('https://app.test/api/ready'), e)).json()
  expect(await ready(env({ SARVAM_API_KEY: ' k\n' }))).toEqual({ ready: true })
  expect(await ready(env({ SARVAM_API_KEY: ' ' }))).toEqual({ ready: false })
})
it('says so when Sarvam is out of credits, or turns the key away', async () => {
  vi.stubGlobal('fetch', async () => new Response('no credits', { status: 402 }))
  expect(await (await call('/api/say', { language: 'te-IN', text: 'a' })).json()).toEqual({ reason: 'limit', sarvam: 402 })
  vi.stubGlobal('fetch', async () => new Response('bad key', { status: 403 }))
  expect(await (await call('/api/say', { language: 'te-IN', text: 'a' })).json()).toEqual({ reason: 'key', sarvam: 403 })
})

it('sends the demo a piece at a time', async () => {
  const get = async (range?: string) => {
    const res = await (worker.fetch as (r: Request, e: never) => Promise<Response>)(new Request('https://app.test/demo.mp4', { headers: range ? { range } : {} }), env({ ASSETS: { fetch: async () => new Response('0123456789') } }))
    return [res.status, res.headers.get('content-range'), await res.text()]
  }
  expect(await get()).toEqual([200, null, '0123456789'])
  expect(await get('bytes=0-1')).toEqual([206, 'bytes 0-1/10', '01'])
  expect(await get('bytes=7-')).toEqual([206, 'bytes 7-9/10', '789'])
  expect(await get('bytes=-3')).toEqual([206, 'bytes 7-9/10', '789'])
  expect(await get('bytes=20-')).toEqual([416, 'bytes */10', ''])
})

it('makes the front page note once, then keeps it', async () => {
  const e = env()
  const get = () => (worker.fetch as (r: Request, e: never) => Promise<Response>)(new Request('https://app.test/api/front'), e)
  const first = await (await get()).json()
  expect(first).toEqual({ words: [{ text: 'అన్నం', start: 0.1, end: 0.5 }], audio: btoa('RIFF') })
  const asked = sent.length
  expect(await (await get()).json()).toEqual(first)
  expect(sent).toHaveLength(asked)
})
