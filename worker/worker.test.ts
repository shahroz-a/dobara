import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { MAX_SECONDS, type FromServer } from '../src/protocol'
import { readTurn, toHeard, type Turn } from './notes'
import { Sarvam } from './sarvam'
import { Conversation } from './talk'

beforeEach(() => { vi.useFakeTimers(); vi.spyOn(console, 'error').mockImplementation(() => {}) })
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

const lunch = { goal: 'money' as const, label: 'Lunch out', detail: '', amount: 450, said: 'lunch 450', check: '', yes: '', no: '' }
const turn = (t: Partial<Turn>): Turn => ({ items: [], remove: [], reply: 'Aur?', spoken: 'और?', finished: false, ...t })
const flush = () => vi.advanceTimersByTimeAsync(1)

class Ear extends EventTarget {
  sent: unknown[] = []
  send(m: unknown) { this.sent.push(m) }
  close() { this.dispatchEvent(new Event('close')) }
  says(m: object) { this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(m) })) }
}
function setup(think: (n: number) => Turn | Promise<Turn>, sure = 0.95) {
  const ear = new Ear()
  const out: FromServer[] = []
  let n = 0
  const sarvam = {
    listen: async () => ear, think: vi.fn(async (_: { content: string }[]) => think(n++)),
    sure: async (_: string, __: string[], items: unknown[]) => items.map(() => sure),
    speak: vi.fn(async (_: string) => new Blob(['sound']).stream()),
  }
  const closed = vi.fn()
  const talk = new Conversation(sarvam as never, (m) => { if (!(m instanceof Uint8Array)) out.push(m) }, closed)
  const say = async (text: string) => { ear.says({ event: 'transcript.final', text }); await flush() }
  return { ear, out, sarvam, closed, talk, say, start: async () => { void talk.start({ type: 'start', language: 'hinglish', day: 3, week: [] }); await flush() } }
}
const kinds = (out: FromServer[]) => out.map((m) => m.type)

it('greets, writes down what it hears, and says good night', async () => {
  const t = setup((n) => (n ? turn({ finished: true, reply: 'Good night.' }) : turn({ items: [lunch] })))
  await t.start()
  expect(kinds(t.out)).toEqual(['line', 'spoken'])
  await t.say('Lunch 450')
  expect(t.out.find((m) => m.type === 'noted')).toMatchObject({ id: 1, marks: ['lunch 450'], heard: [{ label: 'Lunch out', amount: 450, day: 3, confidence: 0.95 }] })
  await t.say('Bas')
  expect(t.out.at(-1)).toEqual({ type: 'end' })
  expect(t.closed).toHaveBeenCalledOnce()
})

it('tells the model what is noted, and only takes back notes that exist', async () => {
  const t = setup((n) => (n ? turn({ remove: ['nonsense', id()] }) : turn({ items: [lunch] })))
  const id = () => { const m = t.out.find((m) => m.type === 'noted'); return m?.type === 'noted' ? m.heard[0].id : '' }
  await t.start(); await t.say('Lunch 450'); await t.say('Nahi, lunch nahi kiya')
  expect(t.sarvam.think.mock.calls[1][0].findLast((m) => m.content.startsWith('Already'))?.content).toContain(`${id()}: money, Lunch out, 450`)
  expect(t.out.findLast((m) => m.type === 'noted')).toMatchObject({ removed: [id()], heard: [] })
})

it('writes down the last words when finished mid sentence, without another question', async () => {
  const t = setup(() => turn({ items: [lunch] }))
  await t.start()
  t.talk.finish()
  expect(t.ear.sent).toContain('{"event":"end"}')
  await t.say('Lunch 450')
  t.ear.says({ event: 'session.end' }); await flush()
  expect(kinds(t.out)).toEqual(['line', 'spoken', 'line', 'noted', 'end'])
  expect(t.sarvam.speak).toHaveBeenCalledOnce() // only the hello
})

it('ends by itself: after the time limit, and when finished before it connected', async () => {
  const t = setup(() => turn({}))
  await t.start()
  await vi.advanceTimersByTimeAsync(MAX_SECONDS * 1000 + 5000)
  expect(t.out.at(-1)).toEqual({ type: 'end' })
  const u = setup(() => turn({}))
  const started = u.start(); u.talk.finish(); await started; await flush()
  expect(u.out.at(-1)).toEqual({ type: 'end' })
  expect(vi.getTimerCount()).toBe(0)
})

it('skips a reply that is already out of date', async () => {
  let ready = (_: Turn) => {}
  const t = setup((n) => (n ? turn({ reply: 'Second' }) : new Promise<Turn>((r) => { ready = r })))
  await t.start(); await t.say('Lunch'); await t.say('450 rupaye')
  ready(turn({ reply: 'First' })); await flush()
  expect(t.out.flatMap((m) => (m.type === 'line' && m.who === 'app' ? m.text : []))).toEqual(['Aaj ka din kaisa raha?', 'Second'])
})

it('reports a lost line once, whichever part fails', async () => {
  const t = setup(() => { throw new Error('down') })
  await t.start(); await t.say('Lunch 450')
  expect(t.out.filter((m) => m.type === 'problem')).toEqual([{ type: 'problem', reason: 'lost' }])
  const u = setup(() => turn({})); await u.start(); u.ear.close(); await flush()
  expect(u.out.at(-1)).toEqual({ type: 'problem', reason: 'lost' })
})

it('drops notes that make no sense', () => {
  const item = (o: object) => ({ ...lunch, ...o })
  const raw = JSON.stringify({ items: [item({}), item({ amount: 0 }), item({ amount: -5 }), item({ goal: 'crypto' }), item({ label: '' }), item({ amount: 'x' }), item({ goal: 'gym', amount: 45 })], reply: ' ok ' })
  const t = readTurn('```json\n' + raw + '\n```')
  expect(t.items.map((i) => [i.goal, i.amount])).toEqual([['money', 450], ['gym', 1]])
  expect(t).toMatchObject({ reply: 'ok', spoken: 'ok', remove: [], finished: false })
  expect(() => readTurn('sorry')).toThrow()
})

it('asks about anything it could not score', () => {
  const [h] = toHeard([{ ...lunch, check: 'Extra, or part of lunch?', yes: 'Extra', no: 'Part of lunch' }], [], 3, () => 'x')
  expect(h).toMatchObject({ confidence: 0, question: { options: [{ label: 'Extra', keep: true }, { label: 'Part of lunch', keep: false }] } })
})

it('falls back to the bigger model and the other voice, and never sends the key anywhere else', async () => {
  const asked: { url: string; body: { model: string }; key: string }[] = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body))
    asked.push({ url, body, key: (init.headers as Record<string, string>)['api-subscription-key'] })
    if (/conversations/.test(body.model)) return new Response('no', { status: 422 })
    return url.endsWith('/stream') ? new Response('pcm') : Response.json({ choices: [{ message: { content: JSON.stringify(turn({ reply: 'ok' })) } }] })
  })
  const s = new Sarvam({ SARVAM_API_KEY: 'k' })
  expect((await s.think([])).reply).toBe('ok')
  await s.speak('x')
  expect(asked.map((a) => a.body.model)).toEqual(['sarvam-105b-conversations', 'sarvam-105b', 'bulbul:v3'])
  expect(asked.every((a) => a.url.startsWith('https://api.sarvam.ai/') && a.key === 'k')).toBe(true)
})
