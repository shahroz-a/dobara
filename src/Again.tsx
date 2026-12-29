import { GAPS } from './memory'

const when = ['Today', 'Tomorrow', ...GAPS.slice(2, 6).map((days) => `${days} days later`)]

/** One word coming back, further apart each time. The days are the ones src/memory.ts really uses. */
export const Again = () => (
  <ol className="live again">
    {when.map((day, i) => (
      <li key={day}>
        <span className="small-card" lang="kn-Latn">neeru{i === 0 && <span className="note" lang="en">water</span>}</span>
        <span className="note">{day}</span>
      </li>
    ))}
  </ol>
)
