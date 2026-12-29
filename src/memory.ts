import type { Note } from './store'
import type { Unit } from './types'

/** How well a word sits: each time you still know it when it comes back, it climbs a step and stays away longer. */
export interface Trace { step: number; due: number }
export interface Memory { words: Record<string, Trace> }

const DAY = 86400000
/** Days until a word comes back, by step. Just before most people would lose it. */
export const GAPS = [0, 1, 3, 7, 16, 35, 80]

const midnight = (t: number) => new Date(t).setHours(0, 0, 0, 0)
export const bare = (word: string) => word.replace(/^[“"'‘(]+|[,.?!।”"'’):;]+$/gu, '')

export const keyOf = (language: string, text: string) => `${language} ${bare(text).toLowerCase()}`

/** What an answer does to a word. A slip brings it back tomorrow. Knowing it early changes nothing: only remembering counts. */
export function after(was: Trace | undefined, right: boolean, now: number): Trace {
  if (was && right && was.step > 0 && now < was.due) return was
  const step = right ? Math.min((was?.step ?? 0) + 1, GAPS.length - 1) : 1
  return { step, due: midnight(now) + GAPS[step] * DAY }
}

export type Standing = 'new' | 'known' | 'again' | 'faded'
/** A word is still yours for a while after it's due, then it fades. */
export function standing(t: Trace | undefined, now: number): Standing {
  if (!t?.step) return 'new'
  if (now < t.due) return 'known'
  return now < t.due + GAPS[t.step] * DAY ? 'again' : 'faded'
}
export const knows = (t: Trace | undefined, now: number) => ['known', 'again'].includes(standing(t, now))

/** One word someone said to you, and where they said it. */
export interface Heard { key: string; text: string; unit: Unit; note: Note; line: number }

/** Every different word in these notes, in the order they were said. A word you marked comes from the note you marked it in. */
export function wordsIn(notes: Note[], language: string): Heard[] {
  const all = new Map<string, Heard>()
  for (const note of notes) {
    if (note.language !== language) continue
    note.lines.forEach((l, line) => l.units.forEach((unit) => {
      const text = note.words.slice(unit.from, unit.to + 1).map((w) => bare(w.text)).join(' ')
      const key = keyOf(language, text)
      // “Lift” in a Kannada message is still lift: nothing to learn there.
      const same = unit.meaning.toLowerCase().split(/[,;/]/).some((m) => m.trim() === unit.roman.toLowerCase())
      if (unit.meaning && !same && (!all.has(key) || note.kept.includes(unit.from))) all.set(key, { key, text, unit, note, line })
    }))
  }
  return [...all.values()]
}

/** New words in one sitting. More than this and none of them stay. */
export const NEW_AT_ONCE = 5

/** The words for one sitting: what is about to slip first, then a few new ones, the ones you marked before the rest. */
export function choose(words: Heard[], memory: Memory, now: number, most = NEW_AT_ONCE): Heard[] {
  const at = (w: Heard) => standing(memory.words[w.key], now)
  const again = words.filter((w) => ['again', 'faded'].includes(at(w))).sort((a, b) => memory.words[a.key].due - memory.words[b.key].due).slice(0, 6)
  const fresh = words.filter((w) => at(w) === 'new')
  const marked = fresh.filter((w) => w.note.kept.includes(w.unit.from))
  return [...again, ...marked, ...fresh.filter((w) => !marked.includes(w))].slice(0, Math.max(most, again.length))
}

/** The sentences these words were said in, shortest first: from words to whole lines. */
export function linesOf(chosen: Heard[], most = 3): { note: Note; line: number }[] {
  const all = new Map(chosen.map((w) => [`${w.note.id}.${w.line}`, { note: w.note, line: w.line }]))
  const size = (l: { note: Note; line: number }) => l.note.lines[l.line].units.length
  return [...all.values()].filter((l) => size(l) > 1 && l.note.lines[l.line].english).sort((a, b) => size(a) - size(b)).slice(0, most)
}

/** When a word comes back, in words. */
export function back(t: Trace, now: number): string {
  const days = Math.round((midnight(t.due) - midnight(now)) / DAY)
  return days <= 0 ? 'today' : days === 1 ? 'tomorrow' : days < 14 ? `in ${days} days` : days < 60 ? `in ${Math.round(days / 7)} weeks` : `in ${Math.round(days / 30)} months`
}

const PLACE = 'dobara.memory'
/** Kept in this browser, like the recordings. */
export const recall = (): Memory => { try { return { words: {}, ...JSON.parse(localStorage.getItem(PLACE) ?? '{}') } } catch { return { words: {} } } }
export const remember = (m: Memory) => { try { localStorage.setItem(PLACE, JSON.stringify(m)) } catch { /* a private window forgets */ } }
