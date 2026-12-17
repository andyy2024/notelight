import type { InputStatus } from '../input/types.ts'
import type { Strictness } from '../practice/follower.ts'
import type { Progress } from '../practice/session.ts'
import type { Score } from '../score/model.ts'

interface Props {
  midi: InputStatus
  score?: Score
  progress?: Progress
  strictness: Strictness
  onRestart: () => void
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export function StatusBar({ midi, score, progress, strictness, onRestart }: Props) {
  return (
    <footer className="flex items-center gap-6 border-t border-line bg-paper px-4 py-2 text-sm tabular-nums">
      <MidiStatus {...midi} />
      {score && progress ? (
        <div className="ml-auto flex items-center gap-4" role="status">
          {progress.finished ? (
            <>
              <strong className="font-semibold">{summary(progress, strictness)}</strong>
              <button
                type="button"
                className="rounded-md bg-ink px-3 py-1.5 font-medium text-paper hover:bg-ink/85"
                onClick={onRestart}
              >
                Play again
              </button>
            </>
          ) : (
            <>
              <span className="text-muted">
                {strictness === 'strict'
                  ? count(progress.stats.restarts, 'restart')
                  : count(progress.stats.wrong, 'wrong note')}
              </span>
              <span>{place(score, progress.measure)}</span>
            </>
          )}
        </div>
      ) : null}
    </footer>
  )
}

function place(score: Score, measure: number) {
  const { label } = score.measures[measure]
  return label === '0' ? 'Pickup' : `Bar ${label} of ${score.measures.at(-1)!.label}`
}

function summary({ stats }: Progress, strictness: Strictness) {
  if (strictness === 'strict') {
    return stats.restarts ? `Done without a mistake, after ${count(stats.restarts, 'restart')}` : 'Done, first try'
  }
  if (stats.clean === stats.done) return 'Done, every note right'
  return `Done: ${Math.round((stats.clean / stats.done) * 100)}% right first time, ${count(stats.wrong, 'wrong note')}`
}

function MidiStatus({ devices, error }: InputStatus) {
  if (error) return <span className="text-missed">{error}</span>
  const connected = devices.length > 0
  return (
    <span className="flex items-center gap-2">
      <span className={`size-2 rounded-full ${connected ? 'bg-right' : 'bg-line'}`} aria-hidden />
      {connected ? devices.join(', ') : 'No piano connected. Plug it in and turn it on.'}
    </span>
  )
}
