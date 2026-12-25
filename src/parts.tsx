import type { ReactNode } from 'react'
import { value, type Entry, type GoalId, type Heard } from './domain'
import { TODAY } from './sample'

const PATHS = {
  money: 'M7 5h10M7 9.500h10M7 5h3.500a4.500 4.500 0 0 1 0 9H7l7.500 6',
  gym: 'M3 9.500v5M6.500 6.500v11M17.500 6.500v11M21 9.500v5M6.500 12h11',
  home: 'M4 11.200 12 4.500l8 6.700M6.200 9.500V19h11.600V9.500',
  mic: 'M12 3.500a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0v-5a3 3 0 0 0-3-3ZM5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3',
  check: 'M5.500 12.500 10 17l8.500-9.500',
  close: 'M6 6l12 12M18 6 6 18',
  pause: 'M9 6v12M15 6v12',
  play: 'M8.500 5.500v13l10-6.500Z',
  minus: 'M7 12h10',
  plus: 'M12 5v14M5 12h14',
  day: 'M5 7h14M5 12h14M5 17h8',
  week: 'M7 4.500v3M17 4.500v3M4.500 10h15M6.500 6h11a2 2 0 0 1 2 2v9.500a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z',
  phone: 'M8.200 4.500 10 8.700 8.200 10.300a11 11 0 0 0 5.500 5.500l1.600-1.800 4.200 1.800v2.700a1.500 1.500 0 0 1-1.600 1.500A14.600 14.600 0 0 1 4 6.100a1.500 1.500 0 0 1 1.500-1.600Z',
  back: 'M17.500 6v12L9 12ZM6.500 6v12',
  next: 'M6.500 6v12l8.500-6ZM17.500 6v12',
}

export function Icon({ name, size = 24 }: { name: keyof typeof PATHS; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}

/** The one row everything in the app is made of. */
export function Row({ icon, before, title, note, children, name }: {
  icon?: GoalId; before?: ReactNode; title: string; note?: string; children?: ReactNode
  /** Lets a row travel from the talk to the day it lands in. */
  name?: string
}) {
  return (
    <li className="row" style={name ? { viewTransitionName: name } : undefined}>
      {before}
      {icon && <Icon name={icon} />}
      <div className="cell">
        <div className="text"><span>{title}</span>{note && <span className="note">{note}</span>}</div>
        {children && <div className="end">{children}</div>}
      </div>
    </li>
  )
}

/** A value whose changed characters slip in, last one first. */
export function Rolling({ text }: { text: string }) {
  const chars = [...text]
  return (
    <span className="num">
      <span className="sr">{text}</span>
      <span aria-hidden="true">{chars.map((c, i) => <span key={`${chars.length - i}${c}`} className="digit" style={{ animationDelay: `${(chars.length - 1 - i) * 40}ms` }}>{c}</span>)}</span>
    </span>
  )
}

const FROM = { screenshot: 'From a screenshot', calendar: 'From your calendar', talk: undefined }

export function EntryRow({ entry, editing, onRemove }: { entry: Entry; editing?: boolean; onRemove?: () => void }) {
  return (
    <Row
      title={entry.label} note={FROM[entry.source]} name={entry.day === TODAY ? `row-${entry.id}` : undefined}
      before={editing && <button className="remove" aria-label={`Remove ${entry.label}`} onClick={onRemove}><Icon name="minus" size={18} /></button>}
    >
      <span className="num">{value(entry)}</span>
    </Row>
  )
}

/** The only time the app asks anything: it wasn't sure, so it says what it heard and offers both answers. */
export function Ask({ heard, onAnswer }: { heard: Heard; onAnswer: (keep: boolean) => void }) {
  return (
    <li className="row ask" style={{ viewTransitionName: `row-${heard.id}` }}>
      <div className="cell">
        <div className="top">
          <div className="text"><span>{heard.label}</span><span className="note">{heard.question!.text}</span></div>
          <div className="end"><span className="num">{value(heard)}</span></div>
        </div>
        <div className="choices">
          {heard.question!.options.map((o) => <button key={o.label} className="pill" onClick={() => onAnswer(o.keep)}>{o.label}</button>)}
        </div>
      </div>
    </li>
  )
}

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
