/**
 * The score as the player sees it: which keys to press, in which order.
 * Built from Verovio's MEI so every note keeps the id of the notehead drawn on screen.
 */

export interface ScoreNote {
  id: string
  /** Sounding pitch, with key signature, accidentals and 8va applied. */
  midi: number
  staff: number
  /** In quarter notes from the start of the score. */
  onset: number
  measure: number
  grace: boolean
  /** Printed position, counted in staff steps (C0 = 0, D0 = 1 ...). */
  printedStep: number
  /** Octaves between printed and sounding pitch (1 under an 8va line). */
  octaveShift: number
}

export interface Measure {
  index: number
  /** The number printed in the score. */
  label: string
  onset: number
  /** Key signature: sharps are positive, flats negative. */
  fifths: number
}

/** One key to press. Two voices sharing a pitch light up together. */
export interface StepNote {
  ids: string[]
  midi: number
  grace: boolean
}

/** Everything that is struck together. */
export interface Step {
  index: number
  onset: number
  measure: number
  notes: StepNote[]
}

export interface Score {
  title: string
  measures: Measure[]
  notes: Map<string, ScoreNote>
  steps: Step[]
  /** From a note to the notes tied after it, which light up with it and aren't played again. */
  tiedFrom: Map<string, string[]>
}

const LETTERS = 'cdefgab'
const ref = (value: string | null) => (value ?? '').replace(/^#/, '')
const xmlId = (el: Element) => el.getAttribute('xml:id') ?? ''

function parseKey(sig: string | null): number | undefined {
  if (sig === '0') return 0
  const match = sig?.match(/^(\d)([sf])$/)
  return match ? Number(match[1]) * (match[2] === 's' ? 1 : -1) : undefined
}

export function buildScore(mei: string, pitchOf: (noteId: string) => number): Score {
  const doc = new DOMParser().parseFromString(mei, 'application/xml')
  if (doc.querySelector('parsererror')) throw new Error('The score could not be read.')

  const measures: Measure[] = []
  const notes = new Map<string, ScoreNote>()
  const order: ScoreNote[] = []

  let fifths = 0
  let meter = 4
  let ppq = 1
  let start = 0

  const readDefinitions = (el: Element) => {
    const staffDef = el.matches('[ppq]') ? el : el.querySelector('[ppq]')
    if (staffDef) ppq = Number(staffDef.getAttribute('ppq')) || ppq
    const key =
      parseKey(el.querySelector('keySig')?.getAttribute('sig') ?? null) ??
      parseKey(el.getAttribute('keysig'))
    if (key !== undefined) fifths = key
    const sig = el.querySelector('meterSig')
    const count = Number(sig?.getAttribute('count') ?? el.getAttribute('meter.count'))
    const unit = Number(sig?.getAttribute('unit') ?? el.getAttribute('meter.unit'))
    if (count && unit) meter = (count * 4) / unit
  }

  const readMeasure = (el: Element) => {
    const index = measures.length
    measures.push({ index, label: el.getAttribute('n') ?? String(index), onset: start, fifths })
    let length = 0

    for (const staffEl of el.querySelectorAll(':scope > staff')) {
      const staff = Number(staffEl.getAttribute('n'))
      for (const layer of staffEl.querySelectorAll(':scope > layer')) {
        let at = 0

        const addNote = (note: Element, grace: boolean) => {
          const id = xmlId(note)
          const octave = Number(note.getAttribute('oct'))
          const scoreNote: ScoreNote = {
            id,
            midi: pitchOf(id),
            staff,
            onset: start + at,
            measure: index,
            grace,
            printedStep: octave * 7 + LETTERS.indexOf(note.getAttribute('pname') ?? 'c'),
            octaveShift: Number(note.getAttribute('oct.ges') ?? octave) - octave,
          }
          notes.set(id, scoreNote)
          order.push(scoreNote)
        }

        const walk = (parent: Element) => {
          for (const child of parent.children) {
            const duration = Number(child.getAttribute('dur.ppq') ?? 0) / ppq
            const grace = child.hasAttribute('grace')
            switch (child.localName) {
              case 'note':
                addNote(child, grace)
                if (!grace) at += duration
                break
              case 'chord':
                for (const note of child.querySelectorAll('note')) addNote(note, grace)
                if (!grace) at += duration
                break
              case 'rest':
              case 'space':
                at += duration
                break
              case 'mRest':
              case 'mSpace':
                at += meter
                break
              case 'staffDef':
              case 'scoreDef':
                break
              default:
                walk(child) // beam, tuplet, fTrem, graceGrp, ...
            }
          }
        }
        walk(layer)
        length = Math.max(length, at)
      }
    }
    start += length || meter
  }

  for (const el of doc.querySelectorAll('scoreDef, section > staffDef, measure')) {
    if (el.localName === 'measure') readMeasure(el)
    else readDefinitions(el)
  }

  const tiedFrom = new Map<string, string[]>()
  const continued = new Set<string>()
  const ties = [...doc.querySelectorAll('tie')]
    .map((tie) => [ref(tie.getAttribute('startid')), ref(tie.getAttribute('endid'))] as const)
    .filter(([from, to]) => notes.has(from) && notes.has(to))
  const nextInTie = new Map(ties)
  for (const [, to] of ties) continued.add(to)
  for (const from of nextInTie.keys()) {
    if (continued.has(from)) continue
    const chain: string[] = []
    for (let id = nextInTie.get(from); id && !chain.includes(id); id = nextInTie.get(id)) chain.push(id)
    tiedFrom.set(from, chain)
  }

  const byOnset = new Map<number, ScoreNote[]>()
  for (const note of order) {
    if (continued.has(note.id)) continue
    // Rounding keeps tuplets in different voices on the same beat together.
    const key = Math.round(note.onset * 1000)
    const group = byOnset.get(key)
    if (group) group.push(note)
    else byOnset.set(key, [note])
  }

  const steps: Step[] = []
  for (const key of [...byOnset.keys()].sort((a, b) => a - b)) {
    const group = byOnset.get(key)!
    const main = new Map<number, StepNote>()
    const graces: StepNote[] = []
    for (const note of group) {
      if (note.grace) {
        graces.push({ ids: [note.id], midi: note.midi, grace: true })
        continue
      }
      const same = main.get(note.midi)
      if (same) same.ids.push(note.id)
      else main.set(note.midi, { ids: [note.id], midi: note.midi, grace: false })
    }
    const { onset, measure } = group[0]
    steps.push({ index: steps.length, onset, measure, notes: [...graces, ...main.values()] })
  }

  const title = doc.querySelector('titleStmt > title')?.textContent?.trim() || 'Untitled score'
  return { title, measures, notes, steps, tiedFrom }
}
