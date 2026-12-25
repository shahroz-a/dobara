import { expect, it } from 'vitest'
import { follow, OPENING } from './live'
import type { FromServer } from './protocol'

const heard = { id: 'a', goal: 'money' as const, label: 'Lunch', amount: 450, day: 3, source: 'talk' as const, confidence: 0.9 }
const run = (...m: FromServer[]) => m.reduce(follow, OPENING)

it('follows a talk turn by turn', () => {
  const live = run(
    { type: 'line', id: 0, who: 'app', text: 'Hello' }, { type: 'spoken' }, { type: 'hearing', text: 'lunch' },
    { type: 'line', id: 1, who: 'you', text: 'Lunch 450' }, { type: 'noted', id: 1, marks: ['Lunch 450'], heard: [heard], removed: [] },
  )
  expect(live).toMatchObject({ turn: 'you', hearing: '', heard: [heard] })
  expect(live.lines.map((l) => l.marks)).toEqual([[], ['Lunch 450']])
  expect(follow(live, { type: 'noted', id: 1, marks: [], heard: [{ ...heard, id: 'b', amount: 400 }], removed: ['a'] }).heard).toMatchObject([{ id: 'b', amount: 400 }])
})

it('does not give the turn back once the talk is closing or over', () => {
  expect(follow({ ...OPENING, turn: 'closing' }, { type: 'spoken' }).turn).toBe('closing')
  expect(follow({ ...OPENING, turn: 'closing' }, { type: 'line', id: 1, who: 'app', text: 'x' }).turn).toBe('closing')
  expect(run({ type: 'end' }, { type: 'spoken' }).turn).toBe('ended')
})
