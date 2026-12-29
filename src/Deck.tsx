import { useEffect, useRef, useState } from 'react'
import { Arrow, Back, Close, Play } from './icons'

/** One card: something said, and what it means once you ask. */
export interface Face {
  id: string
  /** In Latin letters, then in their own. */
  roman: string
  native: string
  language: string
  meaning: string
  /** Never seen before: it comes round open first, then closed. */
  fresh?: boolean
  line?: boolean
  play: (rate?: number) => void
}
interface Card { face: Face; open: boolean }
interface Was { queue: Card[]; missed: string[]; id?: string }

interface Props {
  faces: Face[]
  /** You knew it with the meaning hidden. `slipped` if it took more than one go. */
  knew?: (id: string, slipped: boolean) => void
  undo?: (id: string) => void
  done: () => void
  close?: () => void
  /** On a page that shouldn't speak first, or take the space bar. */
  quiet?: boolean
  /** The first card you're asked about leans both ways by itself, until it's touched. */
  hint?: boolean
}

const open = (faces: Face[]) => faces.filter((f) => f.fresh).map((face) => ({ face, open: true }))
const shut = (faces: Face[]) => faces.map((face) => ({ face, open: false }))
/** Meet the new words, then see which of all of them stayed, then the sentences they came from. */
const deal = (faces: Face[]): Card[] => [...open(faces), ...shut(faces.filter((f) => !f.line)), ...shut(faces.filter((f) => f.line))]

/** Swipe right if you know it, left if you don't. Left shows you, then it comes round again. */
export function Deck({ faces, knew, undo, done, close, quiet, hint }: Props) {
  const [queue, setQueue] = useState(() => deal(faces))
  const [missed, setMissed] = useState<string[]>([])
  const [seen, setSeen] = useState(false)
  const [shown, setShown] = useState(false)
  const [was, setWas] = useState<Was>()
  const [round, setRound] = useState(0)
  const [lean, setLean] = useState(0)
  const total = useRef(queue.length)
  const card = queue[0] as Card | undefined
  const spoke = useRef(!quiet)

  useEffect(() => { if (card && spoke.current) card.face.play(); spoke.current = true }, [round])

  const move = (rest: Card[], from: Was) => {
    setWas(from)
    setSeen(false)
    setShown(false)
    setLean(0)
    setQueue(rest)
    setRound(round + 1)
    if (!rest.length) done()
  }
  if (!card) return null
  const { face } = card
  const facing = card.open || seen
  const slip = () => setMissed(missed.includes(face.id) ? missed : [...missed, face.id])
  const go = (right: boolean) => {
    const rest = queue.slice(1)
    if (card.open) return move(rest, { queue, missed })
    if (right && !shown) {
      knew?.(face.id, missed.includes(face.id))
      return move(rest, { queue, missed, id: facing ? undefined : face.id })
    }
    // Not yet: the first swipe shows what it means, the next one puts it back a few cards down.
    if (!facing) { slip(); setSeen(true); setShown(true); face.play(); return }
    slip()
    const later = [...rest]
    later.splice(2, 0, card)
    move(later, { queue, missed })
  }
  const back = () => { undo?.(was!.id!); setQueue(was!.queue); setMissed(was!.missed); setWas(undefined); setSeen(true); setRound(round + 1) }
  const last = was?.id ? was.queue[0].face : undefined
  const just = card.open || shown
  // The first card with its meaning hidden is where swiping starts to matter.
  const teach = hint && !was?.id && round === faces.filter((f) => f.fresh).length

  return (
    <>
      {close && (
        <header>
          <button className="round" onClick={close} aria-label="Stop"><Close size={20} /></button>
          <span className="bar" role="progressbar" aria-label="Cards done" aria-valuenow={total.current - queue.length} aria-valuemax={total.current}><i style={{ transform: `scaleX(${1 - queue.length / total.current})` }} /></span>
        </header>
      )}
      <div className="deck">
        <p className="note ask">{card.open ? 'New word' : shown ? 'It comes round again' : teach ? 'Swipe right if you know it, left if you don’t' : face.line ? 'Do you understand it?' : 'Do you know it?'}</p>
        <div className="pile">
          {queue.length > 2 && <span className="under third" aria-hidden="true" />}
          {queue[1] && <div className="under" aria-hidden="true"><Words {...queue[1].face} /></div>}
          <Slide key={round} single={just} hint={teach && !seen} keys={!quiet} go={go} stays={!facing ? 'left' : undefined} tap={() => { if (!facing) setSeen(true); face.play() }} lean={setLean}>
            <Words {...face} shown={facing} />
            <div className="hear">
              <button className="key" onClick={() => face.play()}><Play size={14} />Listen</button>
              <button className="key" onClick={() => face.play(0.6)}>Slowly</button>
            </div>
          </Slide>
        </div>
        <p className="note last" role="status">{last && <>{last.roman} means “{last.meaning}”. <button onClick={back}>Undo</button></>}</p>
        {just ? <div className="sides"><button key="next" className="main" onClick={() => go(true)}>Next</button></div> : (
          <div className="sides">
            <button key="no" className={lean < 0 ? 'main' : 'main quiet'} onClick={() => go(false)}><Back size={18} />Not yet</button>
            <button key="yes" className={lean > 0 ? 'main' : 'main quiet'} onClick={() => go(true)}>I know it<Arrow size={18} /></button>
          </div>
        )}
      </div>
    </>
  )
}

const Words = ({ line, language, roman, native, meaning, shown }: Partial<Face> & { shown?: boolean }) => (
  <div className={line ? 'face line' : 'face'}>
    <p className="big" lang={`${language}-Latn`}>{roman}</p>
    <p className="native" lang={language}>{native}</p>
    {shown ? <p className="means">{meaning}</p> : <p className="means note">Tap to see what it means</p>}
  </div>
)

const FAR = 90
/** The card under your finger. The arrow keys do the same. */
function Slide({ keys, single, hint, go, stays, tap, lean, children }: { keys: boolean; single: boolean; hint?: boolean; go: (right: boolean) => void; stays?: 'left'; tap: () => void; lean: (way: number) => void; children: React.ReactNode }) {
  const [x, setX] = useState(0)
  const [held, setHeld] = useState(false)
  const [touched, setTouched] = useState(false)
  const from = useRef<{ x: number; t: number } | undefined>(undefined)
  const gone = useRef(false)
  const leave = (right: boolean) => {
    if (gone.current) return
    lean(0)
    if (!right && stays) { setX(0); return go(false) }
    gone.current = true
    setX((right ? 1 : -1) * Math.max(innerWidth, 600))
    setTimeout(() => go(right), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180)
  }
  useEffect(() => {
    if (!keys) return
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); leave(e.key === 'ArrowRight') }
      else if ((e.key === ' ' || e.key === 'ArrowUp') && !(e.target as HTMLElement).closest?.('button, a, input, select, textarea')) { e.preventDefault(); tap() }
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  })
  const end = (e: React.PointerEvent) => {
    if (!from.current) return
    const by = e.clientX - from.current.x
    const fast = Math.abs(by) / Math.max(1, e.timeStamp - from.current.t) > 0.5 && Math.abs(by) > 30
    from.current = undefined
    setHeld(false)
    if (e.type === 'pointerup' && Math.abs(by) < 6) { setX(0); return tap() }
    if (e.type === 'pointerup' && (fast || Math.abs(by) > FAR)) return leave(by > 0)
    setX(0)
    lean(0)
  }
  return (
    <div className={['slide', held && 'held', hint && !touched && 'hinting'].filter(Boolean).join(' ')} style={{ transform: x ? `translateX(${x}px) rotate(${Math.max(-14, Math.min(14, x / 18))}deg)` : undefined }}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('button') || gone.current) return
        from.current = { x: e.clientX, t: e.timeStamp }
        setHeld(true)
        setTouched(true)
        e.currentTarget.setPointerCapture?.(e.pointerId)
      }}
      onPointerMove={(e) => { if (from.current) { const by = e.clientX - from.current.x; setX(by); lean(Math.abs(by) > FAR ? Math.sign(by) : 0) } }}
      onPointerUp={end} onPointerCancel={end}>
      {!single && <><span className="stamp yes" aria-hidden="true" style={{ opacity: Math.max(0, x / FAR) }}>I know it</span><span className="stamp no" aria-hidden="true" style={{ opacity: Math.max(0, -x / FAR) }}>Not yet</span></>}
      {children}
    </div>
  )
}
