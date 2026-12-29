import { expect, it } from 'vitest'
import { after, back, GAPS, knows, standing } from './memory'

const DAY = 86400000
const now = new Date(2026, 11, 29, 15).getTime()

it('keeps a word away longer each time you still know it', () => {
  let t = after(undefined, true, now)
  expect(back(t, now)).toBe('tomorrow')
  for (const days of [3, 7, 16, 35, 80, 80]) {
    const when = t.due + DAY / 2
    t = after(t, true, when)
    expect(Math.round((t.due - when) / DAY)).toBeGreaterThanOrEqual(days - 1)
    expect(GAPS[t.step]).toBe(days)
  }
})
it('changes nothing when you know it early, and starts again when you slip', () => {
  const t = after(after(undefined, true, now), true, now + 2 * DAY)
  expect(after(t, true, now + 2 * DAY)).toBe(t)
  expect(after(t, false, now + 2 * DAY).step).toBe(1)
})
it('lets a word fade when it waits too long', () => {
  const t = after(undefined, true, now)
  expect(standing(undefined, now)).toBe('new')
  expect(standing(t, now)).toBe('known')
  expect(standing(t, now + DAY)).toBe('again')
  expect(knows(t, now + 9 * DAY)).toBe(false)
})
