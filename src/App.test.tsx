// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const played: (number | undefined)[][] = []
let next: () => Promise<{ stop: () => Promise<Blob>; cancel: () => void }>
vi.mock('./audio', async (real) => ({
  ...(await real<object>()),
  decode: async (b: Blob) => { if (b.type === 'text/plain') throw new Error(); return new Float32Array(16000 * 3) },
  cut: (_: ArrayBuffer, from: number, to: number) => ({ from, to }),
  player: { play: (piece: { from: number; to: number }, rate?: number) => { played.push([piece.from, piece.to, rate]) }, stop: () => {}, ready: () => {} },
  record: () => next(),
}))
/** Stands in for the microphone: the test says when someone has spoken. */
let speak: (sound: Float32Array) => void
let closed = 0
vi.mock('./live', async (real) => ({ ...(await real<object>()), listen: async (piece: typeof speak) => { if (!mic) throw new Error(); speak = piece; return { stop: () => { closed++ } } } }))
let mic = true
const { App } = await import('./App')
const { howTo } = await import('./howTo')
const { Landing } = await import('./Landing')
const { timedBy } = await import('./audio')

const lesson = {
  lines: [{ english: 'Have you eaten?', units: [{ from: 0, to: 0, roman: 'annam', meaning: 'rice, a meal' }, { from: 1, to: 1, roman: 'tinnava', meaning: 'did you eat' }] }],
  replies: [{ text: 'తిన్నాను', roman: 'tinnanu', english: 'I have eaten' }],
}
let answers: Record<string, () => Response>
beforeEach(() => {
  played.length = 0
  history.replaceState(null, '', '/')
  localStorage.clear()
  next = async () => ({ stop: async () => new Blob(['a'], { type: 'audio/mp4' }), cancel: () => {} })
  answers = {
    '/api/hear': () => Response.json({ language: 'te-IN', words: [{ text: 'అన్నం', start: 0.5, end: 1 }, { text: 'తిన్నావా?', start: 1.02, end: 1.6 }] }),
    '/api/teach': () => Response.json(lesson),
    '/api/say': () => new Response('a'),
    '/api/check': () => Response.json({ ok: true, missed: [], heard: '' }),
    '/api/phrase': () => Response.json({ text: 'వస్తాను', roman: 'vastanu', english: 'I will come' }),
  }
  vi.stubGlobal('fetch', async (url: string) => answers[url.split('?')[0]]())
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
})
afterEach(cleanup)

const swipe = (by: number) => {
  const card = document.querySelector('.slide')!
  const at = (type: string, clientX: number) => fireEvent(card, Object.assign(new MouseEvent(type, { bubbles: true, clientX }), { pointerId: 1 }))
  at('pointerdown', 0)
  at('pointermove', by)
  at('pointerup', by)
}
const add = async (type = 'audio/ogg') => {
  render(<App />)
  fireEvent.change(await screen.findByLabelText('Choose a voice note'), { target: { files: [new File(['x'], 'note.opus', { type })] } })
}

it('turns a note into words you can tap to hear again', async () => {
  await add()
  fireEvent.click(await screen.findByRole('button', { name: 'annam' }))
  screen.getByText('rice, a meal')
  expect(played.at(-1)![0]).toBeCloseTo(0.44)
  expect(played.at(-1)![1]).toBeCloseTo(1.02)
  fireEvent.click(screen.getByRole('button', { name: 'Slowly' }))
  expect(played.at(-1)![2]).toBe(0.6)
  fireEvent.click(screen.getByRole('button', { name: 'Show their script' }))
  screen.getByRole('button', { name: 'అన్నం' })
  fireEvent.click(screen.getByRole('button', { name: 'తిన్నావా?' }))
  screen.getByText('తిన్నావా')
})
it('puts the words you keep on the first cards', async () => {
  await add()
  fireEvent.click(await screen.findByRole('button', { name: 'tinnava' }))
  fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
  screen.getByRole('button', { name: 'Kept' })
  fireEvent.click(screen.getByRole('button', { name: 'Back' }))
  // Kept words come first.
  fireEvent.click(await screen.findByRole('button', { name: 'Learn 2 words' }))
  await screen.findByText('did you eat')
})
it('practises a reply and shares your own voice', async () => {
  const share = vi.fn(async (_: { files: File[] }) => {})
  Object.assign(navigator, { canShare: () => true, share })
  await add()
  fireEvent.click(await screen.findByRole('button', { name: /tinnanu/ }))
  fireEvent.click(await screen.findByRole('button', { name: 'Say it' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Done' }))
  await screen.findByText('They’d understand you')
  fireEvent.click(screen.getByRole('button', { name: 'Send it' }))
  await vi.waitFor(() => expect(share.mock.calls[0][0].files[0].name).toBe('reply.m4a'))
})
it('shows what it heard and the word to fix when a try misses', async () => {
  answers['/api/check'] = () => Response.json({ ok: false, missed: [0], heard: 'vasta' })
  await add()
  fireEvent.change(await screen.findByLabelText(/Something else/), { target: { value: 'coming soon' } })
  fireEvent.click(screen.getByRole('button', { name: 'Say this' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Say it' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Done' }))
  await screen.findByText('Not quite yet')
  screen.getByText(/It sounded like “vasta”/)
  fireEvent.click(screen.getByRole('button', { name: 'vastanu' }))
  await vi.waitFor(() => expect(played.at(-1)![2]).toBe(0.8))
  screen.getByRole('button', { name: 'Say it again' })
})
it('offers a sample in a language you pick, until there is a real note', async () => {
  const asked: string[] = []
  answers['/api/sample'] = () => new Response('a', { headers: { 'content-type': 'audio/wav' } })
  vi.stubGlobal('fetch', async (url: string) => { asked.push(url); return answers[url.split('?')[0]]() })
  render(<App />)
  const languages = [...((await screen.findByLabelText('Try a sample')) as HTMLSelectElement).options].slice(1).map((o) => o.text)
  expect(languages).toEqual([...languages].sort())
  fireEvent.change(screen.getByLabelText('Try a sample'), { target: { value: 'ta-IN' } })
  fireEvent.click(await screen.findByRole('button', { name: 'Back' }))
  await screen.findByText(/Sample, a computer voice/)
  expect(asked.slice(0, 2)).toEqual(['/api/sample?language=ta-IN', '/api/hear?language=ta-IN'])
  screen.getByLabelText('Try a sample')
  fireEvent.change(screen.getByLabelText('Choose a voice note'), { target: { files: [new File(['x'], 'note.opus')] } })
  fireEvent.click(await screen.findByRole('button', { name: 'Back' }))
  await screen.findByText('Saved')
  expect(screen.queryByLabelText('Try a sample')).toBeNull()
})
it('says plainly what went wrong', async () => {
  answers['/api/hear'] = () => Response.json({ reason: 'off' }, { status: 503 })
  await add()
  await screen.findByText('The voice service isn’t connected yet.')
  cleanup()
  await add('text/plain')
  await screen.findByText(/That file didn’t open/)
  mic = false
  fireEvent.click(screen.getByRole('button', { name: 'Record live' }))
  await screen.findByText(/needs the microphone/)
  mic = true
})
it('reads a pasted message out loud, with its own words', async () => {
  const asked: unknown[] = []
  answers['/api/read'] = () => Response.json({ language: 'te-IN', text: 'అన్నం తిన్నావా ?', audio: btoa('a') })
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => { if (url === '/api/read') asked.push(JSON.parse(init.body as string)); return answers[url.split('?')[0]]() })
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Paste text' }))
  fireEvent.change(await screen.findByLabelText('Text to read out loud'), { target: { value: 'annam tinnava?' } })
  fireEvent.change(screen.getByLabelText('Language to read it in'), { target: { value: 'te-IN' } })
  fireEvent.click(screen.getByRole('button', { name: 'Read it out loud' }))
  await screen.findByRole('button', { name: 'annam' })
  expect(asked).toEqual([{ text: 'annam tinnava?', language: 'te-IN' }])
  expect(played).toEqual([[0, 3, 1]])
  fireEvent.click(screen.getByRole('button', { name: 'annam' }))
  expect(played.at(-1)![0]).toBeCloseTo(0.44)
  fireEvent.click(screen.getByRole('button', { name: 'Back' }))
  await screen.findByText(/Pasted, a computer voice/)
})
it('shows each line while someone talks, and keeps them when you are done', async () => {
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Record live' }))
  await screen.findByText('Go on, I’m listening.')
  speak(new Float32Array(16000 * 2))
  fireEvent.click(await screen.findByRole('button', { name: 'annam' }))
  screen.getByText('rice, a meal')
  fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
  speak(new Float32Array(16000 * 2))
  await vi.waitFor(() => expect(screen.getAllByText('Have you eaten?')).toHaveLength(2))
  // The second sentence sits after the first, in the words and in the sound.
  fireEvent.click(screen.getAllByRole('button', { name: 'annam' })[1])
  expect(played.at(-1)![0]).toBeCloseTo(2.74)
  expect(screen.queryByText('Say something back')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Close' }))
  fireEvent.click(screen.getByRole('button', { name: 'Done' }))
  await screen.findByText('Say something back')
  expect(closed).toBe(1)
  fireEvent.click(screen.getByRole('button', { name: 'Back' }))
  await screen.findByRole('button', { name: 'Learn 2 words' })
})
it('swipes through words, then the sentence, then you say it, and brings them back', async () => {
  // The next card waits behind this one, so look only at the one on top.
  const top = { selector: '.slide *' }
  await add()
  fireEvent.click(await screen.findByRole('button', { name: 'Learn 2 words' }))
  // New words come open, with their voice.
  await screen.findByText('New word')
  screen.getByText('rice, a meal', top)
  expect(played.at(-1)![0]).toBeCloseTo(0.44)
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  await screen.findByText('did you eat', top)
  fireEvent.keyDown(window, { key: 'ArrowRight' })
  // Then closed. Left shows what it means, and brings it round again.
  await screen.findByText(/^Swipe right if you know it/)
  expect(screen.queryByText('rice, a meal', top)).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Not yet' }))
  screen.getByText('rice, a meal', top)
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  await screen.findByText('tinnava', top)
  swipe(120)
  // A right swipe without looking says what it was, and can be taken back.
  await screen.findByText('Do you understand it?')
  screen.getByText(/tinnava means “did you eat”/)
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  await screen.findByText('tinnava', top)
  swipe(20)
  screen.getByText('tinnava', top)
  swipe(120)
  await screen.findByText('annam tinnava', top)
  fireEvent.click(screen.getByRole('button', { name: 'I know it' }))
  await screen.findByText('annam', top)
  fireEvent.click(screen.getByRole('button', { name: 'I know it' }))
  await screen.findByText('Now you say it')
  fireEvent.click(screen.getByRole('button', { name: 'Say it' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Done' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Next' }))
  await screen.findByText('2 more words are yours.')
  expect(screen.getAllByText('tomorrow')).toHaveLength(2)
  fireEvent.click(screen.getByRole('button', { name: 'Hear it without the English' }))
  await screen.findByRole('button', { name: 'Show the English' })
  expect(screen.queryByText('Have you eaten?')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Back' }))
  await screen.findByText('Say something back')
  fireEvent.click(screen.getByRole('button', { name: 'Back' }))
  await screen.findByText(/All done for today/)
  fireEvent.click(screen.getByRole('button', { name: 'Revise all' }))
  await screen.findByText('Do you know it?')
})
it('stops listening when you go back, and keeps what was said', async () => {
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Record live' }))
  await screen.findByText('Go on, I’m listening.')
  speak(new Float32Array(16000 * 2))
  await screen.findByRole('button', { name: 'annam' })
  fireEvent.click(screen.getByRole('button', { name: 'Back' }))
  await screen.findByText('Saved')
  expect(closed).toBe(2)
})
it('tells each phone how to get a note out of WhatsApp', () => {
  expect(howTo('iPhone')).toMatch(/Save to Files/)
  expect(howTo('Linux; Android 16')).toMatch(/home screen/)
})

it('opens the sample the landing page asked for', async () => {
  answers['/api/sample'] = () => new Response('a')
  history.replaceState(null, '', '/app?try=te-IN')
  render(<App />)
  await screen.findByRole('button', { name: 'annam' })
  expect(location.pathname + location.search).toBe('/app')
})

it('shows what it does before you open it', async () => {
  const words = Array.from({ length: 12 }, (_, i) => ({ text: 'x', start: i, end: i + 0.8 }))
  vi.stubGlobal('fetch', async (url: string) => (url === '/api/front' ? Response.json({ words, audio: btoa('a') }) : new Response('a')))
  render(<Landing />)
  // The cards wait for you: nothing plays by itself.
  expect(played).toHaveLength(0)
  screen.getByText(/^Swipe right if you know it/)
  fireEvent.click(screen.getByRole('button', { name: 'Not yet' }))
  screen.getByText('water', { selector: '.means' })
  fireEvent.click(screen.getByRole('button', { name: 'baadige' }))
  await vi.waitFor(() => expect(played.at(-1)![0]).toBeCloseTo(8.94))
  fireEvent.click(screen.getByRole('button', { name: 'Mother' }))
  screen.getByText('a round sweet')
  fireEvent.click(screen.getByRole('button', { name: 'ghar' }))
  screen.getByText('home')
  await vi.waitFor(() => expect(played.at(-1)![0]).toBeCloseTo(7.529))
  screen.getByText('Not quite yet')
  fireEvent.click(screen.getByRole('button', { name: 'Second try' }))
  screen.getByText('They’d understand you')
  expect(screen.getByRole('link', { name: /Tamil/ }).getAttribute('href')).toBe('/app?try=ta-IN')
})

it('shares the note out when Sarvam hears a different number of words', () => {
  const w = (text: string, start = 0, end = 0) => ({ text, start, end })
  expect(timedBy([w('ab'), w('ab')], [w('abab', 1, 3)])).toEqual([w('ab', 1, 2), w('ab', 2, 3)])
  expect(timedBy([w('a')], [w('b', 1, 2)])).toEqual([w('a', 1, 2)])
})
