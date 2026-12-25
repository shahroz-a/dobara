import { useRef } from 'react'
import { Actions } from './Morning'
import { Icon } from './parts'
import type { Entry } from './domain'
import evening from './photos/lamp.jpg'
import morningLight from './photos/arcade.jpg'

interface Props {
  morning: boolean
  entries: Entry[]
  done: string[]
  onDo: (ids: string[]) => void
  onTalk: () => void
  onOpen: () => void
}

/** Where most days start and end. Both the check-in and the morning can be done without opening the app. */
export function Lock({ morning, entries, done, onDo, onTalk, onOpen }: Props) {
  const from = useRef<number | null>(null)
  return (
    <div
      className="lock"
      onPointerDown={(e) => { from.current = e.clientY }}
      onPointerUp={(e) => { if (from.current !== null && from.current - e.clientY > 60) onOpen(); from.current = null }}
    >
      <img className="photo" src={morning ? morningLight : evening} alt="" />
      <div className="time">
        <p>{morning ? 'Friday, 25 December' : 'Thursday, 24 December'}</p>
        <h1 tabIndex={-1}>{morning ? '7:40' : '9:30'}</h1>
      </div>

      <div className="notes">
        {morning
          ? <div className="glass panel"><Actions entries={entries} done={done} onDo={onDo} label="Ready for today" /></div>
          : (
            <button className="glass note-card" onClick={onTalk}>
              <span className="app-icon"><Icon name="mic" size={22} /></span>
              <span className="text"><b>How was today?</b><span className="note">Tap and just talk</span></span>
              <span className="note when">now</span>
            </button>
          )}
      </div>
      <button className="open" onClick={onOpen}>Swipe up to open</button>
    </div>
  )
}
