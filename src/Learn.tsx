import { useEffect, useMemo, useState } from 'react'
import { cut, player, span } from './audio'
import { Deck, type Face } from './Deck'
import { after, back, choose, keyOf, knows, linesOf, type Heard, type Memory } from './memory'
import { SayScreen } from './Say'
import type { Note } from './store'
import type { Reply } from './types'

const wordSound = (w: Heard) => cut(w.note.audio, ...span(w.note.words, w.note.seconds, w.unit))
const lineSound = (note: Note, line: number) => {
  const u = note.lines[line].units
  return cut(note.audio, ...span(note.words, note.seconds, { from: u[0].from, to: u[u.length - 1].to }))
}
const lineOf = (note: Note, line: number): Reply => {
  const { units, english } = note.lines[line]
  return { text: note.words.slice(units[0].from, units[units.length - 1].to + 1).map((w) => w.text).join(' '), roman: units.map((u) => u.roman).join(' '), english }
}

interface Props {
  from: Heard[]
  /** Everything learned so far, once through, instead of what's next. */
  revise?: boolean
  memory: Memory
  save: (m: Memory) => void
  close: () => void
  more: () => void
  /** Hears the note again, without the English. */
  test?: () => void
}

/** Words, then the sentences they came from, then you say one. All of it in the voice that said it. */
export function LearnScreen({ from, revise, memory, save, close, more, test }: Props) {
  // Settled once: the cards don't change under you.
  const [now] = useState(Date.now)
  const [before] = useState(memory)
  const chosen = useMemo(() => (revise ? from.filter((w) => before.words[w.key]) : choose(from, before, now)), [])
  const lines = useMemo(() => (revise ? [] : linesOf(chosen)), [])
  const faces = useMemo((): Face[] => [
    ...chosen.map((w) => ({ id: w.key, roman: w.unit.roman, native: w.text, language: w.note.language, meaning: w.unit.meaning, fresh: !before.words[w.key], play: (rate?: number) => player.play(wordSound(w), rate) })),
    ...lines.map(({ note, line }) => { const l = lineOf(note, line); return { id: keyOf(note.language, l.text), roman: l.roman, native: l.text, language: note.language, meaning: l.english, line: true, play: (rate?: number) => player.play(lineSound(note, line), rate) } }),
  ], [])
  const [at, setAt] = useState<'cards' | 'say' | 'done'>('cards')
  useEffect(() => () => player.stop(), [])

  const put = (id: string, trace = before.words[id]) => {
    if (!chosen.some((w) => w.key === id)) return
    const words = { ...memory.words, [id]: trace }
    if (!trace) delete words[id]
    save({ words })
  }
  const talk = lines[0]

  if (at === 'cards') return (
    <div className="screen">
      <Deck faces={faces} close={close} hint={!Object.keys(before.words).length} knew={(id, slipped) => put(id, after(before.words[id], !slipped, now))} undo={(id) => put(id)} done={() => setAt(talk ? 'say' : 'done')} />
    </div>
  )
  if (at === 'say') return <SayScreen reply={lineOf(talk.note, talk.line)} language={talk.note.language} back={close} own={lineSound(talk.note, talk.line)} next={() => setAt('done')} />

  const count = (m: Memory) => from.filter((w) => knows(m.words[w.key], now)).length
  const [was, is] = [count(before), count(memory)]
  const left = choose(from, memory, now).length
  return (
    <div className="screen">
      <main className="finish">
        <h1>{is > was ? `${is - was} more ${is - was === 1 ? 'word is' : 'words are'} yours.` : 'Still with you.'}</h1>
        <Progress is={is} was={was} of={from.length} what={test ? 'words in this note' : undefined} />
        <ul>{chosen.map((w) => memory.words[w.key] && <li key={w.key} className="row side"><span>{w.unit.roman}</span><span className="note">{back(memory.words[w.key], now)}</span></li>)}</ul>
        <p className="note">Each one comes back just before you’d forget it, and later every time you still know it.</p>
      </main>
      <footer className="actions">
        {!revise && left > 0 ? <button className="main" onClick={more}>{left} more</button> : test && is === from.length && <button className="main" onClick={test}>Hear it without the English</button>}
        <button className="plain" onClick={close}>Done</button>
      </footer>
    </div>
  )
}

/** How much of it is yours. The part you just won is drawn in as you look. */
export function Progress({ is, of, was = is, what = 'words' }: { is: number; of: number; was?: number; what?: string }) {
  const [shown, setShown] = useState(was)
  useEffect(() => { const t = setTimeout(() => setShown(is), 250); return () => clearTimeout(t) }, [is])
  return (
    <div className="progress">
      <p><span className="num">{is}</span> of {of} {what}</p>
      <span className="bar" aria-hidden="true"><i style={{ transform: `scaleX(${of ? shown / of : 0})` }} /></span>
    </div>
  )
}
