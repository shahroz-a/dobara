import { useCallback, useEffect, useRef, useState } from 'react'
import { hear, Problem, sample, teach, why } from './api'
import { cut, decode, player, seconds, span, wav } from './audio'
import { howTo } from './howTo'
import { Down, Mic, Next } from './icons'
import { LearnScreen, Progress } from './Learn'
import { listen, Live, type Listening } from './live'
import { Ear, NoteScreen } from './Note'
import { back as comesBack, choose, knows, recall, remember, standing, wordsIn, type Heard as Known, type Memory } from './memory'
import { PasteScreen } from './Paste'
import { SayScreen } from './Say'
import { all, remove, save, type Note } from './store'
import { SAMPLED, WHO, languageName, type Reply } from './types'

/** Where you are lives in the browser's history, so the phone's own back gesture works. */
type Place = { note?: number; reply?: Reply; paste?: boolean; live?: boolean; learn?: number; revise?: boolean; test?: boolean }
const go = (to: Place) => {
  history.pushState(to, '')
  dispatchEvent(new PopStateEvent('popstate', { state: to }))
  // A new screen starts at its top, however far down the last one was.
  requestAnimationFrame(() => scrollTo(0, 0))
}

type Busy = 'Opening it' | 'Listening to it' | 'Working out the words'

export function App() {
  const [notes, setNotes] = useState<Note[]>()
  const [place, setPlace] = useState<Place>(() => history.state ?? {})
  const [busy, setBusy] = useState<Busy>()
  const [problem, setProblem] = useState('')
  /** Read out by itself, once. */
  const [fresh, setFresh] = useState<number>()
  const [listening, setListening] = useState<{ mic: Listening }>()
  const [heard, setHeard] = useState<Note>()
  const live = useRef<Live>(undefined)
  const [memory, setMemory] = useState(recall)
  const [speaking, setSpeaking] = useState('')

  useEffect(() => {
    const move = (e: PopStateEvent) => { setPlace(e.state ?? {}); setProblem(''); setFresh(undefined) }
    addEventListener('popstate', move)
    return () => removeEventListener('popstate', move)
  }, [])

  const put = (n: Note) => { setNotes((all) => (all?.some((o) => o.id === n.id) ? all.map((o) => (o.id === n.id ? n : o)) : [n, ...(all ?? [])])); void save(n) }

  const learn = useCallback(async (file: () => Promise<Blob> | Blob, extra: Partial<Note> = {}) => {
    setProblem('')
    setBusy('Opening it')
    try {
      const blob = await file()
      const samples = await decode(blob).catch(() => { throw new Problem('file') })
      setBusy('Listening to it')
      const heard = await hear(samples, extra.language)
      setBusy('Working out the words')
      const lesson = await teach(heard)
      const note: Note = { id: Date.now(), seconds: seconds(samples), audio: wav(samples), kept: [], ...extra, ...heard, ...lesson }
      put(note)
      if (!extra.id) go({ note: note.id })
    } catch (e) { setProblem(why(e)) } finally { setBusy(undefined) }
  }, [])

  /** A sample already here opens again instead of being made twice. */
  const open = (from: Note[], code: string) => {
    const had = from.find((n) => n.sample && n.language === code)
    if (had) go({ note: had.id })
    else void learn(() => sample(code), { sample: true, language: code })
  }

  useEffect(() => {
    const asked = new URLSearchParams(location.search)
    const code = asked.get('try') ?? ''
    void all().then((n) => {
      setNotes((now) => [...(now ?? []), ...n])
      // The landing page can ask for a sample straight away.
      if (!SAMPLED.includes(code)) return
      history.replaceState({}, '', location.pathname)
      open(n, code)
    })
    // Android can hand a voice note straight over from WhatsApp's share sheet. See public/sw.js.
    void navigator.serviceWorker?.register('/sw.js').catch(() => {})
    if (asked.has('shared')) {
      history.replaceState({}, '', location.pathname)
      void caches.open('shared').then(async (c) => {
        const file = await (await c.match('/note'))?.blob()
        await c.delete('/note')
        if (file) void learn(() => file)
      })
    }
  }, [learn])

  /** What was heard so far, kept as a note once every sentence has its meaning. */
  const settle = async (l: Live) => { await l.settled(); return l.note() }
  const start = async () => {
    setProblem('')
    setHeard(undefined)
    const begin = () => new Live(({ samples, ...n }) => setHeard((was) => ({ ...n, audio: wav(samples), kept: was?.id === n.id ? was.kept : [] })), (e) => setProblem(why(e)))
    live.current = begin()
    try {
      const mic = await listen((sound) => {
        // A long talk becomes several notes, so it can stay open as long as you like.
        if (live.current!.length > FULL) { const full = live.current!; live.current = begin(); void settle(full).then((n) => n && put(n)) }
        live.current!.add(sound)
      })
      setListening({ mic })
      go({ live: true })
    } catch { setProblem(new Problem('mic').message) }
  }
  const finish = async () => {
    listening!.mic.stop()
    setListening(undefined)
    setBusy('Working out the words')
    const n = await settle(live.current!)
    setBusy(undefined)
    if (!n) { setProblem(new Problem('quiet').message); return history.back() }
    put({ ...n, kept: heardNow.current?.id === n.id ? heardNow.current.kept : [] })
    history.replaceState({ note: n.id }, '')
    setPlace({ note: n.id })
  }
  const heardNow = useRef(heard)
  heardNow.current = heard
  // Going back while it listens stops the microphone, and keeps what was said.
  useEffect(() => {
    if (!listening || place.live) return
    listening.mic.stop()
    setListening(undefined)
    void settle(live.current!).then((n) => n && put({ ...n, kept: heardNow.current?.id === n.id ? heardNow.current.kept : [] }))
  }, [place])

  if (busy) return <div className="screen wait" role="status"><p>{busy}</p></div>
  if (!notes) return null

  const time = Date.now()
  const keep = (m: Memory) => { setMemory(m); remember(m) }
  const known = (of: Known[]) => of.filter((w) => knows(memory.words[w.key], time)).length
  // One language at a time: the one you pick, or the newest you heard.
  const languages = [...new Set(notes.map((n) => n.language))]
  const language = languages.includes(speaking) ? speaking : languages[0]
  const words = language ? wordsIn(notes, language) : []

  if (place.live && listening) {
    const toast = problem && <p className="toast" role="alert">{problem}</p>
    const toggleKept = (n: Note, first: number) => ({ ...n, kept: n.kept.includes(first) ? n.kept.filter((k) => k !== first) : [...n.kept, first] })
    if (heard) return <><NoteScreen note={heard} live={finish} back={() => history.back()} keep={(first) => setHeard(toggleKept(heard, first))} relearn={() => {}} reply={() => {}} remove={() => {}} />{toast}</>
    return (
      <div className="screen">
        <main className="say"><h1>Go on, I’m listening.</h1><p className="note">What they say shows up here in their words and in English, line by line. Tap a word while they talk. Silence isn’t kept.</p></main>
        <footer className="dock"><Ear done={finish} /></footer>
        {toast}
      </div>
    )
  }
  if (place.paste) return <PasteScreen back={() => history.back()} done={(n) => { put(n); setFresh(n.id); history.replaceState({ note: n.id }, ''); setPlace({ note: n.id }) }} />

  const note = notes.find((n) => n.id === place.note)
  if (place.learn) return (
    <LearnScreen key={place.learn} from={note ? wordsIn([note], note.language) : words} revise={place.revise} memory={memory} save={keep} close={() => history.back()}
      more={() => { const to = { ...place, learn: place.learn! + 1 }; history.replaceState(to, ''); setPlace(to) }}
      test={note && (() => { player.ready(); history.replaceState({ note: note.id, test: true }, ''); setPlace({ note: note.id, test: true }); setFresh(note.id) })} />
  )
  if (note && place.reply) return <SayScreen key={place.reply.text} reply={place.reply} language={note.language} back={() => history.back()} />
  if (note) {
    const here = wordsIn([note], note.language)
    return (
      <>
        <NoteScreen key={String(place.test)} note={note} play={fresh === note.id} count={here.length} known={known(here)} test={place.test}
          learn={() => go({ note: note.id, learn: 1 })} hide={() => { player.ready(); go({ note: note.id, test: true }); setFresh(note.id) }} back={() => (history.state ? history.back() : setPlace({}))}
          keep={(first) => put({ ...note, kept: note.kept.includes(first) ? note.kept.filter((k) => k !== first) : [...note.kept, first] })}
          relearn={(language) => learn(() => new Blob([note.audio]), { id: note.id, sample: note.sample, pasted: note.pasted, language })}
          reply={(reply) => go({ note: note.id, reply })}
          remove={() => { setNotes(notes.filter((n) => n.id !== note.id)); void remove(note.id); history.back() }} />
        {problem && <p className="toast" role="alert">{problem}</p>}
      </>
    )
  }

  const up = choose(words, memory, time)
  const again = up.filter((w) => standing(memory.words[w.key], time) !== 'new').length
  const learned = words.filter((w) => memory.words[w.key]).sort((a, b) => memory.words[a.key].due - memory.words[b.key].due)
  return (
    <div className="screen home">
      <main>
        <h1>Dobara</h1>
        {words.length === 0 ? <p>Learn a language from the people around you. Add something they said, and it becomes your cards.</p> : (
          <div className="today">
            {languages.length > 1 && <label className="plain pick">{languageName(language)}
              <select aria-label="Language to learn" value={language} onChange={(e) => setSpeaking(e.target.value)}>{languages.map((code) => <option key={code} value={code}>{languageName(code)}</option>)}</select>
              <Down size={16} />
            </label>}
            <Progress is={known(words)} of={words.length} what={languages.length > 1 ? 'words' : `${languageName(language)} words`} />
            {up.length ? <button className="main" onClick={() => go({ learn: 1 })}>{again === up.length ? 'Revise' : again ? 'Revise and learn' : 'Learn'} {up.length} {up.length === 1 ? 'word' : 'words'}</button>
              : <p className="note">All done for today.{learned[0] && ` ${learned[0].unit.roman} comes back ${comesBack(memory.words[learned[0].key], time)}.`}</p>}
          </div>
        )}
        <section className="add">
          {words.length > 0 && <h2>Add something you heard</h2>}
          <div className="ways">
            <button className={up.length ? 'main quiet' : 'main'} onClick={start}><Mic size={20} />Record live</button>
            <p className="note">See what they say in English while they talk. Ask them first.</p>
            <label className="main quiet">Voice note
              <input type="file" aria-label="Choose a voice note" accept="audio/*,.opus,.ogg,.m4a,.mp3,.wav,.aac" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void learn(() => f) }} />
            </label>
            <button className="main quiet" onClick={() => go({ paste: true })}>Paste text</button>
          </div>
          {problem && <p className="note" role="alert">{problem}</p>}
        </section>
        {notes.every((n) => n.sample) && (
          <section>
            {!notes.length && <p className="note">{howTo(navigator.userAgent)}</p>}
            <label className="plain pick">Try a sample
              <select aria-label="Try a sample" value="" onChange={(e) => open(notes, e.target.value)}>
                <option value="" disabled>Choose a language</option>
                {SAMPLED.map((code) => <option key={code} value={code}>{languageName(code)}, {WHO[code] ?? 'family'}</option>)}
              </select>
              <Down size={16} />
            </label>
          </section>
        )}
        {learned.length > 0 && (
          <section>
            <div className="head"><h2>Learned</h2><button className="small" onClick={() => go({ learn: 1, revise: true })}>Revise all</button></div>
            <ul>{learned.map((w) => <Learned key={w.key} word={w} when={comesBack(memory.words[w.key], time)} />)}</ul>
          </section>
        )}
        {notes.length > 0 && (
          <section>
            <h2>Saved</h2>
            <ul>{notes.map((n) => (
              <li key={n.id}><button className="row to" onClick={() => go({ note: n.id })}>
                <span>{n.lines[0].english || n.lines[0].units.map((u) => u.roman).join(' ')}</span>
                <span className="note">{n.sample ? 'Sample, a computer voice. ' : n.pasted ? 'Pasted, a computer voice. ' : ''}{languageName(n.language)}, <span className="num">{clock(Math.round(n.seconds))}</span></span>
                <Next size={16} />
              </button></li>
            ))}</ul>
          </section>
        )}
      </main>
    </div>
  )
}

/** When it comes back, until you tap to hear it and see what it means. */
function Learned({ word: { note, unit }, when }: { word: Known; when: string }) {
  const [open, setOpen] = useState(false)
  const hear = () => { setOpen(true); player.play(cut(note.audio, ...span(note.words, note.seconds, unit))) }
  return <li><button className="row side" onClick={hear}><span>{unit.roman}</span><span className="note">{open ? unit.meaning : when}</span></button></li>
}

/** Seconds of talk after which a new note starts. */
const FULL = 95
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
