import { useEffect, useRef, useState } from 'react'
import { value, type Entry } from './domain'
import { Row } from './parts'
import { SHOT } from './sample'

/** A payment screenshot becomes a row. Same idea as the talk: what matters turns black. */
export function Shot({ onAdd, onClose }: { onAdd: (e: Entry) => void; onClose: () => void }) {
  const [read, setRead] = useState(false)
  const sheet = useRef<HTMLDivElement>(null)
  useEffect(() => { const t = setTimeout(() => setRead(true), 1100); return () => clearTimeout(t) }, [])
  useEffect(() => { sheet.current?.focus({ preventScroll: true }) }, [])
  return (
    <div className="modal" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <button className="dim" aria-label="Close" onClick={onClose} />
      <div ref={sheet} className="glass panel sheet" role="dialog" aria-modal="true" aria-label="Latest screenshot" tabIndex={-1}>
        <h2>Latest screenshot</h2>
        <div className={`receipt${read ? ' read' : ''}`}>
          {SHOT.lines.map((l) => <p key={l.text} className={`${l.big ? 'big' : ''}${l.kept ? ' keep' : ''}`}>{l.text}</p>)}
        </div>
        <ul className="list" aria-live="polite">
          {read ? <Row title={SHOT.entry.label} name={`row-${SHOT.entry.id}`}><span className="num">{value(SHOT.entry)}</span></Row> : <Row title="Reading" />}
        </ul>
        <button className="main" disabled={!read} onClick={() => onAdd(SHOT.entry)}>Add to today</button>
      </div>
    </div>
  )
}
