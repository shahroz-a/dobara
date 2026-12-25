import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Accessory, Dock, type Tab } from './Dock'
import { add, settle, toEntry, type Entry, type Heard } from './domain'
import { Family } from './Family'
import { Lock } from './Lock'
import { Morning, open } from './Morning'
import { Recap } from './Recap'
import { SHOT, TODAY, WEEK, type Language } from './sample'
import { Shot } from './Shot'
import { StatusBar } from './StatusBar'
import { Talk } from './Talk'
import { Today } from './Today'

interface State {
  view: 'lock' | 'talk' | 'app'
  tab: Tab
  /** The next day, once the night agent has been through. */
  morning: boolean
  entries: Entry[]
  ask: Heard[]
  done: string[]
  checkedIn: boolean
  language: Language
}

const START: State = { view: 'lock', tab: 'today', morning: false, entries: WEEK, ask: [], done: [], checkedIn: false, language: 'hinglish' }
const KEY = 'resolution-preview-4'

function load(): State {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as State | null
    // A talk can't resume half way, so it goes back to the lock screen it started from.
    if (saved?.entries) return { ...START, ...saved, view: saved.view === 'talk' ? 'lock' : saved.view }
  } catch { /* storage can be blocked; the sample week still works */ }
  return START
}

/** Rows and glass glide from one screen to the next where the browser can do it. */
function glide(change: () => void) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return change()
  document.startViewTransition(() => flushSync(change))
}

export function App() {
  const [state, setState] = useState(load)
  const [shot, setShot] = useState(false)
  const { view, tab, morning, entries, ask, done, checkedIn, language } = state
  const root = useRef<HTMLElement>(null)
  const first = useRef(true)

  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* as above */ } }, [state])
  useEffect(() => {
    if (first.current) { first.current = false; return }
    root.current?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true })
  }, [view, tab, morning])

  const set = (part: Partial<State> | ((s: State) => Partial<State>)) =>
    glide(() => setState((s) => ({ ...s, ...(typeof part === 'function' ? part(s) : part) })))
  const answer = (h: Heard, keep: boolean) => set((s) => ({
    ask: s.ask.filter((a) => a.id !== h.id),
    entries: keep ? add(s.entries, [toEntry(h)]) : s.entries,
  }))
  const act = (ids: string[]) => setState((s) => ({ ...s, done: [...s.done, ...ids] }))
  const left = open(entries, done)
  const today = morning ? TODAY + 1 : TODAY
  const photo = view === 'lock' || (view === 'app' && tab !== 'today')

  return (
    <div className={`device${photo ? ' photo-behind' : ''}`}>
      <StatusBar time={morning ? '7:40' : '9:30'} />
      <main ref={root} key={`${view}${tab}${morning}`}>
        {view === 'lock' && <Lock morning={morning} entries={entries} done={done} onDo={act} onTalk={() => set({ view: 'talk' })} onOpen={() => set({ view: 'app', tab: 'today' })} />}
        {view === 'talk' && (
          <Talk
            language={language} onLanguage={(l) => setState((s) => ({ ...s, language: l }))} onCancel={() => set({ view: 'app', tab: 'today' })}
            onDone={(heard) => {
              const result = settle(heard)
              set((s) => ({ view: 'app', tab: 'today', checkedIn: heard.length > 0, entries: add(s.entries, result.saved), ask: result.ask }))
            }}
          />
        )}
        {view === 'app' && tab === 'today' && (morning
          ? <Morning entries={entries} ask={ask} done={done} onAnswer={answer} onDo={act} onRestart={() => set({ ...START, language })} />
          : (
            <Today
              entries={entries} ask={ask} checkedIn={checkedIn} onAnswer={answer}
              onShot={entries.some((e) => e.id === SHOT.entry.id) ? undefined : () => setShot(true)}
              onRemove={(id) => set((s) => ({ entries: s.entries.filter((e) => e.id !== id) }))}
            />
          ))}
        {view === 'app' && tab === 'family' && (
          <Family
            entries={entries} today={today}
            onCalled={(length) => set((s) => ({ entries: [...s.entries, { id: `call-${s.entries.length}`, goal: 'home', label: 'Called home', detail: length, amount: 1, day: today, source: 'talk' }] }))}
          />
        )}
        {view === 'app' && tab === 'week' && <Recap entries={entries} today={today} />}
      </main>
      {view === 'app' && (
        <Dock tab={tab} onTab={(t) => set({ tab: t })}>
          {tab === 'today' && !morning && !checkedIn && <Accessory text="How was today?" act="Check in" icon="mic" onClick={() => set({ view: 'talk' })} />}
          {tab === 'today' && !morning && checkedIn && <Accessory text="See you at 7:40" act="Skip ahead" onClick={() => set({ view: 'lock', morning: true })} />}
          {tab === 'today' && morning && left.length > 1 && <Accessory text={`${left.length} ready`} act={left.length === 3 ? 'Do all three' : 'Do both'} onClick={() => act(left.map((t) => t.id))} />}
        </Dock>
      )}
      {shot && <Shot onClose={() => setShot(false)} onAdd={(e) => glide(() => { setShot(false); setState((s) => ({ ...s, entries: add(s.entries, [e]) })) })} />}
    </div>
  )
}
