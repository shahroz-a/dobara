// Turns the microphone into 100 ms frames of 16 kHz, 16-bit mono sound.
class Mic extends AudioWorkletProcessor {
  constructor() {
    super()
    this.frame = new Int16Array(1600)
    this.at = 0
    this.sum = 0
    this.count = 0
    this.phase = 0
  }
  process([input]) {
    const sound = input[0]
    if (!sound) return true
    for (const sample of sound) {
      this.sum += sample
      this.count++
      this.phase += 16000 / sampleRate
      if (this.phase < 1) continue
      this.phase -= 1
      this.frame[this.at++] = Math.max(-1, Math.min(1, this.sum / this.count)) * 32767
      this.sum = this.count = 0
      if (this.at === this.frame.length) {
        this.port.postMessage(this.frame.buffer, [this.frame.buffer])
        this.frame = new Int16Array(1600)
        this.at = 0
      }
    }
    return true
  }
}
registerProcessor('mic', Mic)
