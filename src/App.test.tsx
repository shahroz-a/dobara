// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { App } from './App'
import type { Live } from './live'

const server = vi.hoisted(() => ({ live: false, calls: [] as { language: string; week: string[]; show: (l: Live) => void; cancel: () => void; finish: () => void }[] }))
vi.mock('./live', async (real) => ({
  ...(await real<typeof import('./live')>()),
  hasVoice: async () => server.live,
  call: (language: string, _day: number, week: string[]) => {
    const line = { language, week, show: (_: Live) => {}, cancel: vi.fn(), finish: vi.fn() }
    server.calls.push(line)
    return { ...line, subscribe: (l: (live: Live) => void) => { line.show = l }, pause: vi.fn() }
  },
}))

beforeEach(() => {
  localStorage.clear()
  server.live = false; server.calls = []
  vi.useFakeTimers()
  window.matchMedia = (() => ({ matches: false })) as never
})
afterEach(() => { cleanup(); vi.useRealTimers() })

const open = async () => { const app = render(<App />); await act(async () => {}); return app }
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const week = () => within(screen.getByRole('list', { name: 'This week' })).getAllByRole('listitem').map((li) => li.querySelector('.sr')?.textContent)
// Each word sets its own timer after React has drawn the last one, so step through them.
const play = async (steps = 120) => { for (let i = 0; i < steps; i++) await act(() => vi.advanceTimersByTimeAsync(1500)) }

it('goes from the lock screen to an approved morning with no typing', async () => {
  await open()
  click(/How was today/)
  await play() // the talk ends by itself
  expect(week()).toEqual(['₹1,200 left', '1 to go', '1 to go'])
  click('Extra')
  expect(week()[0]).toBe('₹1,000 left')
  click('Edit'); click('Remove Lunch out')
  expect(week()[0]).toBe('₹1,450 left')
  click('Skip ahead')
  expect(screen.getByText('₹480 a day')).toBeTruthy()
  click('Send') // from the lock screen
  click('Swipe up to open')
  expect(screen.getByText('Sent')).toBeTruthy()
  click('Do both')
  expect(screen.queryByRole('button', { name: /^Do/ })).toBeNull()
  click('Start over'); click('Swipe up to open')
  expect(week()[0]).toBe('₹1,650 left')
})

it('keeps what was said when the talk is finished early, and nothing when it is cancelled', async () => {
  await open()
  click(/How was today/); await play(22); click('Finish')
  expect(week()[0]).toBe('₹1,200 left')
  cleanup(); localStorage.clear()
  await open()
  click(/How was today/); await play(22); click('Cancel')
  expect(week()[0]).toBe('₹1,650 left')
  expect(screen.getByRole('button', { name: 'Check in' })).toBeTruthy()
})

it('carries an unanswered question to the morning', async () => {
  await open()
  click(/How was today/); await play()
  click('Skip ahead'); click('Swipe up to open'); click('Part of lunch')
  expect(week()[0]).toBe('₹1,200 left')
  expect(screen.queryByText(/part of lunch/i)).toBeNull()
})

it('reads a screenshot once', async () => {
  await open()
  click('Swipe up to open'); click('Add from a screenshot')
  expect(screen.getByRole('button', { name: 'Add to today' })).toHaveProperty('disabled', true)
  await play(1); click('Add to today')
  expect(week()[0]).toBe('₹1,450 left')
  expect(screen.queryByRole('button', { name: 'Add from a screenshot' })).toBeNull()
})

it('ticks off the call home when the call ends', async () => {
  await open()
  click('Swipe up to open'); click('Family')
  expect(screen.getByText('Last call Tuesday, 12 min')).toBeTruthy()
  fireEvent.click(screen.getByRole('checkbox', { name: 'Ask for the dal recipe' }))
  expect(screen.getByRole('checkbox', { name: 'Ask for the dal recipe' }).getAttribute('aria-checked')).toBe('true')
  click('Call'); await play(4); click('End call')
  expect(screen.getByText(/Last call today, 0:0\d/)).toBeTruthy()
  click('Today')
  expect(week()[2]).toBe('Done')
})

it('tells the week from what was written down', async () => {
  const { container } = await open()
  click('Swipe up to open'); click('Week')
  const line = () => container.querySelector('.story p')?.textContent?.trim()
  expect(line()).toBe('You spent ₹2,350. ₹1,650 is still yours.')
  click('Next')
  expect(line()).toBe('Two gym days. Two more and you’re done.')
  click('Play'); await play(60)
  expect(line()).toBe('Wednesday was the quiet one. Keep one like that.')
  expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
})

it('runs in Hindi, and marks the words it kept', async () => {
  const { container } = await open()
  click(/How was today/); click('हिन्दी')
  let kept = ''
  for (let i = 0; i < 60; i++) { await play(1); kept = [...container.querySelectorAll('.kept')].map((w) => w.textContent).join('') || kept }
  expect(kept).toMatch(/लंच.*जिम.*कल.*चाय/)
})

it('stops moving while paused', async () => {
  const { container } = await open()
  click(/How was today/); click('Pause')
  const before = container.querySelectorAll('.word.in').length
  await play(5)
  expect(container.querySelectorAll('.word.in').length).toBe(before)
  expect(screen.getByText('Paused')).toBeTruthy()
})

it('talks to Sarvam when the server has a voice, and saves what it heard', async () => {
  server.live = true
  const { container } = await open()
  click(/How was today/)
  const [line] = server.calls
  expect(line.week).toContain('Monday: Groceries, ₹1,240')
  expect(screen.getByText('Connecting')).toBeTruthy()
  const heard = { id: 'k-1-0', goal: 'money' as const, label: 'Lunch out', amount: 450, day: 3, source: 'talk' as const, confidence: 0.96 }
  const lines = [{ id: 0, who: 'app' as const, text: 'Aaj ka din kaisa raha?', marks: [] }, { id: 1, who: 'you' as const, text: 'Lunch pe 450 rupaye.', marks: ['lunch pe 450 rupaye'] }]
  act(() => line.show({ lines, hearing: 'aur chai', heard: [heard], turn: 'you' }))
  expect([...container.querySelectorAll('.kept')].map((w) => w.textContent).join('')).toBe('Lunch pe 450 rupaye. ')
  expect(screen.getByText('chai')).toBeTruthy()
  click('Finish')
  expect(line.finish).toHaveBeenCalled()
  act(() => line.show({ lines, hearing: '', heard: [heard], turn: 'ended' }))
  expect(week()[0]).toBe('₹1,200 left')
})

it('says why a talk could not start, and offers the sample', async () => {
  server.live = true
  await open()
  click(/How was today/); click('हिन्दी')
  expect(server.calls.map((c) => c.language)).toEqual(['hinglish', 'hindi'])
  expect(server.calls[0].cancel).toHaveBeenCalled()
  act(() => server.calls[1].show({ lines: [], hearing: '', heard: [], turn: 'ended', problem: 'mic' }))
  expect(screen.getByRole('alert').textContent).toMatch('The microphone is off')
  click('Try again')
  expect(server.calls).toHaveLength(3)
  act(() => server.calls[2].show({ lines: [], hearing: '', heard: [], turn: 'ended', problem: 'lost' }))
  click('Play the sample'); await play()
  expect(week()[0]).toBe('₹1,200 left')
})

it('keeps what was written down when the line drops', async () => {
  server.live = true
  await open()
  click(/How was today/)
  act(() => server.calls[0].show({ lines: [], hearing: '', turn: 'ended', problem: 'lost', heard: [{ id: 'x', goal: 'gym', label: 'Gym', detail: '45 min', amount: 1, day: 3, source: 'talk', confidence: 0.9 }] }))
  expect(week()[1]).toBe('1 to go')
})
