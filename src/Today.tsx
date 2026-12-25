import { useState } from 'react'
import { GOALS, left, type Entry, type Heard } from './domain'
import { Ask, EntryRow, Icon, Rolling, Row } from './parts'
import { DAYS, TARGETS, TODAY } from './sample'

interface Props {
  entries: Entry[]
  ask: Heard[]
  checkedIn: boolean
  /** Opens the latest screenshot; left out when there is nothing new to read. */
  onShot?: () => void
  onAnswer: (h: Heard, keep: boolean) => void
  onRemove: (id: string) => void
}

export function Goals({ entries }: { entries: Entry[] }) {
  const values = left(entries, TARGETS)
  return (
    <ul className="list week" aria-label="This week">
      {GOALS.map((g) => <Row key={g.id} icon={g.id} title={g.name}><Rolling text={values[g.id]} /></Row>)}
    </ul>
  )
}

export function Today({ entries, ask, checkedIn, onShot, onAnswer, onRemove }: Props) {
  const [editing, setEditing] = useState(false)
  const on = (day: number) => entries.filter((e) => e.day === day)
  const earlier = Array.from({ length: TODAY }, (_, i) => TODAY - 1 - i).filter((d) => on(d).length)

  return (
      <div className="scroll">
        <div className="title">
          <h1 tabIndex={-1}>{DAYS[TODAY]}</h1>
          {onShot && <button className="round" aria-label="Add from a screenshot" onClick={onShot}><Icon name="plus" size={22} /></button>}
        </div>
        <Goals entries={entries} />

        <section>
          <div className="head">
            <h2>Today</h2>
            {checkedIn && on(TODAY).length > 0 && <button className="plain" onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Edit'}</button>}
          </div>
          <ul className="list">
            {ask.map((h) => <Ask key={h.id} heard={h} onAnswer={(keep) => onAnswer(h, keep)} />)}
            {on(TODAY).map((e) => <EntryRow key={e.id} entry={e} editing={editing} onRemove={() => onRemove(e.id)} />)}
          </ul>
        </section>

        {earlier.map((d) => (
          <section key={d}>
            <div className="head"><h2>{DAYS[d]}</h2></div>
            <ul className="list">{on(d).map((e) => <EntryRow key={e.id} entry={e} />)}</ul>
          </section>
        ))}
      </div>
  )
}
