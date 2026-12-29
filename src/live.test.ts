// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { Cutter } from './live'

const RATE = 16000
/** Noise as loud as asked, in seconds. */
const noise = (s: number, loud: number) => Float32Array.from({ length: s * RATE }, (_, i) => loud * Math.sin(i * 0.3) * (1 + 0.3 * Math.sin(i / 900)))
const hear = (...parts: Float32Array[]) => {
  const out: number[] = []
  const c = new Cutter((s) => out.push(s.length / RATE))
  // In odd sizes, the way a microphone hands it over.
  for (const p of parts) for (let i = 0; i < p.length; i += 1370) c.push(p.subarray(i, i + 1370))
  c.flush()
  return out
}

it('gives one piece for each thing said, without the silence', () => {
  const out = hear(noise(5, 0.001), noise(2, 0.2), noise(3, 0.001), noise(1.5, 0.2), noise(4, 0.001))
  expect(out).toHaveLength(2)
  expect(out[0]).toBeGreaterThan(2)
  expect(out[0]).toBeLessThan(3)
  expect(out[1]).toBeLessThan(2.5)
})
it('gives nothing for silence, a knock or a steady fan', () => {
  expect(hear(noise(20, 0.001))).toEqual([])
  expect(hear(noise(3, 0.001), noise(0.1, 0.5), noise(3, 0.001))).toEqual([])
  expect(hear(noise(60, 0.03)).length).toBeLessThan(6)
})
it('keeps up with someone who never stops', () => {
  // Syllables, with no real pause between them.
  const talk = noise(25, 0.2).map((x, i) => x * (0.15 + Math.abs(Math.sin((i / RATE) * 7))))
  const out = hear(noise(1, 0.001), talk)
  expect(out.length).toBeGreaterThan(1)
  expect(Math.max(...out)).toBeLessThanOrEqual(10.1)
  expect(out.reduce((a, b) => a + b)).toBeGreaterThan(24.5)
})
