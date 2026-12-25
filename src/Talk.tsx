import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { value, type Heard } from './domain'
import { OPENING, type Call } from './live'
import { clock, Icon, Row } from './parts'
import type { Language, Problem } from './protocol'
import { TALK } from './sample'

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const bare = (w = '') => w.replace(/[.,।?!]$/, '').toLowerCase()
/** Which words of a line turned into something written down. */
function keptWords(said: string[], marks: string[]) {
  const kept = new Set<number>()
  for (const mark of marks) {
    const m = mark.split(' ')
    const start = said.findIndex((_, i) => m.every((x, j) => bare(said[i + j]) === bare(x)))
    if (start >= 0) m.forEach((_, j) => kept.add(start + j))
  }
  return kept
}

interface Shown { who: 'app' | 'you'; text: string; marks: string[]; past: boolean; /** How many words are out, while it is being said. */ words?: number }

/** The talk on screen: lines that move up like lyrics, what was written down, and three controls. */
function Screen({ language, onLanguage, lines, heard, side, paused, live, onPause, onFinish, onCancel, children }: {
  language: Language; onLanguage?: () => void
  lines: Shown[]; heard: Heard[]; side: string; paused: boolean; live: boolean
  onPause: () => void; onFinish: () => void; onCancel: () => void
  children?: ReactNode
}) {
  // Earlier lines move up to make room, the way lyrics do.
  const box = useRef<HTMLDivElement>(null)
  const top = useRef<number | null>(null)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const now = el.offsetTop
    const moved = top.current === null ? 0 : top.current - now
    if (moved && !calm()) el.animate?.([{ transform: `translateY(${moved}px)` }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.22, 1, .36, 1)' })
    top.current = now
  }, [lines.length, heard.length, language])

  const hindi = language === 'hindi'
  return (
    <div className="talk">
      <div className="bar">
        <button className="round" aria-label="Cancel" onClick={onCancel}><Icon name="close" size={20} /></button>
        {onLanguage && <button className="pill" lang={hindi ? 'en' : 'hi'} onClick={onLanguage}>{hindi ? 'Hinglish' : 'हिन्दी'}</button>}
      </div>

      <div className="said" role="log" aria-label="Conversation" lang={hindi ? 'hi' : undefined}>
        <div ref={box} className="lines">
          {lines.map((l, n) => {
            const said = l.text.split(' ')
            const kept = keptWords(said, l.marks)
            return (
              <p key={n} className={`${l.who}${l.past ? ' past' : ''}`}>
                {said.map((w, i) => (
                  <span key={i} className={`word${i < (l.words ?? said.length) ? ' in' : ''}${kept.has(i) ? ' kept' : ''}`}>{w} </span>
                ))}
              </p>
            )
          })}
        </div>
        {children}
      </div>

      <ul className="list" aria-live="polite" aria-label="Written down">
        {heard.slice(-4).map((h) => <Row key={h.id} title={h.label} name={`row-${h.id}`}><span className="num">{value(h)}</span></Row>)}
      </ul>

      {!children && <div className="controls">
        <span className="side num" role="timer">{side}</span>
        <button className={`stop${live ? ' live' : ''}`} aria-label="Finish" onClick={onFinish}><span /></button>
        <span className="side"><button className="round" aria-label={paused ? 'Resume' : 'Pause'} onClick={onPause}><Icon name={paused ? 'play' : 'pause'} size={20} /></button></span>
      </div>}
    </div>
  )
}

function useSeconds(running: boolean) {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => clearInterval(timer)
  }, [running])
  return seconds
}

interface Props {
  language: Language
  onLanguage: (l: Language) => void
  onDone: (heard: Heard[]) => void
  onCancel: () => void
}
const other = (l: Language): Language => (l === 'hindi' ? 'hinglish' : 'hindi')

/** A made-up talk, played word by word. It runs where there is no server to talk to. */
export function SampleTalk({ language, onLanguage, onDone, onCancel }: Props) {
  const [line, setLine] = useState(0)
  const [words, setWords] = useState(1)
  const [paused, setPaused] = useState(false)
  const seconds = useSeconds(!paused)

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

  return (
    <Screen
      language={language} onLanguage={() => { onLanguage(other(language)); setWords(1) }}
      lines={TALK.slice(0, line + 1).map((l, n) => ({
        who: l.who, text: l.text[language], past: n < line, words: n < line ? undefined : words,
        marks: l.mark && (n < line || full) ? [l.mark[language]] : [],
      }))}
      heard={heard} side={paused ? 'Paused' : clock(seconds)} paused={paused} live={yours && !paused}
      onPause={() => setPaused(!paused)} onFinish={() => onDone(heard)} onCancel={onCancel}
    />
  )
}

const PROBLEM: Record<Problem, string> = {
  mic: 'The microphone is off.',
  limit: 'That’s all the talks for today.',
  lost: 'The connection dropped.',
}

/** The real thing: your voice to Sarvam, and Sarvam’s voice back. */
export function LiveTalk({ call, language, onLanguage, onDone, onCancel, onRetry, onSample }: Props & { call: Call; onRetry: () => void; onSample: () => void }) {
  const [live, setLive] = useState(OPENING)
  const [paused, setPaused] = useState(false)
  const finish = useRef(onDone)
  finish.current = onDone
  useEffect(() => { setPaused(false); call.subscribe(setLive) }, [call])

  const { lines, hearing, heard, turn, problem } = live
  // A dropped line still keeps whatever was already written down.
  const over = turn === 'ended' && (!problem || heard.length > 0)
  useEffect(() => { if (over) finish.current(heard) }, [over]) // eslint-disable-line
  const seconds = useSeconds(!paused && (turn === 'app' || turn === 'you'))

  const shown: Shown[] = [...lines, ...(hearing ? [{ who: 'you' as const, text: hearing, marks: [] }] : [])].map((l, n, all) => ({ ...l, past: n < all.length - 1 }))
  const stuck = problem && !heard.length
  return (
    <Screen
      language={language} onLanguage={turn !== 'closing' && !lines.some((l) => l.who === 'you') && !hearing && !problem ? () => onLanguage(other(language)) : undefined}
      lines={stuck ? [] : shown} heard={heard} paused={paused} live={turn === 'you' && !paused}
      side={paused ? 'Paused' : turn === 'opening' ? 'Connecting' : turn === 'closing' ? 'Finishing' : clock(seconds)}
      onPause={() => { call.pause(!paused); setPaused(!paused) }} onFinish={call.finish} onCancel={onCancel}
    >
      {stuck && (
        <div className="problem" role="alert">
          <p>{PROBLEM[problem]}</p>
          <div className="choices">
            {problem !== 'limit' && <button className="pill" onClick={onRetry}>Try again</button>}
            <button className="pill" onClick={onSample}>Play the sample</button>
          </div>
        </div>
      )}
    </Screen>
  )
}
