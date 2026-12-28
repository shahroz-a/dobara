import { useEffect, useRef, useState } from 'react'
import { check, hear, say, why, Problem } from './api'
import { decode, player, record, type Recording } from './audio'
import { Back } from './icons'
import { canSpeak, type Reply } from './types'

type State = { at: 'ready' | 'recording' | 'checking' } | { at: 'done'; ok: boolean; heard: string; take: Blob } | { at: 'problem'; words: string }

/** Practise one line, see whether they'd understand it, then send it in your own voice. */
export function SayScreen({ reply, language, back }: { reply: Reply; language: string; back: () => void }) {
  const [state, setState] = useState<State>({ at: 'ready' })
  const [example, setExample] = useState<Blob>()
  const recording = useRef<Recording>(undefined)
  const speaks = canSpeak(language)

  useEffect(() => {
    let here = true
    if (speaks) say(language, reply.text).then((b) => { if (here) setExample(b) }, () => {})
    return () => { here = false; recording.current?.cancel(); player.stop() }
  }, [language, reply.text, speaks])

  const listen = (rate: number) => { if (example) { player.load(example); player.play(0, Infinity, rate, () => {}, () => {}) } }
  const start = async () => {
    try { recording.current = await record(); setState({ at: 'recording' }) } catch { setState({ at: 'problem', words: new Problem('mic').message }) }
  }
  const stop = async () => {
    const take = await recording.current!.stop()
    recording.current = undefined
    setState({ at: 'checking' })
    try {
      const { words } = await hear(await decode(take), language)
      const heard = words.map((w) => w.text).join(' ')
      setState({ at: 'done', ok: await check(language, reply.text, heard), heard, take })
    } catch (e) { setState({ at: 'problem', words: why(e) }) }
  }
  const send = async (take: Blob) => {
    const file = new File([take], take.type.includes('mp4') ? 'reply.m4a' : 'reply.webm', { type: take.type })
    if (navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] }).catch(() => {})
    const a = document.createElement('a')
    a.href = URL.createObjectURL(file)
    a.download = file.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const shares = Boolean(navigator.canShare)

  return (
    <div className="screen">
      <header><button className="round" onClick={back} aria-label="Back"><Back /></button></header>
      <main className="say">
        <h1 lang={`${language}-Latn`}>{reply.roman}</h1>
        <p lang={language}>{reply.text}</p>
        <p className="note">{reply.english}</p>
        {speaks && (
          <div className="keys">
            <button className="key" disabled={!example || state.at === 'recording'} onClick={() => listen(1)}>Listen</button>
            <button className="key" disabled={!example || state.at === 'recording'} onClick={() => listen(0.7)}>Slowly</button>
          </div>
        )}
        <div className="result" aria-live="polite">
          {state.at === 'done' && <><h2>{state.ok ? 'They’d understand you' : 'Not quite yet'}</h2>{!state.ok && <p className="note">It sounded like <span lang={language}>{state.heard}</span></p>}</>}
          {state.at === 'problem' && <p>{state.words}</p>}
        </div>
      </main>
      <footer className="actions">
        {state.at === 'recording' ? <button className="main stop" onClick={stop}>Done</button>
          : state.at === 'checking' ? <button className="main" disabled>Listening back</button>
          : state.at === 'done' ? (
            <>
              <button className="main" onClick={() => (state.ok ? send(state.take) : start())}>{state.ok ? (shares ? 'Send it' : 'Save it') : 'Say it again'}</button>
              <button className="plain" onClick={() => (state.ok ? start() : send(state.take))}>{state.ok ? 'Say it again' : shares ? 'Send it anyway' : 'Save it anyway'}</button>
            </>
          ) : <button className="main" onClick={start}>Say it</button>}
      </footer>
    </div>
  )
}
