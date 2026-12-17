import type { NoteEvent } from '../input/types.ts'
import type { Score } from '../score/model.ts'
import type { ScoreView } from '../score/view.ts'
import { Follower, type FollowStats, type Strictness } from './follower.ts'

export interface PracticeSettings {
  strictness: Strictness
  showWrongNotes: boolean
  /** Measure indexes, inclusive. */
  from: number
  to: number
}

/** The part React shows. It changes once per step, not once per note colour. */
export interface Progress {
  measure: number
  finished: boolean
  stats: FollowStats
}

/** Connects the player's notes to the follower, and the follower to the score on screen. */
export class PracticeSession {
  private readonly score: Score
  private readonly view: ScoreView
  private readonly settings: PracticeSettings
  private readonly onProgress: (progress: Progress) => void
  private follower: Follower

  constructor(
    score: Score,
    view: ScoreView,
    settings: PracticeSettings,
    onProgress: (progress: Progress) => void,
  ) {
    this.score = score
    this.view = view
    this.settings = settings
    this.onProgress = onProgress
    this.follower = this.createFollower()
    this.restart()
  }

  restart() {
    this.follower = this.createFollower()
    this.view.clear()
    this.showPosition()
  }

  /** Continues from another place, keeping what was already played. */
  jumpTo(step: number) {
    this.follower.jump(step)
    this.showPosition()
  }

  /** Pitches the score is waiting for. */
  get expected() {
    return this.follower.waitingFor.map((note) => note.midi)
  }

  play(event: NoteEvent) {
    if (event.type !== 'on') return
    const expected = this.follower.waitingFor
    const events = this.follower.press(event.midi, event.timeMs)
    let moved = false
    for (const e of events) {
      switch (e.type) {
        case 'right':
        case 'late':
        case 'missed':
          this.view.mark(e.note.ids, e.type)
          break
        case 'wrong':
          // Only the mistake that sent you back stays on screen.
          if (this.settings.strictness === 'strict') this.view.clear()
          if (this.settings.showWrongNotes) this.view.addGhost(e.midi, e.step)
          else this.view.mark(expected.flatMap((note) => note.ids), 'missed')
          break
        case 'restart':
        case 'step':
        case 'finished':
          moved = true
      }
    }
    if (moved) this.showPosition()
    else if (events.length) this.report()
  }

  private createFollower() {
    const { from, to, strictness } = this.settings
    const inside = this.score.steps.filter((step) => step.measure >= from && step.measure <= to)
    const first = inside[0]?.index ?? 0
    return new Follower(this.score.steps, { strictness, from: first, to: inside.at(-1)?.index ?? first })
  }

  private showPosition() {
    const { follower } = this
    this.view.moveTo(follower.isFinished ? undefined : this.score.steps[follower.position])
    this.report()
  }

  private report() {
    const { follower } = this
    this.onProgress({
      measure: this.score.steps[follower.position].measure,
      finished: follower.isFinished,
      stats: { ...follower.stats },
    })
  }
}
