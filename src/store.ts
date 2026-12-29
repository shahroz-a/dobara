import type { Line, Reply, Word } from './types'

export interface Note {
  id: number
  language: string
  seconds: number
  /** The recording, on this phone and nowhere else. */
  audio: ArrayBuffer
  words: Word[]
  lines: Line[]
  replies: Reply[]
  /** First word of each unit the person kept. */
  kept: number[]
  sample?: boolean
  /** Pasted as text, and read by a computer voice. */
  pasted?: boolean
}

const open = () => new Promise<IDBDatabase>((resolve, reject) => {
  const r = indexedDB.open('dobara', 1)
  r.onupgradeneeded = () => r.result.createObjectStore('notes', { keyPath: 'id' })
  r.onsuccess = () => resolve(r.result)
  r.onerror = () => reject(r.error)
})
async function run<T>(mode: IDBTransactionMode, go: (s: IDBObjectStore) => IDBRequest<T>) {
  const db = await open()
  return new Promise<T>((resolve, reject) => {
    const r = go(db.transaction('notes', mode).objectStore('notes'))
    r.onsuccess = () => { resolve(r.result); db.close() }
    r.onerror = () => { reject(r.error); db.close() }
  })
}
/** Newest first. In a private window there may be no store; the app still works, it just forgets. */
export const all = () => run<Note[]>('readonly', (s) => s.getAll()).then((n) => n.reverse(), () => [])
export const save = (n: Note) => run('readwrite', (s) => s.put(n)).catch(() => {})
export const remove = (id: number) => run('readwrite', (s) => s.delete(id)).catch(() => {})
