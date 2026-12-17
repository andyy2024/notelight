import type { Step, StepNote } from '../score/model.ts'

/**
 * relaxed:  a wrong note is marked and the score moves on.
 * standard: the score waits until every note is right.
 * strict:   any wrong note sends you back to the start of the section.
 */
export type Strictness = 'relaxed' | 'standard' | 'strict'

export type FollowEvent =
  | { type: 'right'; note: StepNote }
  /** The right note, after the score had already moved past it. */
  | { type: 'late'; note: StepNote }
  | { type: 'missed'; note: StepNote }
  | { type: 'wrong'; midi: number; step: number }
  | { type: 'step'; step: number }
  | { type: 'restart'; step: number }
  | { type: 'finished' }

export interface FollowStats {
  wrong: number
  missed: number
  restarts: number
  /** Steps finished without a single mistake. */
  clean: number
  done: number
}

export interface FollowOptions {
  strictness: Strictness
  /** First and last step of the section, inclusive. */
  from: number
  to: number
}

/** After a strict restart, the rest of the chord your hand was already playing is ignored. */
const RESTART_GRACE_MS = 400

const emptyStats = (): FollowStats => ({ wrong: 0, missed: 0, restarts: 0, clean: 0, done: 0 })

/** Tempo-less mode: only pitch matters, and the score follows the player. */
export class Follower {
  private readonly steps: Step[]
  private readonly options: FollowOptions
  private index: number
  private played = new Set<StepNote>()
  private wrongHere = 0
  /** Notes of the previous step that may still arrive late without counting as wrong. */
  private late: StepNote[] = []
  private ignoreUntil = -Infinity
  private finished = false
  stats = emptyStats()

  constructor(steps: Step[], options: FollowOptions) {
    this.steps = steps
    this.options = options
    this.index = options.from
  }

  get position() {
    return this.index
  }

  get isFinished() {
    return this.finished
  }

  /** Notes of the current step that still have to be played. */
  get waitingFor(): StepNote[] {
    if (this.finished) return []
    return this.steps[this.index].notes.filter((note) => !this.played.has(note))
  }

  jump(step: number) {
    this.index = Math.min(Math.max(step, this.options.from), this.options.to)
    this.clearStep()
    this.late = []
    this.finished = false
  }

  press(midi: number, timeMs: number): FollowEvent[] {
    if (this.finished || timeMs < this.ignoreUntil) return []
    const { strictness } = this.options
    const step = this.steps[this.index]

    const candidates = step.notes.filter((note) => note.midi === midi && !this.played.has(note))
    const note = candidates.find((candidate) => !candidate.grace) ?? candidates[0]
    if (note) {
      this.played.add(note)
      return [{ type: 'right', note }, ...this.advanceIfDone()]
    }

    if (strictness === 'strict') return this.restart(midi, timeMs)

    const lateIndex = this.late.findIndex((candidate) => candidate.midi === midi)
    if (lateIndex >= 0) {
      const [found] = this.late.splice(lateIndex, 1)
      return [{ type: found.grace ? 'right' : 'late', note: found }]
    }

    // Playing a chord again to fix one note in it isn't a mistake.
    if (step.notes.some((candidate) => candidate.midi === midi)) return []

    if (strictness === 'relaxed') {
      // A skipped note: without this, everything after it would be one step behind.
      const next = this.index < this.options.to ? this.steps[this.index + 1] : undefined
      if (next?.notes.some((candidate) => candidate.midi === midi && !candidate.grace)) {
        return [...this.advance(), ...this.press(midi, timeMs)]
      }
    }

    this.stats.wrong++
    this.wrongHere++
    return [{ type: 'wrong', midi, step: this.index }, ...this.advanceIfDone()]
  }

  private advanceIfDone(): FollowEvent[] {
    const required = this.steps[this.index].notes.filter(
      (note) => !note.grace || this.options.strictness === 'strict' || this.isOnlyGraces(),
    )
    const right = required.filter((note) => this.played.has(note)).length
    const done =
      this.options.strictness === 'relaxed'
        ? right + this.wrongHere >= required.length
        : right === required.length
    return done ? this.advance() : []
  }

  private isOnlyGraces() {
    return this.steps[this.index].notes.every((note) => note.grace)
  }

  private advance(): FollowEvent[] {
    const events: FollowEvent[] = []
    const left = this.waitingFor
    for (const note of left) {
      if (note.grace) continue
      events.push({ type: 'missed', note })
      this.stats.missed++
    }
    if (events.length === 0 && this.wrongHere === 0) this.stats.clean++
    this.stats.done++
    this.late = left
    this.clearStep()

    if (this.index >= this.options.to) {
      this.finished = true
      events.push({ type: 'finished' })
    } else {
      this.index++
      events.push({ type: 'step', step: this.index })
    }
    return events
  }

  private restart(midi: number, timeMs: number): FollowEvent[] {
    const failedAt = this.index
    const { restarts, wrong } = this.stats
    this.jump(this.options.from)
    this.ignoreUntil = timeMs + RESTART_GRACE_MS
    this.stats = { ...emptyStats(), restarts: restarts + 1, wrong: wrong + 1 }
    return [
      { type: 'wrong', midi, step: failedAt },
      { type: 'restart', step: this.index },
    ]
  }

  private clearStep() {
    this.played = new Set()
    this.wrongHere = 0
  }
}
