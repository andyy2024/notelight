import type { Strictness } from '../practice/follower.ts'
import type { Score } from '../score/model.ts'
import { OpenFileButton } from './OpenFileButton.tsx'
import type { Preferences } from './storage.ts'

export interface Section {
  from: number
  to: number
}

interface Props {
  score: Score
  preferences: Preferences
  onPreferences: (preferences: Preferences) => void
  section: Section
  onSection: (section: Section) => void
  onRestart: () => void
  onOpenFile: (file: File) => void
}

const LEVELS: { value: Strictness; label: string; hint: string }[] = [
  { value: 'relaxed', label: 'Relaxed', hint: 'Mistakes are marked and the score moves on' },
  { value: 'standard', label: 'Standard', hint: 'The score waits for the right notes' },
  { value: 'strict', label: 'Super strict', hint: 'Any wrong note sends you back to the start' },
]

const ZOOM = { min: 25, max: 90, step: 5 }
const quiet = 'rounded-md px-3 py-1.5 hover:bg-ink/8'

export function Toolbar(props: Props) {
  const { score, preferences, onPreferences, section, onSection } = props
  const { strictness, showWrongNotes, zoom } = preferences

  const zoomBy = (change: number) =>
    onPreferences({
      ...preferences,
      zoom: Math.min(ZOOM.max, Math.max(ZOOM.min, zoom + change)),
    })

  return (
    <header className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line bg-paper px-4 py-2 text-sm">
      <h1 className="max-w-60 truncate text-base font-semibold">{score.title}</h1>

      <fieldset className="flex rounded-md bg-desk p-0.5">
        <legend className="sr-only">Strictness</legend>
        {LEVELS.map(({ value, label, hint }) => (
          <label
            key={value}
            title={hint}
            className="cursor-pointer rounded px-3 py-1 text-muted has-checked:bg-paper has-checked:font-medium has-checked:text-ink has-checked:shadow-sm has-focus-visible:outline-2 has-focus-visible:outline-next"
          >
            <input
              type="radio"
              name="strictness"
              className="sr-only"
              checked={strictness === value}
              onChange={() => onPreferences({ ...preferences, strictness: value })}
            />
            {label}
          </label>
        ))}
      </fieldset>

      <label className="flex cursor-pointer items-center gap-2">
        <input
          type="checkbox"
          className="size-4 accent-ink"
          checked={showWrongNotes}
          onChange={(event) => onPreferences({ ...preferences, showWrongNotes: event.target.checked })}
        />
        Show wrong notes
      </label>

      <div className="flex items-center gap-2">
        <BarSelect
          label="Bars"
          name="First bar"
          score={score}
          value={section.from}
          onChange={(from) => onSection({ from, to: Math.max(from, section.to) })}
        />
        <BarSelect
          label="to"
          name="Last bar"
          score={score}
          value={section.to}
          onChange={(to) => onSection({ from: Math.min(section.from, to), to })}
        />
      </div>

      <div className="ml-auto flex items-center gap-1">
        <button type="button" className={quiet} aria-label="Smaller score" onClick={() => zoomBy(-ZOOM.step)}>
          −
        </button>
        <button type="button" className={quiet} aria-label="Larger score" onClick={() => zoomBy(ZOOM.step)}>
          +
        </button>
        <button type="button" className={quiet} onClick={props.onRestart}>
          Start over
        </button>
        <OpenFileButton className="hover:bg-ink/8" onOpenFile={props.onOpenFile} />
      </div>
    </header>
  )
}

interface BarSelectProps {
  label: string
  name: string
  score: Score
  value: number
  onChange: (measure: number) => void
}

function BarSelect({ label, name, score, value, onChange }: BarSelectProps) {
  return (
    <label className="flex items-center gap-2">
      {label}
      <select
        aria-label={name}
        className="rounded-md border border-line bg-paper px-1.5 py-1 tabular-nums"
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      >
        {score.measures.map((measure) => (
          <option key={measure.index} value={measure.index}>
            {measure.label === '0' ? 'Pickup' : measure.label}
          </option>
        ))}
      </select>
    </label>
  )
}
