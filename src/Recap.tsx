import { useEffect, useState } from 'react'
import { rupees, total, type Entry } from './domain'
import { Icon } from './parts'
import { DAYS, TARGETS } from './sample'
import chai from './photos/chai.jpg'
import sport from './photos/rally.jpg'
import table from './photos/meal.jpg'
import water from './photos/backwaters.jpg'

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven']
const many = (n: number, one: string, more: string) => `${WORDS[n] ?? n} ${n === 1 ? one : more}`

/** The week as four short lines. A Sarvam voice will read the same lines aloud. */
export function recap(entries: Entry[], today: number) {
  const spent = total(entries, 'money')
  const gym = total(entries, 'gym')
  const home = total(entries, 'home')
  const by = (d: number) => entries.filter((e) => e.day === d && e.amount > 0).length
  const quiet = Array.from({ length: today + 1 }, (_, d) => d).reduce((a, d) => (by(d) < by(a) ? d : a), 0)
  return [
    { photo: chai, text: spent <= TARGETS.money ? `You spent ${rupees(spent)}. ${rupees(TARGETS.money - spent)} is still yours.` : `You spent ${rupees(spent)}, a little over.` },
    { photo: sport, text: `${many(gym, 'gym day', 'gym days')}. ${gym >= TARGETS.gym ? 'That’s all of them.' : `${many(TARGETS.gym - gym, 'more', 'more')} and you’re done.`}` },
    { photo: table, text: `${many(home, 'call', 'calls')} home. ${home >= TARGETS.home ? 'They loved it.' : 'They’d love another.'}` },
    { photo: water, text: `${DAYS[quiet]} was the quiet one. Keep one like that.` },
  ]
}

export function Recap({ entries, today }: { entries: Entry[]; today: number }) {
  const lines = recap(entries, today)
  const [at, setAt] = useState(0)
  const [words, setWords] = useState(99)
  const [playing, setPlaying] = useState(false)
  const said = lines[at].text.split(' ')
  const full = words >= said.length

  useEffect(() => {
    if (!playing) return
    const timer = setTimeout(() => {
      if (!full) setWords(words + 1)
      else if (at < lines.length - 1) { setAt(at + 1); setWords(1) }
      else setPlaying(false)
    }, full ? 1600 : 260)
    return () => clearTimeout(timer)
  }, [playing, words, at, full, lines.length])

  const jump = (to: number) => { setAt(Math.max(0, Math.min(lines.length - 1, to))); setWords(playing ? 1 : 99) }
  const play = () => {
    if (!playing) { if (at === lines.length - 1) setAt(0); setWords(1) }
    setPlaying(!playing)
  }

  return (
    <div className="over-photo recap">
      {lines.map((l, i) => <img key={i} className={`photo${i === at ? ' on' : ''}`} src={l.photo} alt="" />)}
      <div className="top-text"><h1 tabIndex={-1}>Your week</h1></div>
      <div className="story">
        <p key={at} aria-live="polite">{said.map((w, i) => <span key={i} className={`word${i < words ? ' in' : ''}`}>{w} </span>)}</p>
        <div className="glass dark player">
          <div className="marks" role="img" aria-label={`Part ${at + 1} of ${lines.length}`}>{lines.map((_, i) => <i key={i} className={i <= at ? 'on' : ''} />)}</div>
          <div className="keys">
            <button aria-label="Back" onClick={() => jump(at - 1)}><Icon name="back" size={26} /></button>
            <button aria-label={playing ? 'Pause' : 'Play'} onClick={play}><Icon name={playing ? 'pause' : 'play'} size={34} /></button>
            <button aria-label="Next" onClick={() => jump(at + 1)}><Icon name="next" size={26} /></button>
          </div>
        </div>
      </div>
    </div>
  )
}
