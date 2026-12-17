import { describe, expect, test } from 'vitest'
import { Follower, type Strictness } from '../src/practice/follower.ts'
import type { Step } from '../src/score/model.ts'

/** Steps from pitches; a string such as 'g72' is a grace note. */
const steps = (...list: (number | string)[][]): Step[] =>
  list.map((notes, index) => ({
    index,
    onset: index,
    measure: index,
    notes: notes.map((n, i) => {
      const grace = typeof n === 'string'
      return { ids: [`${index}-${i}`], midi: Number(String(n).replace('g', '')), grace }
    }),
  }))

const follow = (s: Step[], strictness: Strictness, from = 0, to = s.length - 1) =>
  new Follower(s, { strictness, from, to })

let clock = 0
const play = (f: Follower, ...midi: number[]) =>
  midi.flatMap((m) => f.press(m, (clock += 1000))).map((e) => e.type)

describe('standard', () => {
  test('waits for every note of a chord, in any order', () => {
    const f = follow(steps([60, 64, 67], [72]), 'standard')
    expect(play(f, 67, 60)).toEqual(['right', 'right'])
    expect(f.position).toBe(0)
    expect(play(f, 64)).toEqual(['right', 'step'])
    expect(play(f, 72)).toEqual(['right', 'finished'])
    expect(f.stats).toMatchObject({ wrong: 0, clean: 2, done: 2 })
  })

  test('stays put after a wrong note', () => {
    const f = follow(steps([60], [62]), 'standard')
    expect(play(f, 61)).toEqual(['wrong'])
    expect(f.position).toBe(0)
    expect(play(f, 60)).toEqual(['right', 'step'])
    expect(f.stats).toMatchObject({ wrong: 1, clean: 0, done: 1 })
  })

  test('lets you replay a chord to fix one note', () => {
    const f = follow(steps([60, 64], [62]), 'standard')
    expect(play(f, 60, 65, 60, 64)).toEqual(['right', 'wrong', 'right', 'step'])
  })

  test('grace notes are optional', () => {
    const f = follow(steps(['g74', 72], [71]), 'standard')
    expect(play(f, 72, 71)).toEqual(['right', 'step', 'right', 'finished'])
  })

  test('accepts a grace note with the same pitch as the main note', () => {
    const f = follow(steps(['g73', 'g71', 61, 73], [75]), 'standard')
    expect(play(f, 73, 71, 61)).toEqual(['right', 'right', 'right', 'step'])
    expect(play(f, 73)).toEqual(['right'])
    expect(f.position).toBe(1)
  })
})

describe('relaxed', () => {
  test('moves on after a wrong note', () => {
    const f = follow(steps([60], [64]), 'relaxed')
    expect(play(f, 61)).toEqual(['wrong', 'missed', 'step'])
    expect(f.position).toBe(1)
  })

  test('accepts the correction without losing your place', () => {
    const f = follow(steps([60], [64]), 'relaxed')
    expect(play(f, 61, 60, 64)).toEqual(['wrong', 'missed', 'step', 'late', 'right', 'finished'])
  })

  test('catches up when a note is skipped', () => {
    const f = follow(steps([60], [64], [67]), 'relaxed')
    expect(play(f, 60, 67)).toEqual(['right', 'step', 'missed', 'step', 'right', 'finished'])
  })

  test('a slip inside a chord keeps the rest of the chord', () => {
    const f = follow(steps([60, 64, 67], [72]), 'relaxed')
    expect(play(f, 60, 65, 67)).toEqual(['right', 'wrong', 'right', 'missed', 'step'])
  })
})

describe('strict', () => {
  test('goes back to the start of the section', () => {
    const f = follow(steps([50], [60], [62], [64]), 'strict', 1)
    expect(play(f, 60, 62, 65)).toEqual(['right', 'step', 'right', 'step', 'wrong', 'restart'])
    expect(f.position).toBe(1)
    expect(f.stats).toMatchObject({ restarts: 1, done: 0 })
  })

  test('requires grace notes and rejects repeats', () => {
    const f = follow(steps(['g74', 72], [71]), 'strict')
    expect(play(f, 72, 71)).toEqual(['right', 'wrong', 'restart'])
    const g = follow(steps([60, 64], [62]), 'strict')
    expect(play(g, 60, 60)).toEqual(['right', 'wrong', 'restart'])
  })

  test('ignores the rest of a chord already being played when it restarts', () => {
    const f = follow(steps([60], [64, 67]), 'strict')
    f.press(60, 10_000)
    f.press(65, 11_000)
    expect(f.press(67, 11_020)).toEqual([])
    expect(f.stats.restarts).toBe(1)
  })
})
