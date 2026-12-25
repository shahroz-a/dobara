import type { ReactNode } from 'react'
import { Icon } from './parts'

export type Tab = 'today' | 'family' | 'week'
const TABS = [{ id: 'today', name: 'Today', icon: 'day' }, { id: 'family', name: 'Family', icon: 'phone' }, { id: 'week', name: 'Week', icon: 'week' }] as const

/** Everything floats here on glass: what to do now, then where to go. */
export function Dock({ tab, onTab, children }: { tab: Tab; onTab: (t: Tab) => void; children?: ReactNode }) {
  return (
    <div className={`dock ${tab}`}>
      {children}
      <nav className={`glass tabs${tab === 'week' ? ' dark' : ''}`} aria-label="Main">
        {TABS.map((t) => (
          <button key={t.id} className="tab" aria-current={tab === t.id ? 'page' : undefined} onClick={() => onTab(t.id)}>
            <Icon name={t.icon} /><span>{t.name}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}

export function Accessory({ text, act, icon, onClick }: { text: string; act: string; icon?: 'mic'; onClick: () => void }) {
  return (
    <div className="glass accessory">
      <span>{text}</span>
      <button className="go" onClick={onClick}>{icon && <Icon name={icon} size={20} />}{act}</button>
    </div>
  )
}
