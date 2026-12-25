import { useEffect, useState } from 'react'
import { total, type Entry } from './domain'
import { clock, Icon, Row } from './parts'
import { DAYS, TARGETS, TOPICS } from './sample'
import table from './photos/meal.jpg'

interface Props { entries: Entry[]; today: number; onCalled: (minutes: string) => void }

/** The call home, with something to say. Ending it ticks off the week by itself. */
export function Family({ entries, today, onCalled }: Props) {
  const [told, setTold] = useState<string[]>([])
  const [seconds, setSeconds] = useState<number | null>(null)
  const live = seconds !== null
  const last = entries.findLast((e) => e.goal === 'home' && e.amount > 0)
  const toGo = TARGETS.home - total(entries, 'home')

  useEffect(() => {
    if (!live) return
    const timer = setInterval(() => setSeconds((s) => (s ?? 0) + 1), 1000)
    return () => clearInterval(timer)
  }, [live])

  return (
    <div className="over-photo">
      <img className="photo" src={table} alt="" />
      <div className="top-text">
        <h1 tabIndex={-1}>Family</h1>
        <p role={live ? 'timer' : undefined}>{live ? clock(seconds) : last && `Last call ${last.day === today ? 'today' : DAYS[last.day]}, ${last.detail}`}</p>
      </div>
      <div className="glass panel talk-about">
        <h2>Talk about</h2>
        <ul className="list">
          {TOPICS.map((t) => {
            const on = told.includes(t.id)
            return (
              <Row
                key={t.id} title={t.title} note={t.note}
                before={<button className="tick" role="checkbox" aria-checked={on} aria-label={t.title} onClick={() => setTold(on ? told.filter((x) => x !== t.id) : [...told, t.id])}><span>{on && <Icon name="check" size={18} />}</span></button>}
              />
            )
          })}
        </ul>
        {live
          ? <button className="main end-call" onClick={() => { onCalled(clock(seconds)); setSeconds(null) }}>End call</button>
          : <button className="main" onClick={() => setSeconds(0)}><Icon name="phone" size={22} />{toGo > 0 ? 'Call' : 'Call again'}</button>}
      </div>
    </div>
  )
}
