/** A word as it was said, with where it sits in the recording, in seconds. */
export interface Word { text: string; start: number; end: number }

/** One or more words that mean something together. `from` and `to` count words, both included. */
export interface Unit { from: number; to: number; roman: string; meaning: string }

export interface Line { units: Unit[]; english: string }

export interface Reply { text: string; roman: string; english: string }

/** What the server makes of a voice note. */
export interface Lesson { lines: Line[]; replies: Reply[] }

export interface Heard { language: string; words: Word[] }

export const LANGUAGES: Record<string, string> = {
  'hi-IN': 'Hindi', 'bn-IN': 'Bengali', 'kn-IN': 'Kannada', 'ml-IN': 'Malayalam', 'mr-IN': 'Marathi', 'od-IN': 'Odia', 'pa-IN': 'Punjabi',
  'ta-IN': 'Tamil', 'te-IN': 'Telugu', 'gu-IN': 'Gujarati', 'en-IN': 'English', 'as-IN': 'Assamese', 'ur-IN': 'Urdu', 'ne-IN': 'Nepali',
  'kok-IN': 'Konkani', 'ks-IN': 'Kashmiri', 'sd-IN': 'Sindhi', 'sa-IN': 'Sanskrit', 'sat-IN': 'Santali', 'mni-IN': 'Manipuri', 'brx-IN': 'Bodo',
  'mai-IN': 'Maithili', 'doi-IN': 'Dogri',
}
export const languageName = (code: string) => LANGUAGES[code] ?? 'their language'

/** Bulbul speaks these. In the others you still hear them, just no example. */
const SPOKEN = ['hi-IN', 'bn-IN', 'kn-IN', 'ml-IN', 'mr-IN', 'od-IN', 'pa-IN', 'ta-IN', 'te-IN', 'gu-IN', 'en-IN']
export const canSpeak = (code: string) => SPOKEN.includes(code)

/** Languages with a sample to try. */
export const SAMPLED = SPOKEN.filter((code) => code !== 'en-IN').sort((a, b) => LANGUAGES[a].localeCompare(LANGUAGES[b]))

/** Who is speaking in a sample. Family, unless it says otherwise. */
export const WHO: Record<string, string> = { 'kn-IN': 'a landlord', 'mr-IN': 'a neighbour', 'ta-IN': 'a friend' }

/** How a try went: whether they'd understand, which words of the reply didn't come through, and what was heard in Latin letters. */
export interface Check { ok: boolean; missed: number[]; heard: string }

/** Longest message we read out, in letters. */
export const MAX_LETTERS = 600
/** Longest note we take, and the longest piece Sarvam takes in one go. */
export const MAX_SECONDS = 120
export const PIECE_SECONDS = 28
