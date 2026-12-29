import { Fragment, useEffect, useRef, useState } from 'react'
import { howTo } from './howTo'
import { cut, decode, player, seconds, span, wav } from './audio'
import { Next, Pause, Play } from './icons'
import { LADDU, lines, reply, SANKRANTI, SARVAM, SCRIPT, THAND, tries, words } from './landing.data'
import noteSound from './sounds/note.flac?url'
import rightSound from './sounds/right.flac?url'
import wrongSound from './sounds/wrong.flac?url'
import { languageName, SAMPLED, type Unit } from './types'

const units = lines.flatMap((l) => l.units)
const last = words[words.length - 1].end + 0.3
const bare = (word: string) => word.replace(/[,.?!।]+$/, '')
const mark = (word: string) => (/[,.?!।]$/.exec(word)?.[0] ?? '').replace('।', '.')

const load = async (url: string) => {
  const samples = await decode(await (await fetch(url)).blob())
  return { sound: wav(samples), length: seconds(samples) }
}

/** What Dobara does, by doing it: one note to tap, one reply to try, and the words you keep. */
export function Landing() {
  const [picked, setPicked] = useState<Unit>(units[LADDU])
  const [kept, setKept] = useState<number[]>([LADDU, THAND, SANKRANTI])
  const [at, setAt] = useState<number>()
  const [turn, setTurn] = useState(0)
  const sounds = useRef<Partial<Record<string, ReturnType<typeof load>>>>({})
  const sound = (url: string) => (sounds.current[url] ??= load(url).catch((e) => { delete sounds.current[url]; throw e }))

  useEffect(() => {
    // Ready before the first tap, and after the page is drawn.
    for (const url of [noteSound, wrongSound, rightSound]) sound(url).catch(() => {})
    return () => player.stop()
  }, [])

  const hear = async (u: Unit, rate = 1) => {
    const { sound: note, length } = await sound(noteSound)
    player.play(cut(note, ...span(words, length, u)), rate)
  }
  const pick = (u: Unit, rate = 1) => { setPicked(u); void hear(u, rate).catch(() => {}) }
  const whole = async () => {
    if (at !== undefined) return player.stop()
    const { sound: note } = await sound(noteSound)
    setAt(0)
    player.play(cut(note, 0, last), 1, setAt, () => setAt(undefined))
  }
  const attempt = async (i: number) => {
    setTurn(i)
    const { sound: take, length } = await sound(i ? rightSound : wrongSound)
    player.play(cut(take, 0, length))
  }

  const now = at === undefined ? -1 : words.findLastIndex((w) => w.start <= at)
  // While the whole note plays, the card follows the word being said.
  const shown = at === undefined ? picked : units[Math.max(0, now)]
  const isKept = kept.includes(shown.from)
  const { ok, missed, heard } = tries[turn]
  return (
    <div className="landing">
      <header>
        <a className="name" href="/">Dobara</a>
        <a className="small" href="/app">Open the app</a>
      </header>
      <main>
        <section className="hero">
          <div className="about">
            <h1>Learn your family’s language from their voice notes.</h1>
            <p>Add a voice note. Tap any word to hear them say it again, and see what it means.</p>
            <a className="main" href="/app">Open Dobara</a>
            <p className="note">No sign-up. Nothing to install.</p>
          </div>
          <div className="live">
            <p className="note"><b>Tap any word.</b> This note is a sample in Hindi, in a computer voice.</p>
            <ol className={at === undefined ? 'lines' : 'lines on'}>
              {lines.map((l) => (
                <li key={l.english}>
                  <p className="said" lang="hi-Latn">
                    {l.units.map((u) => (
                      <Fragment key={u.from}><button className={u.from === now ? 'now' : undefined} aria-pressed={at === undefined && picked === u} onClick={() => pick(u)}>{u.roman}</button>{mark(words[u.from].text)}{' '}</Fragment>
                    ))}
                  </p>
                  <p className="note">{l.english}</p>
                </li>
              ))}
            </ol>
            <div className="card">
              <div className="word" aria-live={at === undefined ? 'polite' : 'off'}>
                <p className="big">{shown.roman} <span lang="hi">{bare(words[shown.from].text)}</span></p>
                <p>{shown.meaning}</p>
              </div>
              <div className="keys">
                <button className="key" onClick={() => pick(shown)}>Again</button>
                <button className="key" onClick={() => pick(shown, 0.6)}>Slowly</button>
                <button className="key" aria-pressed={isKept} onClick={() => setKept(isKept ? kept.filter((k) => k !== shown.from) : [shown.from, ...kept])}>{isKept ? 'Kept' : 'Keep'}</button>
                <button className="round dark" onClick={() => void whole().catch(() => {})} aria-label={at === undefined ? 'Play the whole note' : 'Stop'}>{at === undefined ? <Play size={20} /> : <Pause size={20} />}</button>
              </div>
            </div>
          </div>
        </section>

        <section>
          <div className="about">
            <h2>Say something back.</h2>
            <p>Hear a reply, then say it yourself. Dobara tells you if they’d understand, and which word to fix.</p>
          </div>
          <div className="live">
            <p className="said" lang="hi-Latn">{reply.roman.split(' ').map((w, i) => <Fragment key={i}>{i === missed ? <mark>{w}</mark> : w}{' '}</Fragment>)}</p>
            <p className="note">{reply.english}</p>
            <div className="keys tries">
              {tries.map((t, i) => <button key={t.name} className="key" aria-pressed={i === turn} onClick={() => void attempt(i).catch(() => {})}><Play size={14} />{t.name}</button>)}
            </div>
            <div className="outcome" aria-live="polite">
              <h3>{ok ? 'They’d understand you' : 'Not quite yet'}</h3>
              <p className="note">{ok ? 'Now send it to them, in your own voice.' : `It sounded like “${heard}”.`}</p>
            </div>
          </div>
        </section>

        <section>
          <div className="about">
            <h2>Keep the words you want.</h2>
            <p>They wait for you with the meaning hidden, still in the voice that said them. Tap one to check yourself.</p>
          </div>
          <div className="live">
            {kept.length ? <ul className="kept">{kept.map((k) => <Kept key={k} unit={units[k]} hear={() => void hear(units[k]).catch(() => {})} />)}</ul>
              : <p className="note">Keep a word from the note above and it shows up here.</p>}
          </div>
        </section>

        <section>
          <div className="about">
            <h2>Try it in your language.</h2>
            <p>There’s a sample in ten languages. Your own voice notes can be in any of 23.</p>
          </div>
          <ul className="live tongues">
            {SAMPLED.map((code) => (
              <li key={code}><a className="row to" href={`/app?try=${code}`}><span lang={code}>{SCRIPT[code]}</span><span className="note">{languageName(code)}</span><Next size={16} /></a></li>
            ))}
          </ul>
        </section>

        <section>
          <div className="about">
            <h2>Made with Sarvam.</h2>
          </div>
          <dl className="live">
            {SARVAM.map(([name, job]) => <div key={name} className="row"><dt>{name}</dt><dd className="note">{job}</dd></div>)}
          </dl>
        </section>

        <section>
          <div className="about">
            <h2>Start with one voice note.</h2>
          </div>
          <div className="live">
            <p>{howTo(navigator.userAgent)}</p>
            <a className="main" href="/app">Open Dobara</a>
            <p className="note">Recordings stay on your device. To learn from a note, its sound goes through our server to Sarvam. Our server keeps no sound and no words.</p>
          </div>
        </section>
      </main>
      <footer className="note">Dobara means “again”. Built for the Sarvam Year-End Hackathon.</footer>
    </div>
  )
}

function Kept({ unit, hear }: { unit: Unit; hear: () => void }) {
  const [open, setOpen] = useState(false)
  return <li><button className="row" onClick={() => { setOpen(true); hear() }}><span>{unit.roman}</span><span className="note">{open ? unit.meaning : 'What does it mean?'}</span></button></li>
}
