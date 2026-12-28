// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { cut, pieces, wav } from './audio'

it('keeps a short note whole', () => expect(pieces(new Float32Array(16000 * 20))).toEqual([[0, 320000]]))
it('cuts a long note in its quiet moment, under the limit, losing nothing', () => {
  const s = new Float32Array(16000 * 70).fill(0.5)
  s.fill(0, 16000 * 22, 16000 * 22 + 8000)
  const p = pieces(s)
  expect(p[0][1] / 16000).toBeGreaterThanOrEqual(22)
  expect(p[0][1] / 16000).toBeLessThanOrEqual(22.5)
  p.forEach(([a, b], i) => { expect(b - a).toBeLessThanOrEqual(28 * 16000); if (i) expect(a).toBe(p[i - 1][1]) })
  expect(p.at(-1)![1]).toBe(s.length)
})
it('writes a WAV header Sarvam can read', () => {
  const v = new DataView(wav(new Float32Array([0, 1, -2])))
  expect([v.getUint32(24, true), v.getUint32(40, true), v.getInt16(46, true), v.getInt16(48, true)]).toEqual([16000, 6, 32767, -32767])
})
it('cuts a word out of a recording, exactly and without a click', async () => {
  const piece = cut(wav(new Float32Array(16000 * 2).fill(0.5)), 0.5, 0.75)
  expect(piece.size).toBe(44 + 4000 * 2)
  const v = new DataView(await piece.arrayBuffer())
  expect(v.getInt16(44, true)).toBe(0)
  expect(v.getInt16(44 + 4000, true)).toBeCloseTo(16383, -1)
  expect(cut(wav(new Float32Array(100)), 5, 6).size).toBe(44)
})
