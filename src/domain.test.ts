import { describe, expect, it } from 'vitest'
import { add, left, perDay, settle, total, type Entry, type Heard } from './domain'
import { TALK, TARGETS, WEEK } from './sample'

const e = (id: string, goal: Entry['goal'], amount: number): Entry => ({ id, goal, amount, label: id, day: 3, source: 'talk' })

describe('settle', () => {
  it('saves what it is sure of and asks about the rest', () => {
    const q = { text: '?', options: [] }
    const heard: Heard[] = [
      { ...e('a', 'money', 1), confidence: 0.8, question: q },
      { ...e('b', 'money', 1), confidence: 0.79, question: q },
      { ...e('c', 'money', 1), confidence: 0.2 },
    ]
    const { saved, ask } = settle(heard)
    expect(saved.map((s) => s.id)).toEqual(['a', 'c'])
    expect(ask.map((s) => s.id)).toEqual(['b'])
    expect(saved[0]).not.toHaveProperty('confidence')
  })
  it('asks at most one question in the sample talk', () => {
    expect(settle(TALK.flatMap((l) => l.heard ?? [])).ask).toHaveLength(1)
  })
})

describe('week', () => {
  it('never counts the same entry twice', () => {
    const once = add([], [e('a', 'money', 50), e('a', 'money', 50)])
    expect(total(add(once, [e('a', 'money', 50)]), 'money')).toBe(50)
  })
  it('says what is left before, at and past each target', () => {
    const t = { money: 1000, gym: 2, home: 1 }
    expect(left([], t)).toEqual({ money: '₹1,000 left', gym: '2 to go', home: '1 to go' })
    const done = [e('m', 'money', 1200), e('g', 'gym', 3), e('h', 'home', 1)]
    expect(left(done, t)).toEqual({ money: '₹200 over', gym: 'Done', home: 'Done' })
  })
  it('shares what is left over the days left', () => {
    expect(perDay([e('m', 'money', 3000)], { ...TARGETS, money: 4000 }, 3)).toBe(330)
    expect(perDay([e('m', 'money', 5000)], TARGETS, 3)).toBe(0)
    expect(perDay([], TARGETS, 0)).toBe(0)
  })
  it('has a sample week that adds up', () => {
    expect(total(WEEK, 'money')).toBe(2350)
  })
})
