import { useState } from 'react'
import { hear, read, teach, why } from './api'
import { decode, player, seconds, timedBy, wav } from './audio'
import { Back, Down } from './icons'
import type { Note } from './store'
import { LANGUAGES, MAX_LETTERS, SAMPLED, languageName } from './types'

/** Paste a message and hear it. Or write anything, and hear it in the language you're learning. */
export function PasteScreen({ back, done }: { back: () => void; done: (n: Note) => void }) {
  const [text, setText] = useState('')
  const [language, setLanguage] = useState('')
  const [state, setState] = useState<'idle' | 'busy' | string>('idle')
  const busy = state === 'busy'

  const go = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!text.trim() || busy) return
    player.ready()
    setState('busy')
    try {
      const said = await read(text, language || undefined)
      const samples = await decode(said.sound)
      // The words stay as they were written. Saaras only says when each one comes.
      const words = said.text.split(' ').filter((w) => /[\p{L}\p{N}]/u.test(w)).map((w) => ({ text: w, start: 0, end: 0 }))
      const heard = await hear(samples, said.language).then((h) => h.words, () => [{ text: '', start: 0, end: seconds(samples) }])
      const timed = timedBy(words, heard)
      const lesson = await teach({ language: said.language, words: timed })
      done({ id: Date.now(), language: said.language, seconds: seconds(samples), audio: wav(samples), words: timed, kept: [], pasted: true, ...lesson })
    } catch (e) { setState(why(e)) }
  }

  return (
    <div className="screen">
      <header><button className="round" onClick={back} aria-label="Back"><Back /></button></header>
      <main className="paste">
        <h1>Paste text</h1>
        <form className="stack" onSubmit={go}>
          <textarea autoFocus value={text} onChange={(e) => { setText(e.target.value); if (!busy) setState('idle') }} rows={6} maxLength={MAX_LETTERS}
            placeholder="A message you got, or anything you want to say" aria-label="Text to read out loud" />
          <label className="pick plain">{language ? `In ${languageName(language)}` : 'In its own language'}
            <select aria-label="Language to read it in" value={language} onChange={(e) => setLanguage(e.target.value)}>
              <option value="">In its own language</option>
              {SAMPLED.map((code) => <option key={code} value={code}>In {LANGUAGES[code]}</option>)}
            </select>
            <Down size={16} />
          </label>
          <button className="main" disabled={busy || !text.trim()}>{busy ? 'One moment' : 'Read it out loud'}</button>
        </form>
        {state !== 'idle' && !busy && <p role="alert" className="note">{state}</p>}
      </main>
    </div>
  )
}
