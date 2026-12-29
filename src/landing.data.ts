import type { Line, Reply, Word } from './types'

/** A note the app was given, with what it made of it. The voice is a computer's, and the page says so. */
const said: [number, number, string, string, string][] = [
  [0.2, 1.018, 'बेटा', 'beta', 'dear, child'], [1.018, 1.528, 'कैसे', 'kaise', 'how'], [1.528, 1.95, 'हो?', 'ho', 'are you'],
  [2.4, 3.04, 'यहाँ', 'yahan', 'here'], [3.04, 3.432, 'बहुत', 'bahut', 'very'], [3.432, 3.865, 'ठंड', 'thand', 'cold'], [3.865, 4.284, 'है,', 'hai', 'it is'], [4.284, 4.935, 'स्वेटर', 'sweater', 'sweater'], [4.935, 5.66, 'पहनना।', 'pehnna', 'wear, put on'],
  [6.11, 7.188, 'संक्रांति', 'sankranti', 'the January harvest festival'], [7.188, 7.529, 'पर', 'par', 'on, for'], [7.529, 8.004, 'घर', 'ghar', 'home'], [8.004, 8.29, 'कब', 'kab', 'when'], [8.29, 8.92, 'आओगे?', 'aaoge', 'will you come'],
  [9.37, 9.99, 'तुम्हारे', 'tumhare', 'you, in “for you”'], [9.99, 10.401, 'लिए', 'liye', 'for'], [10.401, 10.692, 'तिल', 'til', 'sesame'], [10.692, 10.988, 'के', 'ke', 'of'], [10.988, 11.372, 'लड्डू', 'laddu', 'a round sweet'], [11.372, 11.769, 'बनाए', 'banaye', 'made'], [11.769, 12.12, 'हैं।', 'hain', 'have'],
]
export const words: Word[] = said.map(([start, end, text]) => ({ text, start, end }))
const line = (from: number, to: number, english: string): Line => ({
  english, units: said.slice(from, to + 1).map(([, , , roman, meaning], i) => ({ from: from + i, to: from + i, roman, meaning })),
})
export const lines: Line[] = [
  line(0, 2, 'Dear, how are you?'),
  line(3, 8, 'It’s very cold here, you need to wear a sweater.'),
  line(9, 13, 'When will you come home for Sankranti?'),
  line(14, 20, 'I have made sesame laddoos for you.'),
]
export const [THAND, SANKRANTI, LADDU] = [5, 9, 18]

export const reply: Reply = { text: 'मैं ठीक हूँ, संक्रांति पर घर आ रहा हूँ।', roman: 'main theek hoon, sankranti par ghar aa raha hoon.', english: 'I’m doing well, coming home for Sankranti.' }
/** Two tries at the reply, and what the app answered to each. */
export const tries = [
  { name: 'First try', ok: false, missed: 6, heard: 'Main theek hun, sankranti par ghar kha raha hun' },
  { name: 'Second try', ok: true, missed: -1, heard: '' },
]

export const SCRIPT: Record<string, string> = {
  'hi-IN': 'हिन्दी', 'bn-IN': 'বাংলা', 'kn-IN': 'ಕನ್ನಡ', 'ml-IN': 'മലയാളം', 'mr-IN': 'मराठी', 'od-IN': 'ଓଡ଼ିଆ', 'pa-IN': 'ਪੰਜਾਬੀ', 'ta-IN': 'தமிழ்', 'te-IN': 'తెలుగు', 'gu-IN': 'ગુજરાતી',
}
export const SARVAM = [
  ['Saaras', 'hears every word, and when it was said'],
  ['Sarvam 105B', 'explains each word and suggests replies'],
  ['Bulbul', 'says a reply first, so you know how it sounds'],
  ['Prism', 'decides whether they’d understand you'],
]
