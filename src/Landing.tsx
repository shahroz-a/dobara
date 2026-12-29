import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { howTo } from './howTo'
import { cut, decode, player, seconds, span, timedBy, wav } from './audio'
import { LinkedIn, Next, Pause, Play, X } from './icons'
import { Deck, type Face } from './Deck'
import { examples, reply, SARVAM, SCRIPT, tries, WORDS } from './landing.data'
import { Again } from './Again'
import { Speaking } from './Speaking'
import noteSound from './sounds/note.flac?url'
import rightSound from './sounds/right.flac?url'
import wrongSound from './sounds/wrong.flac?url'
import { languageName, SAMPLED, WHO, type Unit, type Word } from './types'

const units = examples.map((e) => e.lines.flatMap((l) => l.units))
const bare = (word: string) => word.replace(/[,.?!।]+$/, '')
const text = (u: Unit, n: number) => examples[n].words[u.from].text
const mark = (word: string) => (/[,.?!।]$/.exec(word)?.[0] ?? '').replace('।', '.')

const load = async (url: string) => {
  const samples = await decode(await (await fetch(url)).blob())
  return { sound: wav(samples), length: seconds(samples) }
}
/** The landlord's note, as Sarvam said it and timed it. */
const front = async () => {
  const res = await fetch('/api/front')
  if (!res.ok) throw new Error()
  const { audio, words }: { audio: string; words: Word[] } = await res.json()
  const samples = await decode(new Blob([Uint8Array.from(atob(audio), (c) => c.charCodeAt(0))], { type: 'audio/wav' }))
  return { sound: wav(samples), length: seconds(samples), words: timedBy(examples[0].words, words) }
}
const mothers = async () => ({ ...await load(noteSound), words: examples[1].words })

/** What Dobara does, by doing it: a few cards to swipe, the note they came from, and one reply to try. */
export function Landing() {
  const [which, setWhich] = useState(0)
  const [picked, setPicked] = useState<Unit>(units[0][examples[0].first])
  const [round, setRound] = useState(0)
  const [swiped, setSwiped] = useState(false)
  const [at, setAt] = useState<number>()
  const [words, setWords] = useState<Word[]>()
  const [turn, setTurn] = useState(0)
  const sounds = useRef<Partial<Record<string, ReturnType<typeof load>>>>({})
  const sound = (url: string) => (sounds.current[url] ??= load(url).catch((e) => { delete sounds.current[url]; throw e }))
  const notes = useRef<Partial<Record<number, ReturnType<typeof front>>>>({})
  const note = (n: number) => (notes.current[n] ??= (n ? mothers() : front()).catch((e) => { delete notes.current[n]; throw e }))
  const { lines, lang, language } = examples[which]

  useEffect(() => {
    // Ready before the first tap, and after the page is drawn.
    for (const n of [0, 1]) note(n).catch(() => {})
    for (const url of [wrongSound, rightSound]) sound(url).catch(() => {})
    return () => player.stop()
  }, [])

  const choose = (n: number) => { player.stop(); setWhich(n); setPicked(units[n][examples[n].first]) }
  const hear = async (n: number, u: Unit, rate = 1) => {
    const { sound: all, length, words } = await note(n)
    player.play(cut(all, ...span(words, length, u)), rate)
  }
  const pick = (u: Unit, rate = 1) => { setPicked(u); void hear(which, u, rate).catch(() => {}) }
  const whole = async () => {
    if (at !== undefined) return player.stop()
    const { sound: all, length, words } = await note(which)
    setWords(words)
    setAt(0)
    player.play(cut(all, 0, Math.min(length, words[words.length - 1].end + 0.3)), 1, setAt, () => setAt(undefined))
  }
  // The landlord's words, then the sentence they came from.
  const faces = useMemo((): Face[] => {
    const say = (from: Unit, to: Unit) => (rate = 1) => void note(0).then(({ sound: all, length, words }) => player.play(cut(all, ...span(words, length, { from: from.from, to: to.to })), rate)).catch(() => {})
    const line = examples[0].lines[1]
    const all = (join: (u: Unit) => string) => line.units.map(join).join(' ')
    return [
      ...WORDS.map((i) => units[0][i]).map((u) => ({ id: u.roman, roman: u.roman, native: bare(text(u, 0)), language: 'kn', meaning: u.meaning, play: say(u, u) })),
      { id: 'line', roman: all((u) => u.roman), native: all((u) => text(u, 0)), language: 'kn', meaning: line.english, line: true, play: say(line.units[0], line.units[line.units.length - 1]) },
    ]
  }, [])
  const attempt = async (i: number) => {
    setTurn(i)
    const { sound: take, length } = await sound(i ? rightSound : wrongSound)
    player.play(cut(take, 0, length))
  }

  const now = at === undefined || !words ? -1 : words.findLastIndex((w) => w.start <= at)
  // While the whole note plays, the card follows the word being said.
  const shown = at === undefined ? picked : units[which][Math.max(0, now)]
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
            <h1>Learn the language wherever you are.</h1>
            <p>Someone says something you don’t catch. Dobara turns it into cards, in their own voice. Learn the words, then the whole sentence, then say it back.</p>
            <a className="main" href="/app">Open Dobara</a>
            <p className="note">No sign-up. Nothing to install.</p>
            <Speaking />
          </div>
          <div className="live cards">
            {swiped ? (
              <div className="after">
                <h2>That’s one note learned.</h2>
                <ul>{WORDS.map((i) => units[0][i]).map((u) => <li key={u.roman} className="row side"><span>{u.roman}</span><span className="note">{u.meaning}</span></li>)}</ul>
                <button className="main quiet" onClick={() => { setRound(round + 1); setSwiped(false) }}>Go again</button>
              </div>
            ) : <Deck key={round} faces={faces} quiet hint={!round} done={() => setSwiped(true)} />}
            <p className="note">A landlord’s Kannada, in a computer voice.</p>
          </div>
        </section>

        <section>
          <div className="about">
            <h2>It starts with what they said.</h2>
            <p>A voice note, a message, or someone talking next to you. Every word can be tapped, heard again and slowed down.</p>
          </div>
          <div className="live">
            <div className="who">{examples.map((e, n) => <button key={e.who} className="key" aria-pressed={n === which} onClick={() => choose(n)}>{e.who}</button>)}</div>
            <p className="note"><b>Tap any word.</b> A sample in {language}, in a computer voice.</p>
            <ol className={at === undefined ? 'lines' : 'lines on'}>
              {lines.map((l) => (
                <li key={l.english}>
                  <p className="said" lang={`${lang}-Latn`}>
                    {l.units.map((u) => (
                      <Fragment key={u.from}><button className={u.from === now ? 'now' : undefined} aria-pressed={at === undefined && picked === u} onClick={() => pick(u)}>{u.roman}</button>{mark(text(u, which))}{' '}</Fragment>
                    ))}
                  </p>
                  <p className="note">{l.english}</p>
                </li>
              ))}
            </ol>
            <div className="card">
              <div className="word" aria-live={at === undefined ? 'polite' : 'off'}>
                <p className="big">{shown.roman} <span lang={lang}>{bare(text(shown, which))}</span></p>
                <p>{shown.meaning}</p>
              </div>
              <div className="keys">
                <button className="key" onClick={() => pick(shown)}>Again</button>
                <button className="key" onClick={() => pick(shown, 0.6)}>Slowly</button>
                <button className="round dark" onClick={() => void whole().catch(() => {})} aria-label={at === undefined ? 'Play the whole note' : 'Stop'}>{at === undefined ? <Play size={20} /> : <Pause size={20} />}</button>
              </div>
            </div>
          </div>
        </section>

        <section className="tall">
          <div className="about">
            <h2>Then you say it.</h2>
            <p>Hear a reply, then say it yourself. Dobara tells you if they’d understand, and which word to fix.</p>
          </div>
          <div className="live">
            <p className="said" lang="hi-Latn">{reply.roman.split(' ').map((w, i) => <Fragment key={i}>{i === missed ? <mark>{w}</mark> : w}{' '}</Fragment>)}</p>
            <p className="note">{reply.english} That’s an answer to the mother’s note, in Hindi.</p>
            <div className="keys tries">
              {tries.map((t, i) => <button key={t.name} className="key" aria-pressed={i === turn} onClick={() => void attempt(i).catch(() => {})}><Play size={14} />{t.name}</button>)}
            </div>
            <div className="outcome" aria-live="polite">
              <h3>{ok ? 'They’d understand you' : 'Not quite yet'}</h3>
              <p className="note">{ok ? 'Now send it to them, in your own voice.' : `It sounded like “${heard}”.`}</p>
            </div>
          </div>
        </section>

        <section className="tall">
          <div className="about">
            <h2>It comes back before you forget.</h2>
            <p>Dobara means “again”. A word you learn today returns as a card tomorrow, then later and later. Miss it and it’s back the next day.</p>
          </div>
          <Again />
        </section>

        <section>
          <div className="about">
            <h2>Try it where you live.</h2>
            <p>There’s a sample in ten languages. What you save yourself can be in any of 23.</p>
          </div>
          <ul className="live tongues">
            {SAMPLED.map((code) => (
              <li key={code}><a className="row to" href={`/app?try=${code}`}><span lang={code}>{SCRIPT[code]}</span><span className="note">{languageName(code)}, {WHO[code] ?? 'family'}</span><Next size={16} /></a></li>
            ))}
          </ul>
        </section>

        <section className="tall">
          <div className="about">
            <h2>Made with Sarvam.</h2>
          </div>
          <dl className="live">
            {SARVAM.map(([name, job]) => <div key={name} className="row"><dt>{name}</dt><dd className="note">{job}</dd></div>)}
          </dl>
        </section>

        <section className="tall last">
          <div className="about">
            <h2>Start with what you didn’t catch.</h2>
          </div>
          <div className="live">
            <p>Record live while someone talks, once they say it’s fine, and read it in English as they go. Paste a message to hear it out loud. Or add a voice note. {howTo(navigator.userAgent)}</p>
            <a className="main" href="/app">Open Dobara</a>
            <p className="note">Recordings stay on your device. To learn from a note, its sound goes through our server to Sarvam. Our server keeps no sound and no words.</p>
          </div>
        </section>
      </main>
      <footer className="note">
        <p>Built for the Sarvam Year-End Hackathon by <a className="by" href="https://shahrozahmad.com" target="_blank" rel="noopener">Shahroz Ahmad</a></p>
        <p className="social">
          <a href="https://www.linkedin.com/in/shahroz-a/" target="_blank" rel="noopener" aria-label="Shahroz Ahmad on LinkedIn"><LinkedIn size={18} /></a>
          <a href="https://x.com/beatsbyshaz" target="_blank" rel="noopener" aria-label="Shahroz Ahmad on X"><X size={17} /></a>
        </p>
      </footer>
    </div>
  )
}
