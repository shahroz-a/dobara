import { expect, it } from 'vitest'
import { breaths, laidOut, notesSchema, parts, readLines, readReplies, shift, spoken } from './learn'
import { timed } from './sarvam'

const at = (text: string, start: number, end = start + 0.4) => ({ text, start, end })
const words = [at('a', 0), at('b', 0.45), at('c', 1.3), at('d', 1.75), at('e', 2.2)]

it('breaks lines where the speaker paused, and cuts a long breath', () => {
  expect(breaths(words)).toEqual([[0, 2], [2, 5]])
  expect(breaths([at('a?', 0), at('b', 0.4)])).toEqual([[0, 1], [1, 2]])
  // With punctuation, a short pause mid-sentence is only a breath.
  expect(breaths([at('a,', 0), at('b?', 0.8), at('c', 1.2)])).toEqual([[0, 2], [2, 3]])
  const long = Array.from({ length: 26 }, (_, i) => at('w', i * 0.5))
  const cut = breaths(long)
  expect(cut[0][0]).toBe(0)
  expect(cut.at(-1)![1]).toBe(26)
  cut.forEach(([a, b], i) => { expect(b - a).toBeLessThanOrEqual(10); expect(b - a).toBeGreaterThan(1); if (i) expect(a).toBe(cut[i - 1][1]) })
  expect(breaths([])).toEqual([])
  expect(spoken(words)).toBe('a b / c d e')
  expect(laidOut(words)).toBe('Line 0: 0 a, 1 b\nLine 1: 2 c, 3 d, 4 e')
})
it('makes every word its own tap, whatever the model sends', () => {
  const good = readLines({ words: { 0: { roman: 'r', meaning: 'm' } }, lines: { 0: { literal: 'x', natural: 'One.' }, 1: { natural: 'Two.' } } }, words)
  expect(good.map((l) => [l.english, l.units.map((u) => u.roman).join(' ')])).toEqual([['One.', 'r b'], ['Two.', 'c d e']])
  for (const raw of [{}, { words: null, lines: 'x' }, { words: [], lines: [5] }, { words: { 0: null, 9: {} } }]) expect(readLines(raw, words).flatMap((l) => l.units).map((u) => u.from)).toEqual([0, 1, 2, 3, 4])
})
it('asks for exactly the words and lines it sent', () => {
  expect(JSON.stringify(notesSchema(2, 1))).toContain('"required":["0","1"]')
})
it('keeps the good replies and drops broken ones', () => {
  const reply = { text: 'x', roman: 'y', english: 'z' }
  expect(readReplies({ answer: reply, question: { text: '' }, close: { ...reply, text: 'x/y' } })).toEqual([reply])
  expect(readReplies({})).toEqual([])
})
it('cuts a long note at the longest pause and loses nothing', () => {
  const w = Array.from({ length: 100 }, (_, i) => ({ start: i + (i >= 30 ? 2 : 0), end: i + 0.9 + (i >= 30 ? 2 : 0) }))
  const p = parts(w)
  expect(p[0]).toEqual([0, 30])
  expect(p.at(-1)![1]).toBe(100)
  p.slice(1).forEach(([a], i) => expect(a).toBe(p[i][1]))
  expect(shift(readLines({}, [at('a', 0)]), 30)[0].units[0]).toMatchObject({ from: 30, to: 30 })
})
it('gives untimed words a share of the gap', () => {
  expect(timed([{ text: 'a', start: 0, end: 1 }, { text: 'b' }, { text: 'c', start: null, end: null }, { text: 'd', start: 3, end: 4 }], 4).map((w) => [w.start, w.end])).toEqual([[0, 1], [1, 2], [2, 3], [3, 4]])
  expect(timed([{ text: 'a' }, { text: ' ' }, { text: 'b' }], 2).map((w) => w.end)).toEqual([1, 2])
})
