// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { App } from './App'

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
  window.matchMedia = (() => ({ matches: false })) as never
})
afterEach(() => { cleanup(); vi.useRealTimers() })

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const week = () => within(screen.getByRole('list', { name: 'This week' })).getAllByRole('listitem').map((li) => li.querySelector('.sr')?.textContent)
// Each word sets its own timer after React has drawn the last one, so step through them.
const play = async (steps = 120) => { for (let i = 0; i < steps; i++) await act(() => vi.advanceTimersByTimeAsync(1500)) }

it('goes from the lock screen to an approved morning with no typing', async () => {
  render(<App />)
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
  render(<App />)
  click(/How was today/); await play(22); click('Finish')
  expect(week()[0]).toBe('₹1,200 left')
  cleanup(); localStorage.clear()
  render(<App />)
  click(/How was today/); await play(22); click('Cancel')
  expect(week()[0]).toBe('₹1,650 left')
  expect(screen.getByRole('button', { name: 'Check in' })).toBeTruthy()
})

it('carries an unanswered question to the morning', async () => {
  render(<App />)
  click(/How was today/); await play()
  click('Skip ahead'); click('Swipe up to open'); click('Part of lunch')
  expect(week()[0]).toBe('₹1,200 left')
  expect(screen.queryByText(/part of lunch/i)).toBeNull()
})

it('reads a screenshot once', async () => {
  render(<App />)
  click('Swipe up to open'); click('Add from a screenshot')
  expect(screen.getByRole('button', { name: 'Add to today' })).toHaveProperty('disabled', true)
  await play(1); click('Add to today')
  expect(week()[0]).toBe('₹1,450 left')
  expect(screen.queryByRole('button', { name: 'Add from a screenshot' })).toBeNull()
})

it('ticks off the call home when the call ends', async () => {
  render(<App />)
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
  const { container } = render(<App />)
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
  const { container } = render(<App />)
  click(/How was today/); click('हिन्दी')
  let kept = ''
  for (let i = 0; i < 60; i++) { await play(1); kept = [...container.querySelectorAll('.kept')].map((w) => w.textContent).join('') || kept }
  expect(kept).toMatch(/लंच.*जिम.*कल.*चाय/)
})

it('stops moving while paused', async () => {
  const { container } = render(<App />)
  click(/How was today/); click('Pause')
  const before = container.querySelectorAll('.word.in').length
  await play(5)
  expect(container.querySelectorAll('.word.in').length).toBe(before)
  expect(screen.getByText('Paused')).toBeTruthy()
})
