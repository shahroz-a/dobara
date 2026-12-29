import { Fragment, useEffect, useRef, useState } from 'react'
import { check, hear, say, why, Problem } from './api'
import { decode, player, record, type Recording } from './audio'
import { Back, Close } from './icons'
import { canSpeak, type Check, type Reply } from './types'

type State = { at: 'ready' | 'recording' | 'checking' } | { at: 'done'; result: Check; take: Blob } | { at: 'problem'; words: string; mic?: boolean }

/** Practise one line, see whether they'd understand it, then send it in your own voice. */
interface Props {
  reply: Reply
  language: string
  back: () => void
  /** In a lesson: their own recording to copy, and what comes after. */
  own?: Blob
  next?: () => void
}
export function SayScreen({ reply, language, back, own, next }: Props) {
  const [state, setState] = useState<State>({ at: 'ready' })
  const [example, setExample] = useState<Blob | undefined>(own)
  const recording = useRef<Recording>(undefined)
  const speaks = canSpeak(language)

  useEffect(() => {
    let here = true
    if (speaks && !own) say(language, reply.text).then((b) => { if (here) setExample(b) }, () => {})
    return () => { here = false; recording.current?.cancel(); player.stop() }
  }, [language, reply.text, speaks])

  // The first try can fail quietly, so a tap asks again and says so if it still doesn't come.
  const listen = async (rate: number) => {
    try {
      player.ready()
      const sound = example ?? await say(language, reply.text)
      setExample(sound)
      void player.play(sound, rate)
    } catch (e) { setState({ at: 'problem', words: why(e) }) }
  }
  const listenTo = (word: string) => void say(language, word).then((b) => player.play(b, 0.8), () => {})
  const start = async () => {
    try { recording.current = await record(); setState({ at: 'recording' }) } catch { setState({ at: 'problem', words: new Problem('mic').message, mic: true }) }
  }
  const stop = async () => {
    const take = await recording.current!.stop()
    recording.current = undefined
    await judge(take)
  }
  const judge = async (take: Blob) => {
    setState({ at: 'checking' })
    try {
      const { words } = await hear(await decode(take), language)
      setState({ at: 'done', result: await check(language, reply.text, words.map((w) => w.text).join(' ')), take })
    } catch (e) { setState({ at: 'problem', words: why(e) }) }
  }
  const send = async (take: Blob) => {
    const file = take instanceof File ? take : new File([take], take.type.includes('mp4') ? 'reply.m4a' : 'reply.webm', { type: take.type })
    if (navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] }).catch(() => {})
    const a = document.createElement('a')
    a.href = URL.createObjectURL(file)
    a.download = file.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const shares = Boolean(navigator.canShare)

  const native = reply.text.split(' ')
  const roman = reply.roman.split(' ')
  // The two spellings line up word for word, or no word is pointed at.
  const missed = state.at === 'done' && !state.result.ok && native.length === roman.length ? state.result.missed : []

  return (
    <div className="screen">
      <header><button className="round" onClick={back} aria-label={next ? 'Stop' : 'Back'}>{next ? <Close size={20} /> : <Back />}</button></header>
      <main className={next ? 'say talk' : 'say'}>
        {next && <p className="note">Now you say it</p>}
        <h1 lang={`${language}-Latn`}>{roman.map((w, i) => <Fragment key={i}>{missed.includes(i) && speaks ? <button className="fix" onClick={() => listenTo(native[i])}>{w}</button> : w}{' '}</Fragment>)}</h1>
        <p lang={language}>{reply.text}</p>
        <p className="note">{reply.english}</p>
        {(speaks || own) && (
          <div className="keys">
            <button className="key" disabled={state.at === 'recording'} onClick={() => listen(1)}>Listen</button>
            <button className="key" disabled={state.at === 'recording'} onClick={() => listen(0.7)}>Slowly</button>
          </div>
        )}
        <div className="result" aria-live="polite">
          {state.at === 'done' && <><h2>{state.result.ok ? 'They’d understand you' : 'Not quite yet'}</h2>{!state.result.ok && <p className="note">It sounded like “{state.result.heard.replace(/[.,?!।]+$/, '')}”.{missed.length > 0 && speaks && ' Tap a marked word to hear it.'}</p>}</>}
          {state.at === 'problem' && <p>{state.words}</p>}
        </div>
      </main>
      <footer className="actions">
        {state.at === 'recording' ? <button className="main stop" onClick={stop}>Done</button>
          : state.at === 'checking' ? <button className="main" disabled>Listening back</button>
          : state.at === 'done' && next ? (
            <>
              <button className="main" onClick={() => (state.result.ok ? next() : start())}>{state.result.ok ? 'Next' : 'Say it again'}</button>
              <button className="plain" onClick={() => (state.result.ok ? start() : next())}>{state.result.ok ? 'Say it again' : 'Go on'}</button>
            </>
          ) : state.at === 'done' ? (
            <>
              <button className="main" onClick={() => (state.result.ok ? send(state.take) : start())}>{state.result.ok ? (shares ? 'Send it' : 'Save it') : 'Say it again'}</button>
              <button className="plain" onClick={() => (state.result.ok ? start() : send(state.take))}>{state.result.ok ? 'Say it again' : shares ? 'Send it anyway' : 'Save it anyway'}</button>
            </>
          ) : (
            <>
              <button className="main" onClick={start}>Say it</button>
              {/* Some in-app browsers never give the microphone, but a recording from the phone still works. */}
              {state.at === 'problem' && state.mic && <label className="main quiet">Choose a recording
                <input type="file" accept="audio/*,.opus,.ogg,.m4a,.mp3,.wav,.aac" onChange={(e) => { const f = e.target.files?.[0]; if (f) void judge(f) }} />
              </label>}
              {next && <button className="plain" onClick={next}>I can’t speak now</button>}
            </>
          )}
      </footer>
    </div>
  )
}
