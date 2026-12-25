import { perDay, rupees, total, type Entry, type Heard } from './domain'
import { Ask, Icon, Row } from './parts'
import { DAYS, TARGETS, TODAY } from './sample'
import { Goals } from './Today'

/** What the night agent will have ready. Nothing goes out until a tap says so. */
export function ready(entries: Entry[]) {
  const limit = perDay(entries, TARGETS, 6 - TODAY)
  return [
    total(entries, 'home') < TARGETS.home && { id: 'call', title: 'Call home', note: '“Free for a call at 8:30?”', act: 'Send', after: 'Sent' },
    total(entries, 'gym') < TARGETS.gym && { id: 'gym', title: 'Gym tomorrow at 8', note: 'Your morning is free', act: 'Add', after: 'Added' },
    limit > 0 && { id: 'limit', title: `${rupees(limit)} a day`, note: 'Keeps you on track until Sunday', act: 'Set', after: 'Set' },
  ].filter((x) => x !== false)
}

export const open = (entries: Entry[], done: string[]) => ready(entries).filter((t) => !done.includes(t.id))

export function Actions({ entries, done, onDo, ask = [], onAnswer, label }: {
  entries: Entry[]; done: string[]; onDo: (ids: string[]) => void; label: string
  ask?: Heard[]; onAnswer?: (h: Heard, keep: boolean) => void
}) {
  return (
    <ul className="list" aria-label={label}>
      {ask.map((h) => <Ask key={h.id} heard={h} onAnswer={(keep) => onAnswer?.(h, keep)} />)}
      {ready(entries).map((t) => (
        <Row key={t.id} title={t.title} note={t.note}>
          {done.includes(t.id)
            ? <span className="did"><Icon name="check" size={20} />{t.after}</span>
            : <button className="pill" onClick={() => onDo([t.id])}>{t.act}</button>}
        </Row>
      ))}
    </ul>
  )
}

export function Morning({ entries, ask, done, onAnswer, onDo, onRestart }: {
  entries: Entry[]; ask: Heard[]; done: string[]
  onAnswer: (h: Heard, keep: boolean) => void; onDo: (ids: string[]) => void; onRestart: () => void
}) {
  return (
    <div className="scroll">
      <h1 tabIndex={-1}>{DAYS[TODAY + 1]}</h1>
      <Actions entries={entries} done={done} onDo={onDo} ask={ask} onAnswer={onAnswer} label="Ready for today" />
      <section>
        <div className="head"><h2>This week</h2></div>
        <Goals entries={entries} />
      </section>
      <p className="fine">Sample data. Nothing is really sent. <button className="plain" onClick={onRestart}>Start over</button></p>
    </div>
  )
}
