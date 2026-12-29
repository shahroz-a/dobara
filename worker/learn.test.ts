import { expect, it } from 'vitest'
import { lumped, numbered, parts, readLines, readReplies, shift, spoken } from './learn'
import { timed } from './sarvam'

const words = ['a', 'b', 'c', 'd', 'e']
const covered = (lines: ReturnType<typeof readLines>) => lines.flatMap((l) => l.units).flatMap((u) => Array.from({ length: u.to - u.from + 1 }, (_, i) => u.from + i))
const unit = (from: number, to: number) => ({ from, to, roman: 'r', meaning: 'm' })

it('covers every word once, whatever the model sends', () => {
  const cases = [
    [{ english: '', units: [unit(0, 1), unit(2, 4)] }],
    [{ english: '', units: [unit(0, 1), unit(1, 2)] }, { english: '', units: [unit(4, 9)] }],
    [{ english: '', units: [unit(1, 1), { from: 'x' }, unit(3, 2)] }],
    [], null, [{}],
  ]
  for (const c of cases) expect(covered(readLines(c, words))).toEqual([0, 1, 2, 3, 4])
})
it('keeps three good replies and drops broken ones', () => {
  expect(readReplies([{ text: 'x', roman: 'y', english: 'z' }, { text: '' }, null])).toEqual([{ text: 'x', roman: 'y', english: 'z' }])
  expect(readReplies('no')).toEqual([])
})
it('cuts a long note at the longest pause and loses nothing', () => {
  const w = Array.from({ length: 100 }, (_, i) => ({ start: i + (i >= 30 ? 2 : 0), end: i + 0.9 + (i >= 30 ? 2 : 0) }))
  const p = parts(w)
  expect(p[0]).toEqual([0, 30])
  expect(p.at(-1)![1]).toBe(100)
  p.slice(1).forEach(([a], i) => expect(a).toBe(p[i][1]))
  expect(shift(readLines([], ['a']), 30)[0].units[0]).toMatchObject({ from: 30, to: 30 })
})
it('gives untimed words a share of the gap', () => {
  expect(timed([{ text: 'a', start: 0, end: 1 }, { text: 'b' }, { text: 'c', start: null, end: null }, { text: 'd', start: 3, end: 4 }], 4).map((w) => [w.start, w.end])).toEqual([[0, 1], [1, 2], [2, 3], [3, 4]])
  expect(timed([{ text: 'a' }, { text: ' ' }, { text: 'b' }], 2).map((w) => w.end)).toEqual([1, 2])
})
it('never leaves a whole sentence as one tap', () => {
  const lump = [{ english: 'x', units: [{ from: 0, to: 4, roman: 'v w x y z', meaning: 'm' }] }]
  expect(lumped(lump)).toBe(5)
  expect(readLines(lump, words)[0].units.map((u) => u.roman)).toEqual(['v', 'w', 'x', 'y', 'z'])
  expect(lumped([{ units: [unit(0, 2)] }, {}])).toBe(0)
  expect(lumped(null)).toBe(0)
})
it('shows the model where the speaker paused', () => {
  const said = [{ text: 'a', start: 0, end: 0.5 }, { text: 'b', start: 0.6, end: 1 }, { text: 'c', start: 1.6, end: 2 }]
  expect(numbered(said)).toBe('0: a\n1: b\n(pause)\n2: c')
  expect(spoken(said)).toBe('a b / c')
})
