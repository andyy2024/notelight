import { existsSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { Follower, type Strictness } from '../src/practice/follower.ts'
import { loadToolkit, readScore } from '../src/score/verovio.ts'

// The score is copyrighted, so it lives next to the repository and this test is skipped without it.
const file = new URL('../../notelight-scores/romantic-flight.musicxml', import.meta.url)

test.skipIf(!existsSync(file)).each<Strictness>(['relaxed', 'standard', 'strict'])(
  'a perfect performance reaches the last bar (%s)',
  async (strictness) => {
    const score = readScore(await loadToolkit(), readFileSync(file, 'utf8'))
    expect(score.measures).toHaveLength(64)
    expect([...score.steps].reduce((n, s) => n + s.notes.length, 0)).toBe(640)

    const follower = new Follower(score.steps, { strictness, from: 0, to: score.steps.length - 1 })
    let time = 0
    for (const step of score.steps) {
      expect(follower.position).toBe(step.index)
      for (const note of step.notes) follower.press(note.midi, (time += 50))
    }
    expect(follower.isFinished).toBe(true)
    expect(follower.stats).toMatchObject({ wrong: 0, missed: 0, clean: score.steps.length })
    expect(score.steps.at(-1)!.measure).toBe(63)
  },
)
