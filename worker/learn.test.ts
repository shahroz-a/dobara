import { expect, it } from 'vitest'
import { numbered, parts, readLines, readReplies, shift, spoken, wordsSchema } from './learn'
import { timed } from './sarvam'

const words = ['a', 'b', 'c', 'd', 'e']
const covered = (lines: ReturnType<typeof readLines>) => lines.flatMap((l) => l.units).flatMap((u) => Array.from({ length: u.to - u.from + 1 }, (_, i) => u.from + i))
const word = (roman: string, sentence = '') => ({ roman, meaning: 'm', sentence })

it('makes every word its own tap, whatever the model sends', () => {
  const good = readLines({ 0: word('r'), 1: word('s', 'One.'), 2: word('t'), 3: word('u'), 4: word('v', 'Two.') }, words)
  expect(good.map((l) => [l.english, l.units.map((u) => u.roman).join(' ')])).toEqual([['One.', 'r s'], ['Two.', 't u v']])
  for (const raw of [{ 1: word('x', 'Half.') }, { 9: word('z') }, [], null, 'no', { 0: null, 2: { roman: 5 } }]) expect(covered(readLines(raw, words))).toEqual([0, 1, 2, 3, 4])
  expect(readLines(null, words)[0].units[0]).toEqual({ from: 0, to: 0, roman: 'a', meaning: '' })
})
it('asks for exactly the words it sent', () => {
  expect(JSON.stringify(wordsSchema(2))).toContain('"required":["0","1"]')
})
it('keeps the good replies and drops broken ones', () => {
  const reply = { text: 'x', roman: 'y', english: 'z' }
  expect(readReplies({ answer: reply, question: { text: '' }, love: null })).toEqual([reply])
  expect(readReplies({})).toEqual([])
})
it('cuts a long note at the longest pause and loses nothing', () => {
  const w = Array.from({ length: 100 }, (_, i) => ({ start: i + (i >= 30 ? 2 : 0), end: i + 0.9 + (i >= 30 ? 2 : 0) }))
  const p = parts(w)
  expect(p[0]).toEqual([0, 30])
  expect(p.at(-1)![1]).toBe(100)
  p.slice(1).forEach(([a], i) => expect(a).toBe(p[i][1]))
  expect(shift(readLines({}, ['a']), 30)[0].units[0]).toMatchObject({ from: 30, to: 30 })
})
it('gives untimed words a share of the gap', () => {
  expect(timed([{ text: 'a', start: 0, end: 1 }, { text: 'b' }, { text: 'c', start: null, end: null }, { text: 'd', start: 3, end: 4 }], 4).map((w) => [w.start, w.end])).toEqual([[0, 1], [1, 2], [2, 3], [3, 4]])
  expect(timed([{ text: 'a' }, { text: ' ' }, { text: 'b' }], 2).map((w) => w.end)).toEqual([1, 2])
})
it('shows the model where the speaker paused', () => {
  const said = [{ text: 'a', start: 0, end: 0.5 }, { text: 'b', start: 0.6, end: 1 }, { text: 'c', start: 1.6, end: 2 }]
  expect(numbered(said)).toBe('0: a\n1: b\n(pause)\n2: c')
  expect(spoken(said)).toBe('a b / c')
})
