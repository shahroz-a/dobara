import type { Line, Reply, Word } from './types'

type Said = [start: number, end: number, text: string, roman: string, meaning: string]
/** A mother's note the app was given, with what it made of it. The voice is a computer's, and the page says so. */
const mother: Said[] = [
  [0.2, 1.018, 'बेटा', 'beta', 'dear, child'], [1.018, 1.528, 'कैसे', 'kaise', 'how'], [1.528, 1.95, 'हो?', 'ho', 'are you'],
  [2.4, 3.04, 'यहाँ', 'yahan', 'here'], [3.04, 3.432, 'बहुत', 'bahut', 'very'], [3.432, 3.865, 'ठंड', 'thand', 'cold'], [3.865, 4.284, 'है,', 'hai', 'it is'], [4.284, 4.935, 'स्वेटर', 'sweater', 'sweater'], [4.935, 5.66, 'पहनना।', 'pehnna', 'wear, put on'],
  [6.11, 7.188, 'संक्रांति', 'sankranti', 'the January harvest festival'], [7.188, 7.529, 'पर', 'par', 'on, for'], [7.529, 8.004, 'घर', 'ghar', 'home'], [8.004, 8.29, 'कब', 'kab', 'when'], [8.29, 8.92, 'आओगे?', 'aaoge', 'will you come'],
  [9.37, 9.99, 'तुम्हारे', 'tumhare', 'you, in “for you”'], [9.99, 10.401, 'लिए', 'liye', 'for'], [10.401, 10.692, 'तिल', 'til', 'sesame'], [10.692, 10.988, 'के', 'ke', 'of'], [10.988, 11.372, 'लड्डू', 'laddu', 'a round sweet'], [11.372, 11.769, 'बनाए', 'banaye', 'made'], [11.769, 12.12, 'हैं।', 'hain', 'have'],
]
/** A landlord's note. Bulbul says it and Saaras times it, once, on the server. */
const landlord = ([
  ['ನಮಸ್ಕಾರ.', 'namaskara', 'hello'],
  ['ನಾಳೆ', 'naale', 'tomorrow'], ['ಬೆಳಿಗ್ಗೆ', 'beligge', 'morning'], ['ನೀರು', 'neeru', 'water'], ['ಬರಲ್ಲ.', 'baralla', 'won’t come'],
  ['ಇವತ್ತು', 'ivattu', 'today'], ['ರಾತ್ರಿ', 'raatri', 'night'], ['ನೀರು', 'neeru', 'water'], ['ತುಂಬಿಸಿಕೊಳ್ಳಿ.', 'tumbisikolli', 'fill some up for yourself'],
  ['ಬಾಡಿಗೆ', 'baadige', 'rent'], ['ಯಾವಾಗ', 'yaavaga', 'when'], ['ಕೊಡ್ತೀರಾ?', 'kodteera', 'will you give'],
] as const).map(([text, roman, meaning]): Said => [0, 0, text, roman, meaning])

const line = (said: Said[]) => (from: number, to: number, english: string): Line => ({
  english, units: said.slice(from, to + 1).map(([, , , roman, meaning], i) => ({ from: from + i, to: from + i, roman, meaning })),
})
export interface Example { who: string; language: string; lang: string; words: Word[]; lines: Line[]; first: number }
const example = (who: string, language: string, lang: string, said: Said[], first: number, lines: [number, number, string][]): Example =>
  ({ who, language, lang, first, words: said.map(([start, end, text]) => ({ text, start, end })), lines: lines.map((l) => line(said)(...l)) })
export const examples = [
  example('Landlord', 'Kannada', 'kn', landlord, 3, [[0, 0, 'Hello.'], [1, 4, 'There’s no water tomorrow morning.'], [5, 8, 'Fill some up tonight.'], [9, 11, 'When will you pay the rent?']]),
  example('Mother', 'Hindi', 'hi', mother, 18, [[0, 2, 'Dear, how are you?'], [3, 8, 'It’s very cold here, you need to wear a sweater.'], [9, 13, 'When will you come home for Sankranti?'], [14, 20, 'I have made sesame laddoos for you.']]),
]
/** Kept before you arrive: water and rent from the landlord, laddu from the mother. */
export const KEPT = ['0.3', '0.9', '1.18']
/** The times Saaras gave, or an even share of the note if it heard a different number of words. */
export const timedBy = (words: Word[], heard: Word[]): Word[] => {
  if (heard.length === words.length) return words.map((w, i) => ({ ...w, start: heard[i].start, end: heard[i].end }))
  const from = heard[0]?.start ?? 0
  const all = words.reduce((n, w) => n + w.text.length, 0)
  let at = from
  return words.map((w) => { const start = at; at += (((heard.at(-1)?.end ?? 1) - from) * w.text.length) / all; return { ...w, start, end: at } })
}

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
