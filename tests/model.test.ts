import { readFileSync } from 'node:fs'
import { beforeAll, expect, test } from 'vitest'
import type { Score } from '../src/score/model.ts'
import { loadToolkit, readScore } from '../src/score/verovio.ts'

let score: Score
beforeAll(async () => {
  const xml = readFileSync(new URL('fixtures/exercise.musicxml', import.meta.url), 'utf8')
  score = readScore(await loadToolkit(), xml)
})

test('groups notes into steps, leaving out tied repeats', () => {
  expect(score.title).toBe('Exercise')
  expect(score.steps.map((s) => [s.onset, s.measure, s.notes.map((n) => n.midi)])).toEqual([
    [0, 0, [66]],
    [1, 1, [69, 67, 43, 50]],
    [2, 1, [71]],
    [5, 2, [85]],
    [6, 2, [74]],
  ])
  expect(score.steps[1].notes.map((n) => n.grace)).toEqual([true, false, false, false])
})

test('links tied notes to the note that is played', () => {
  const [tied] = score.steps[2].notes[0].ids
  expect(score.tiedFrom.get(tied)).toHaveLength(1)
})

test('keeps the key signature and the printed octave under 8va', () => {
  expect(score.measures.map((m) => [m.label, m.fifths])).toEqual([['0', 2], ['1', 2], ['2', 2]])
  const note = score.notes.get(score.steps[3].notes[0].ids[0])!
  expect([note.printedStep, note.octaveShift]).toEqual([5 * 7, 1])
})
