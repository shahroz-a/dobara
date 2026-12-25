import type { Heard } from './domain'

export type Language = 'hinglish' | 'hindi'

/** Audio both ways is raw 16-bit mono PCM, sent as binary frames beside these messages. */
export const MIC_RATE = 16000
export const VOICE_RATE = 24000

/** A talk closes itself after this, so an open phone can't run up a bill. */
export const MAX_SECONDS = 180

export type FromApp =
  | { type: 'start'; language: Language; day: number; week: string[] }
  | { type: 'finish' }

export type FromServer =
  | { type: 'hearing'; text: string }
  | { type: 'line'; id: number; who: 'app' | 'you'; text: string }
  /** What a line of yours turned into, and anything it took back. */
  | { type: 'noted'; id: number; marks: string[]; heard: Heard[]; removed: string[] }
  /** The app has finished speaking its line. */
  | { type: 'spoken' }
  | { type: 'end' }
  | { type: 'problem'; reason: Problem }

export type Problem = 'mic' | 'limit' | 'lost'
