import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { value, type Heard } from './domain'
import { clock, Icon, Row } from './parts'
import { TALK, type Language } from './sample'

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const bare = (w = '') => w.replace(/[.,।]$/, '')
/** Which words of a line turned into something written down. */
function keptWords(said: string[], mark?: string) {
  const m = mark?.split(' ') ?? []
  const start = said.findIndex((_, i) => m.length > 0 && m.every((x, j) => bare(said[i + j]) === bare(x)))
  return (i: number) => start >= 0 && i >= start && i < start + m.length
}

interface Props {
  language: Language
  onLanguage: (l: Language) => void
  onDone: (heard: Heard[]) => void
  onCancel: () => void
}

/** Plays the scripted talk word by word. A live Sarvam session will feed the same lines. */
export function Talk({ language, onLanguage, onDone, onCancel }: Props) {
  const [line, setLine] = useState(0)
  const [words, setWords] = useState(1)
  const [paused, setPaused] = useState(false)
  const [seconds, setSeconds] = useState(0)

  const current = TALK[line]
  const yours = current.who === 'you'
  const text = current.text[language].split(' ')
  const full = words >= text.length
  const heard = TALK.slice(0, full ? line + 1 : line).flatMap((l) => l.heard ?? [])
  const finish = useRef(onDone)
  finish.current = onDone

  useEffect(() => {
    if (paused) return
    const wait = full ? (yours ? 1500 : 1000) : calm() ? 0 : yours ? 320 : 160
    const timer = setTimeout(() => {
      if (!full) setWords(calm() ? text.length : words + 1)
      else if (line < TALK.length - 1) { setLine(line + 1); setWords(1) }
      else finish.current(heard)
    }, wait)
    return () => clearTimeout(timer)
  }, [line, words, paused, full, text.length, yours]) // eslint-disable-line

  useEffect(() => {
    if (paused) return
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => clearInterval(timer)
  }, [paused])

  // Earlier lines move up to make room, the way lyrics do.
  const lines = useRef<HTMLDivElement>(null)
  const top = useRef<number | null>(null)
  useLayoutEffect(() => {
    const el = lines.current
    if (!el) return
    const now = el.offsetTop
    const moved = top.current === null ? 0 : top.current - now
    if (moved && !calm()) el.animate?.([{ transform: `translateY(${moved}px)` }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.22, 1, .36, 1)' })
    top.current = now
  }, [line, heard.length, language])

  const hindi = language === 'hindi'

  return (
    <div className="talk">
      <div className="bar">
        <button className="round" aria-label="Cancel" onClick={onCancel}><Icon name="close" size={20} /></button>
        <button className="pill" lang={hindi ? 'en' : 'hi'} onClick={() => { onLanguage(hindi ? 'hinglish' : 'hindi'); setWords(1) }}>{hindi ? 'Hinglish' : 'हिन्दी'}</button>
      </div>

      <div className="said" role="log" aria-label="Conversation" lang={hindi ? 'hi' : undefined}>
        <div ref={lines} className="lines">
          {TALK.slice(0, line + 1).map((l, n) => {
            const past = n < line
            const said = l.text[language].split(' ')
            const kept = keptWords(said, l.mark?.[language])
            return (
              <p key={n} className={`${l.who}${past ? ' past' : ''}`}>
                {said.map((w, i) => (
                  <span key={i} className={`word${past || i < words ? ' in' : ''}${(past || full) && kept(i) ? ' kept' : ''}`}>{w} </span>
                ))}
              </p>
            )
          })}
        </div>
      </div>

      <ul className="list" aria-live="polite" aria-label="Written down">
        {heard.map((h) => <Row key={h.id} title={h.label} name={`row-${h.id}`}><span className="num">{value(h)}</span></Row>)}
      </ul>

      <div className="controls">
        <span className="side num" role="timer">{paused ? 'Paused' : clock(seconds)}</span>
        <button className={`stop${yours && !paused ? ' live' : ''}`} aria-label="Finish" onClick={() => onDone(heard)}><span /></button>
        <span className="side"><button className="round" aria-label={paused ? 'Resume' : 'Pause'} onClick={() => setPaused(!paused)}><Icon name={paused ? 'play' : 'pause'} size={20} /></button></span>
      </div>
    </div>
  )
}
