export type GoalId = 'money' | 'gym' | 'home'
export type Source = 'talk' | 'screenshot' | 'calendar'

/** One thing the app has written down. The person never fills this in by hand. */
export interface Entry {
  id: string
  goal: GoalId
  label: string
  /** Shown on the right when it isn't an amount. */
  detail?: string
  /** Rupees for money, 1 for a session or call, 0 for "didn't happen". */
  amount: number
  /** 0 = Monday … 6 = Sunday */
  day: number
  source: Source
}

export interface Heard extends Entry {
  /** How sure we are, 0 to 1. */
  confidence: number
  question?: Question
}

export interface Question {
  text: string
  options: { label: string; keep: boolean }[]
}

export interface Targets { money: number; gym: number; home: number }

/** At or above this we save quietly. Below it we ask one question. */
export const SURE = 0.8

export function settle(heard: Heard[]): { saved: Entry[]; ask: Heard[] } {
  const saved: Entry[] = []
  const ask: Heard[] = []
  for (const h of heard) {
    // Something we can't phrase a question about is still shown for undo, never dropped.
    if (h.confidence < SURE && h.question) ask.push(h)
    else saved.push(toEntry(h))
  }
  return { saved, ask }
}

export function toEntry({ confidence: _c, question: _q, ...entry }: Heard): Entry {
  return entry
}

/** Adds entries once, so replaying a talk or a retry can't count anything twice. */
export function add(entries: Entry[], extra: Entry[]): Entry[] {
  const seen = new Set(entries.map((e) => e.id))
  return [...entries, ...extra.filter((e) => !seen.has(e.id) && seen.add(e.id))]
}

export const total = (entries: Entry[], goal: GoalId) =>
  entries.reduce((sum, e) => (e.goal === goal ? sum + e.amount : sum), 0)

export const rupees = (n: number) => '₹' + n.toLocaleString('en-IN')

/** What the week still has in it, one short value per goal. */
export function left(entries: Entry[], targets: Targets): Record<GoalId, string> {
  const money = targets.money - total(entries, 'money')
  const toGo = (goal: 'gym' | 'home') => {
    const n = targets[goal] - total(entries, goal)
    return n > 0 ? `${n} to go` : 'Done'
  }
  return { money: money >= 0 ? `${rupees(money)} left` : `${rupees(-money)} over`, gym: toGo('gym'), home: toGo('home') }
}

/** What's left, shared over the days that remain, rounded down to ₹10. */
export function perDay(entries: Entry[], targets: Targets, daysLeft: number): number {
  const left = targets.money - total(entries, 'money')
  if (left <= 0 || daysLeft <= 0) return 0
  return Math.floor(left / daysLeft / 10) * 10
}

export const GOALS: { id: GoalId; name: string }[] = [
  { id: 'money', name: 'Spending' },
  { id: 'gym', name: 'Gym' },
  { id: 'home', name: 'Calls home' },
]

/** What a row shows on its right. */
export const value = (e: Entry) => (e.goal === 'money' ? rupees(e.amount) : e.detail ?? '')
