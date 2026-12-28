import { afterEach, beforeEach, expect, it, vi } from 'vitest'

vi.mock('cloudflare:workers', () => ({ DurableObject: class { constructor(public ctx: unknown, public env: unknown) {} } }))
const { default: worker, Meter } = await import('./index')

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
    if (url.endsWith('/v2/systemone')) return Response.json({ answers: { same: { noul: 0.8 } } })
    if (url.endsWith('/text-to-speech')) return Response.json({ audios: [btoa('RIFF')] })
    const name = body.response_format.json_schema?.name
    return Response.json({ choices: [{ message: { content: JSON.stringify(name === 'replies' ? { replies: [{ text: 'అవును', roman: 'avunu', english: 'yes' }] } : { lines: [{ english: 'Rice', units: [{ from: 0, to: 0, roman: 'annam', meaning: 'rice' }] }] }) } }] })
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
  expect(await (await call('/api/check', { language: 'te-IN', meant: 'a', said: 'a' })).json()).toEqual({ understood: 0.8 })
  expect((await call('/api/say', { language: 'te-IN', text: 'a' })).headers.get('content-type')).toBe('audio/wav')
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
it('says so when Sarvam is out of credits', async () => {
  vi.stubGlobal('fetch', async () => new Response('no credits', { status: 402 }))
  expect(await (await call('/api/say', { language: 'te-IN', text: 'a' })).json()).toEqual({ reason: 'limit' })
})
