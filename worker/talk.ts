import type { Heard } from '../src/domain'
import { MAX_SECONDS, type FromApp, type FromServer, type Language } from '../src/protocol'
import { instructions, toHeard } from './notes'
import type { Message, Sarvam } from './sarvam'

const HELLO: Record<Language, { text: string; spoken: string }> = {
  hinglish: { text: 'Aaj ka din kaisa raha?', spoken: 'आज का दिन कैसा रहा?' },
  hindi: { text: 'आज का दिन कैसा रहा?', spoken: 'आज का दिन कैसा रहा?' },
}
const BYE: Record<Language, { text: string; spoken: string }> = {
  hinglish: { text: 'Likh liya. Good night.', spoken: 'लिख लिया। Good night.' },
  hindi: { text: 'लिख लिया। शुभ रात्रि।', spoken: 'लिख लिया। शुभ रात्रि।' },
}
const MAX_TURNS = 14

const note = (h: Heard) => `${h.id}: ${h.goal}, ${h.label}, ${h.amount}${h.detail ? `, ${h.detail}` : ''}`

/** One check-in, from hello to good night. Knows nothing about how the phone is connected. */
export class Conversation {
  private messages: Message[] = []
  private notes: Heard[] = []
  private ear?: WebSocket
  private queue: { id: number; text: string }[] = []
  private busy = false
  private finishing = false
  private over = false
  private turns = 0
  private line = 0
  private language: Language = 'hinglish'
  private day = 0
  private clock?: ReturnType<typeof setTimeout>
  private beat?: ReturnType<typeof setInterval>
  private key = crypto.randomUUID().slice(0, 8)

  constructor(private sarvam: Sarvam, private send: (m: FromServer | Uint8Array) => void, private close: () => void) {}

  async start(m: Extract<FromApp, { type: 'start' }>) {
    if (this.messages.length || this.over) return
    this.language = m.language === 'hindi' ? 'hindi' : 'hinglish'
    this.day = Math.min(6, Math.max(0, Math.trunc(Number(m.day)) || 0))
    const week = (Array.isArray(m.week) ? m.week : []).slice(0, 30).map((w) => String(w).replace(/\s+/g, ' ').slice(0, 60))
    this.messages.push({ role: 'system', content: instructions(this.language, week) })
    this.clock = setTimeout(() => this.finish(), MAX_SECONDS * 1000)
    this.busy = true
    try {
      const ear = await this.sarvam.listen(this.language)
      if (this.over || this.finishing) { ear.close(); return this.done() }
      this.ear = ear
      ear.addEventListener('message', (e) => this.heard(String(e.data)))
      ear.addEventListener('close', () => this.deaf())
      ear.addEventListener('error', () => this.deaf())
      this.beat = setInterval(() => this.tell({ event: 'ping' }), 20000)
      await this.say(HELLO[this.language])
    } catch (e) { return this.fail(e) }
    this.busy = false
    if (this.finishing && !this.ear && !this.queue.length) this.done()
    else void this.work()
  }

  audio(frame: ArrayBuffer) {
    // 100 ms is 3,200 bytes; anything much larger isn't our app.
    if (this.ear && !this.finishing && frame.byteLength <= 16000) try { this.ear.send(frame) } catch { this.deaf() }
  }

  /** Lets the last words arrive, writes them down, then ends without another question. */
  finish() {
    if (this.finishing || this.over) return
    this.finishing = true
    if (this.ear) this.tell({ event: 'end' })
    // The ear says when it is done; this is for when it doesn't.
    setTimeout(() => this.deaf(), this.ear ? 4000 : 0)
  }

  stop() {
    if (this.over) return
    this.over = true
    clearTimeout(this.clock ?? null); clearInterval(this.beat ?? null)
    try { this.ear?.close() } catch { /* already closed */ }
    this.ear = undefined
    this.close()
  }

  private tell(m: object) { try { this.ear?.send(JSON.stringify(m)) } catch { /* the close event follows */ } }

  private heard(data: string) {
    if (this.over) return
    const m = JSON.parse(data) as { event: string; text?: string; code?: string; message?: string; is_fatal?: boolean }
    if (m.event === 'transcript.partial' && m.text) this.send({ type: 'hearing', text: m.text })
    else if (m.event === 'transcript.final' && m.text?.trim()) {
      const said = { id: this.line++, text: m.text.trim().slice(0, 1000) }
      this.send({ type: 'line', who: 'you', ...said })
      this.queue.push(said)
      void this.work()
    } else if (m.event === 'session.end') this.deaf()
    else if (m.event === 'error') {
      console.error(`Sarvam listening: ${m.code} ${m.message}`)
      if (m.is_fatal) this.deaf()
    }
  }

  /** The ear has closed: on purpose while finishing, otherwise the talk is lost but its notes are kept. */
  private deaf() {
    if (this.over) return
    const ear = this.ear
    this.ear = undefined
    if (!this.finishing) return this.fail(new Error('The listening connection closed early'))
    if (ear) try { ear.close() } catch { /* already closed */ }
    if (!this.busy && !this.queue.length) this.done()
  }

  private async work() {
    if (this.busy || this.over || !this.queue.length) return
    this.busy = true
    try {
      while (this.queue.length && !this.over) {
        const said = this.queue.splice(0)
        const last = said[said.length - 1].id
        const words = said.map((s) => s.text).join(' ')
        const noted = this.notes.map(note)
        this.messages.push({ role: 'user', content: `Already noted today: ${noted.join('; ') || 'nothing'}\nThey said: ${words}` })
        const turn = await this.sarvam.think(this.messages)
        this.messages.push({ role: 'assistant', content: JSON.stringify({ reply: turn.reply, finished: turn.finished }) })
        const removed = this.notes.filter((n) => turn.remove.includes(n.id)).map((n) => n.id)
        this.notes = this.notes.filter((n) => !removed.includes(n.id))
        // Scoring runs while the reply is spoken, so nobody waits for it.
        const scored = this.sarvam.sure(words, this.notes.map(note), turn.items).then((sure) => {
          const heard = toHeard(turn.items, sure, this.day, (n) => `${this.key}-${last}-${n}`)
          this.notes.push(...heard)
          if (heard.length || removed.length) this.send({ type: 'noted', id: last, marks: turn.items.map((i) => i.said).filter(Boolean), heard, removed })
        })
        const wrap = turn.finished || ++this.turns >= MAX_TURNS
        // If they kept talking, or are leaving, the reply is already out of date.
        if (!this.finishing && !this.queue.length && turn.reply) await this.say(wrap && !turn.finished ? BYE[this.language] : { text: turn.reply, spoken: turn.spoken })
        await scored
        if (wrap && !this.queue.length) return this.done()
      }
    } catch (e) { return this.fail(e) } finally { this.busy = false }
    if (this.finishing && !this.ear) this.done()
  }

  private async say({ text, spoken }: { text: string; spoken: string }) {
    this.send({ type: 'line', id: this.line++, who: 'app', text })
    try {
      const reader = (await this.sarvam.speak(spoken)).getReader()
      for (;;) {
        const { done, value } = await reader.read()
        if (done || this.over || this.finishing) { if (!done) void reader.cancel(); break }
        this.send(value)
      }
    } catch (e) { console.error(String(e)) } // The words are on screen, so a silent line still works.
    this.send({ type: 'spoken' })
  }

  private done() { if (!this.over) { this.send({ type: 'end' }); this.stop() } }
  private fail(e: unknown) {
    if (this.over) return
    console.error(String(e))
    this.send({ type: 'problem', reason: 'lost' })
    this.stop()
  }
}
