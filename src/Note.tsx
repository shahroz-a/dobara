import { useEffect, useRef, useState } from 'react'
import { cut, player, span } from './audio'
import { phrase, why } from './api'
import { Back, Close, Pause, Play } from './icons'
import { NEW_AT_ONCE } from './memory'
import type { Note } from './store'
import { LANGUAGES, languageName, type Reply, type Unit } from './types'

interface Props {
  note: Note
  back: () => void
  keep: (first: number) => void
  relearn: (language: string) => void
  reply: (r: Reply) => void
  remove: () => void
  /** Starts by itself. */
  play?: boolean
  /** The microphone is open and lines are still coming. */
  live?: () => void
  /** Different words here, and how many of them you know. */
  count?: number
  known?: number
  learn?: () => void
  /** The English waits until you ask for it. */
  test?: boolean
  hide?: () => void
}

/** The comma or question mark after a word, for the Latin spelling. */
const mark = (word: string) => (/[,.?!।]$/.exec(word)?.[0] ?? '').replace('।', '.')
const bare = (word: string) => word.replace(/[,.?!।]+$/, '')

export function NoteScreen({ note, back, keep, relearn, reply, remove, play, live, count = 0, known = 0, learn, test, hide }: Props) {
  const [script, setScript] = useState(false)
  const [at, setAt] = useState<number>()
  const [slow, setSlow] = useState(false)
  const [picked, setPicked] = useState<Unit>()
  const [want, setWant] = useState('')
  const [state, setState] = useState<'idle' | 'busy' | string>('idle')
  const [sure, setSure] = useState(false)
  const [shown, setShown] = useState<number[]>([])
  const stopped = useRef(0)
  const playing = at !== undefined && !picked

  useEffect(() => () => player.stop(), [note.id])
  useEffect(() => { if (play) toggle() }, [note.id])
  // The newest line stays in view, unless you're looking at a word.
  const lines = note.lines.length
  useEffect(() => { if (live && !picked) scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }) }, [live && lines])

  const { words } = note
  const hearUnit = (u: Unit, rate = 1) => {
    setPicked(u)
    const [a, b] = span(words, note.seconds, u)
    player.play(cut(note.audio, a, b), rate)
  }
  const toggle = () => {
    if (playing) return player.stop()
    setPicked(undefined)
    const from = stopped.current < note.seconds - 0.3 ? stopped.current : 0
    setAt(from)
    player.play(cut(note.audio, from, note.seconds), slow ? 0.7 : 1, (t) => { stopped.current = from + t; setAt(from + t) }, () => {
      setAt((t) => { if (t !== undefined && t > note.seconds - 0.3) stopped.current = 0; return undefined })
    })
  }

  const now = at === undefined || picked ? undefined : words.findLastIndex((w) => w.start <= at)
  const line = now === undefined ? -1 : note.lines.findIndex((l) => l.units.some((u) => now >= u.from && now <= u.to))
  const lineRef = useRef<HTMLLIElement>(null)
  useEffect(() => { if (line >= 0) lineRef.current?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }, [line])

  const native = (u: Unit) => words.slice(u.from, u.to + 1).map((w) => w.text).join(' ')
  const ask = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!want.trim() || state === 'busy') return
    setState('busy')
    try { reply(await phrase(note.language, words.map((w) => w.text).join(' '), want)) } catch (e) { setState(why(e)) }
  }

  return (
    <div className="screen">
      <header>
        <button className="round" onClick={back} aria-label="Back"><Back /></button>
        {live ? <p className="pick">{languageName(note.language)}</p> : <label className="pick">{languageName(note.language)}
          <select aria-label="Language" value={note.language} onChange={(e) => relearn(e.target.value)}>
            {Object.entries(LANGUAGES).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </select>
        </label>}
        <button className="round" onClick={() => setScript(!script)} aria-pressed={script} aria-label="Show their script">{script ? 'Aa' : [...native(note.lines[0].units[0])].slice(0, 1).join('')}</button>
      </header>
      <main>
        <ol className={playing ? 'lines on' : 'lines'}>
          {note.lines.map((l, i) => (
            <li key={i} ref={i === line ? lineRef : undefined}>
              <p className={script ? 'said script' : 'said'} lang={script ? note.language : `${note.language}-Latn`}>
                {l.units.map((u) => (
                  <span key={u.from}><button
                    className={now !== undefined && now >= u.from && now <= u.to ? 'now' : undefined}
                    aria-pressed={picked?.from === u.from} onClick={() => hearUnit(u)}>{script ? native(u) : u.roman}</button>{!script && mark(native(u))}{' '}</span>
                ))}
              </p>
              {l.english && (test && !shown.includes(i) ? <button className="note peek" onClick={() => setShown([...shown, i])}>Show the English</button> : <p className="note">{l.english}</p>)}
            </li>
          ))}
        </ol>
        {!live && !test && <section>
          <h2>Say something back</h2>
          <ul>
            {note.replies.map((r) => (
              <li key={r.text}><button className="row" onClick={() => reply(r)}><span>{r.roman}</span><span className="note">{r.english}</span></button></li>
            ))}
          </ul>
          <form onSubmit={ask}>
            <input value={want} onChange={(e) => { setWant(e.target.value); if (state !== 'busy') setState('idle') }} placeholder="Something else, in any language" aria-label="Something else, in any language" enterKeyHint="go" maxLength={300} />
            {want.trim() && <button className="small" disabled={state === 'busy'}>{state === 'busy' ? 'One moment' : 'Say this'}</button>}
          </form>
          {state !== 'idle' && state !== 'busy' && <p role="alert" className="note">{state}</p>}
        </section>}
        {!live && !test && <button className="plain red" onClick={() => (sure ? remove() : setSure(true))}>{sure ? 'Tap again to remove it' : 'Remove this note'}</button>}
      </main>
      <footer className="dock">
        {picked ? (
          <>
            <div className="word" aria-live="polite">
              <p className="big">{picked.roman}</p>
              <p className="note"><span lang={note.language}>{bare(native(picked))}</span></p>
              {picked.meaning && <p>{picked.meaning}</p>}
            </div>
            <div className="keys">
              <button className="key" onClick={() => hearUnit(picked)}>Again</button>
              <button className="key" onClick={() => hearUnit(picked, 0.6)}>Slowly</button>
              <button className="key" aria-pressed={note.kept.includes(picked.from)} onClick={() => keep(picked.from)}>{note.kept.includes(picked.from) ? 'Kept' : 'Keep'}</button>
              {live ? <button className="round" onClick={() => { player.stop(); setPicked(undefined) }} aria-label="Close"><Close size={20} /></button>
                : <button className="round dark" onClick={toggle} aria-label="Play the whole note"><Play size={20} /></button>}
            </div>
          </>
        ) : live ? <Ear done={live} /> : (
          <div className="keys">
            <button className="round dark" onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}>{playing ? <Pause size={20} /> : <Play size={20} />}</button>
            {!playing && !stopped.current ? <span className="hint note">Tap any word to hear it again</span> : <span className="bar" aria-hidden="true"><i style={{ transform: `scaleX(${(at ?? stopped.current) / note.seconds})` }} /></span>}
            <button className="key" aria-pressed={slow} onClick={() => { player.stop(); setSlow(!slow) }}>Slow</button>
          </div>
        )}
        {!live && !test && !picked && count > 0 && (known === count ? <button className="main" onClick={hide}>Hear it without the English</button>
          : <button className="main" onClick={learn}>Learn {Math.min(NEW_AT_ONCE, count - known)} {known ? 'more' : 'words'}</button>)}
      </footer>
    </div>
  )
}

/** The microphone is open: a red dot, and the way to stop. */
export const Ear = ({ done }: { done: () => void }) => (
  <div className="keys">
    <p className="ear" role="status"><i aria-hidden="true" />Listening</p>
    <button className="key dark" onClick={done}>Done</button>
  </div>
)
