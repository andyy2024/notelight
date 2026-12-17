import { expect, test } from 'vitest'
import { spell } from '../src/score/spelling.ts'

const C4 = 4 * 7

test.each([
  ['C4 in C major', 60, 0, C4, ''],
  ['F sharp in C major', 66, 0, C4 + 3, '♯'],
  ['A sharp in B major', 70, 5, C4 + 5, ''],
  ['A natural in B major', 69, 5, C4 + 5, '♮'],
  ['B flat in D flat major', 70, -5, C4 + 6, ''],
  ['G natural in D flat major', 67, -5, C4 + 4, '♮'],
  ['D flat in F major', 61, -1, C4 + 1, '♭'],
  ['C flat in G flat major', 71, -6, C4 + 7, ''],
] as const)('%s', (_, midi, fifths, step, accidental) => {
  expect(spell(midi, fifths)).toEqual({ step, accidental })
})

test('every pitch can be written in every key', () => {
  for (let fifths = -7; fifths <= 7; fifths++) {
    for (let midi = 21; midi <= 108; midi++) expect(spell(midi, fifths).step).toBeGreaterThan(0)
  }
})
