import { GAPS } from './memory'

// Days since you met it, squeezed so the first week isn't lost next to the third month.
const days = GAPS.reduce<number[]>((all, gap) => [...all, (all[all.length - 1] ?? 0) + gap], [])
const last = days[days.length - 1]
const W = 960, TOP = 8, FLOOR = 220
const x = (day: number) => (day / last) ** 0.42 * W
/** How far it falls before the next time, the same each time, over a longer and longer wait. */
const LOSS = 0.8
const y = (left: number) => FLOOR - left * (FLOOR - TOP)
const fall = (from: number, to: number, loss: number) => Array.from({ length: 24 }, (_, i) => {
  const s = (i + 1) / 24
  return `L${(x(from) + (x(to) - x(from)) * s).toFixed(1)} ${y(Math.exp(-loss * s)).toFixed(1)}`
}).join('')

const kept = `M0 ${TOP}` + days.slice(0, -1).map((d, i) => fall(d, days[i + 1], LOSS) + `L${x(days[i + 1]).toFixed(1)} ${TOP}`).join('')
const once = `M0 ${TOP}` + Array.from({ length: 60 }, (_, i) => { const at = ((i + 1) / 60) * W; return `L${at.toFixed(1)} ${y(Math.exp(-at / (x(1) / LOSS))).toFixed(1)}` }).join('')

/** The learning curve, with the days src/memory.ts really uses. */
export const Curve = () => (
  <div className="live curve">
    <svg viewBox={`0 0 ${W} ${FLOOR}`} role="img" aria-label={`A word returns after ${GAPS.slice(1).join(', ')} days. Each time it takes longer to fade. Told only once, it is gone within days.`}>
      <path className="base" d={`M0 ${FLOOR}H${W}`} /><path className="once" d={once} /><path d={kept} />
    </svg>
    <ol aria-hidden="true">{days.map((d, i) => <li key={d} className="note" style={{ left: `${(x(d) / W) * 100}%` }}>{i ? `${GAPS[i]} ${GAPS[i] === 1 ? 'day' : 'days'}` : 'Today'}</li>)}</ol>
    <p className="note names"><span>With Dobara</span><span>Told once</span></p>
  </div>
)
