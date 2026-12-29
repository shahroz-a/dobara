import { useCallback, useEffect, useRef, useState } from 'react'
import { hear, Problem, sample, teach, why } from './api'
import { cut, decode, player, record, seconds, wav, type Recording } from './audio'
import { howTo } from './howTo'
import { Down, Next } from './icons'
import { NoteScreen } from './Note'
import { SayScreen } from './Say'
import { all, remove, save, type Note } from './store'
import { MAX_SECONDS, SAMPLED, WHO, languageName, type Reply, type Unit } from './types'

/** Where you are lives in the browser's history, so the phone's own back gesture works. */
type Place = { note?: number; reply?: Reply }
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
  const [recorded, setRecorded] = useState<number>()
  const recording = useRef<Recording>(undefined)

  useEffect(() => {
    const move = (e: PopStateEvent) => { setPlace(e.state ?? {}); setProblem('') }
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

  useEffect(() => {
    if (recorded === undefined) return
    if (recorded >= MAX_SECONDS) return void finish()
    const t = setTimeout(() => setRecorded(recorded + 1), 1000)
    return () => clearTimeout(t)
  }, [recorded])

  const start = async () => {
    setProblem('')
    try { recording.current = await record(); setRecorded(0) } catch { setProblem(new Problem('mic').message) }
  }
  const finish = async () => {
    const r = recording.current!
    setRecorded(undefined)
    await learn(() => r.stop())
  }

  if (busy) return <div className="screen wait" role="status"><p>{busy}</p></div>
  if (!notes) return null

  const note = notes.find((n) => n.id === place.note)
  if (note && place.reply) return <SayScreen key={place.reply.text} reply={place.reply} language={note.language} back={() => history.back()} />
  if (note) {
    return (
      <>
        <NoteScreen note={note} back={() => (history.state ? history.back() : setPlace({}))}
          keep={(first) => put({ ...note, kept: note.kept.includes(first) ? note.kept.filter((k) => k !== first) : [...note.kept, first] })}
          relearn={(language) => learn(() => new Blob([note.audio]), { id: note.id, sample: note.sample, language })}
          reply={(reply) => go({ note: note.id, reply })}
          remove={() => { setNotes(notes.filter((n) => n.id !== note.id)); void remove(note.id); history.back() }} />
        {problem && <p className="toast" role="alert">{problem}</p>}
      </>
    )
  }

  const kept = notes.flatMap((n) => n.lines.flatMap((l) => l.units).filter((u) => n.kept.includes(u.from)).map((u) => ({ n, u })))
  const recordingNow = recorded !== undefined
  return (
    <div className="screen home">
      <main>
        <h1>Dobara</h1>
        <p>Add a voice note, or record someone near you. Tap any word to hear it again and see what it means.</p>
        <div className="actions">
          {recordingNow ? (
            <>
              <button className="main stop" onClick={finish}>Done, <span className="num">{clock(recorded)}</span></button>
              <button className="plain" onClick={() => { recording.current?.cancel(); setRecorded(undefined) }}>Cancel</button>
            </>
          ) : (
            <>
              <label className="main">Choose a voice note
                <input type="file" accept="audio/*,.opus,.ogg,.m4a,.mp3,.wav,.aac" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void learn(() => f) }} />
              </label>
              <button className="main quiet" onClick={start}>Record someone</button>
              <p className="note">Ask before you record.</p>
            </>
          )}
          {problem && <p className="note" role="alert">{problem}</p>}
        </div>
        {!recordingNow && notes.every((n) => n.sample) && (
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
        {notes.length > 0 && (
          <section>
            <h2>Voice notes</h2>
            <ul>{notes.map((n) => (
              <li key={n.id}><button className="row to" onClick={() => go({ note: n.id })}>
                <span>{n.lines[0].english || n.lines[0].units.map((u) => u.roman).join(' ')}</span>
                <span className="note">{n.sample ? 'Sample, a computer voice. ' : ''}{languageName(n.language)}, <span className="num">{clock(Math.round(n.seconds))}</span></span>
                <Next size={16} />
              </button></li>
            ))}</ul>
          </section>
        )}
        {kept.length > 0 && (
          <section>
            <h2>Words you kept</h2>
            <p className="note">Tap to hear it and see what it means.</p>
            <ul>{kept.map(({ n, u }) => <Kept key={`${n.id}.${u.from}`} note={n} unit={u} />)}</ul>
          </section>
        )}
      </main>
    </div>
  )
}

/** The meaning stays hidden until you've had a chance to remember it. */
function Kept({ note, unit }: { note: Note; unit: Unit }) {
  const [open, setOpen] = useState(false)
  const hear = () => {
    setOpen(true)
    player.play(cut(note.audio, Math.max(0, note.words[unit.from].start - 0.06), note.words[unit.to].end + 0.1))
  }
  return <li><button className="row" onClick={hear}><span>{unit.roman}</span>{open && unit.meaning && <span className="note">{unit.meaning}</span>}</button></li>
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
