import type { Entry, Heard, Targets } from './domain'
import type { Language } from './protocol'

/** Everything here is made up, so the screens have a week to show and work without a server. */
export const TARGETS: Targets = { money: 4000, gym: 4, home: 2 }
export const TODAY = 3 // Thursday

export const WEEK: Entry[] = [
  { id: 'w1', goal: 'money', label: 'Groceries', amount: 1240, day: 0, source: 'screenshot' },
  { id: 'w2', goal: 'gym', label: 'Push day', detail: '50 min', amount: 1, day: 0, source: 'talk' },
  { id: 'w3', goal: 'home', label: 'Called home', detail: '12 min', amount: 1, day: 1, source: 'talk' },
  { id: 'w4', goal: 'money', label: 'Dinner with friends', amount: 760, day: 1, source: 'talk' },
  { id: 'w5', goal: 'gym', label: 'Pull day', detail: '40 min', amount: 1, day: 2, source: 'calendar' },
  { id: 'w6', goal: 'money', label: 'Cab', amount: 350, day: 3, source: 'screenshot' },
]

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

type Said = Record<Language, string>

export interface Line {
  who: 'app' | 'you'
  text: Said
  /** The words that turned into an entry. */
  mark?: Said
  heard?: Heard[]
}

export const TALK: Line[] = [
  {
    who: 'app',
    text: { hinglish: 'How was today?', hindi: 'आज का दिन कैसा रहा?' },
  },
  {
    who: 'you',
    text: { hinglish: 'Aaj lunch bahar kiya, 450 rupaye.', hindi: 'आज लंच बाहर किया, 450 रुपये।' },
    mark: { hinglish: 'lunch bahar kiya, 450 rupaye', hindi: 'लंच बाहर किया, 450 रुपये' },
    heard: [{ id: 't1', goal: 'money', label: 'Lunch out', amount: 450, day: TODAY, source: 'talk', confidence: 0.97 }],
  },
  {
    who: 'you',
    text: { hinglish: 'Gym bhi ho gaya, 45 minute legs.', hindi: 'जिम भी हो गया, 45 मिनट लेग्स।' },
    mark: { hinglish: 'Gym bhi ho gaya, 45 minute legs', hindi: 'जिम भी हो गया, 45 मिनट लेग्स' },
    heard: [{ id: 't2', goal: 'gym', label: 'Leg day', detail: '45 min', amount: 1, day: TODAY, source: 'talk', confidence: 0.95 }],
  },
  {
    who: 'app',
    text: { hinglish: 'Nice one. And the call home?', hindi: 'बहुत बढ़िया। और घर पर फ़ोन?' },
  },
  {
    who: 'you',
    text: { hinglish: 'Reh gaya. Kal subah yaad dilana.', hindi: 'रह गया। कल सुबह याद दिलाना।' },
    mark: { hinglish: 'Kal subah yaad dilana', hindi: 'कल सुबह याद दिलाना' },
    heard: [{ id: 't3', goal: 'home', label: 'Call home', detail: 'Tomorrow', amount: 0, day: TODAY, source: 'talk', confidence: 0.93 }],
  },
  {
    who: 'you',
    text: { hinglish: 'Haan, aur chai snacks pe do sau.', hindi: 'हाँ, और चाय स्नैक्स पे दो सौ।' },
    mark: { hinglish: 'chai snacks pe do sau', hindi: 'चाय स्नैक्स पे दो सौ' },
    heard: [{
      id: 't4', goal: 'money', label: 'Chai and snacks', amount: 200, day: TODAY, source: 'talk', confidence: 0.58,
      question: {
        text: 'Extra, or part of lunch?',
        options: [{ label: 'Extra', keep: true }, { label: 'Part of lunch', keep: false }],
      },
    }],
  },
  {
    who: 'app',
    text: { hinglish: "Got it. Good night.", hindi: 'लिख लिया। शुभ रात्रि।' },
  },
]

/** The latest screenshot on the phone, as Document AI will hand it over: text, and which bits matter. */
export const SHOT: { lines: { text: string; big?: boolean; kept?: boolean }[]; entry: Entry } = {
  lines: [
    { text: 'Paid' },
    { text: '₹200', big: true, kept: true },
    { text: 'Metro card recharge', kept: true },
    { text: '24 December, 6:12 pm' },
    { text: 'Transaction successful' },
  ],
  entry: { id: 's1', goal: 'money', label: 'Metro card', amount: 200, day: TODAY, source: 'screenshot' },
}

/** Things worth bringing up on the next call home, picked up from earlier talks. */
export const TOPICS = [
  { id: 'dal', title: 'Ask for the dal recipe', note: 'You liked it last visit' },
  { id: 'phone', title: 'Papa’s new phone', note: 'Did the photos move over?' },
  { id: 'gym', title: 'You’re back at the gym', note: 'They asked on Tuesday' },
]
