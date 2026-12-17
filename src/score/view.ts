import type { Score, ScoreNote, Step } from './model.ts'
import { spell } from './spelling.ts'
import type { Toolkit } from './verovio.ts'

export type Mark = 'right' | 'late' | 'missed'

interface Ghost {
  midi: number
  step: number
}

const SVG = 'http://www.w3.org/2000/svg'
/** How far the cursor reaches above and below the staves, in pixels. */
const CURSOR_OVERHANG = 22
const MARKS: Mark[] = ['right', 'late', 'missed']

/**
 * Draws the score and changes it while you play. It updates the SVG directly instead of going
 * through React, because this has to keep up with the player's hands.
 */
export class ScoreView {
  private readonly toolkit: Toolkit
  private readonly score: Score
  private readonly host: HTMLElement
  private readonly scroller: HTMLElement
  private readonly sheet = document.createElement('div')
  private readonly cursor = document.createElement('div')
  private readonly marks = new Map<string, Mark>()
  private ghosts: Ghost[] = []
  private current: Step | undefined
  private lit: Element[] = []
  private cursorTop = -1

  constructor(toolkit: Toolkit, score: Score, host: HTMLElement, scroller: HTMLElement) {
    this.toolkit = toolkit
    this.score = score
    this.host = host
    this.scroller = scroller
    this.cursor.className = 'score-cursor'
    this.sheet.className = 'score-sheet'
    host.replaceChildren(this.cursor, this.sheet)
  }

  /** Lays the score out again for the available width. Everything already marked is kept. */
  render(zoom: number) {
    const width = this.host.clientWidth
    if (!width) return
    this.toolkit.setOptions({
      scale: zoom,
      pageWidth: Math.round((width * 100) / zoom),
      pageHeight: 60000,
      adjustPageHeight: true,
      breaks: 'auto',
      header: 'none',
      footer: 'none',
      pageMarginLeft: 60,
      pageMarginRight: 60,
      pageMarginTop: 60,
      pageMarginBottom: 60,
      spacingSystem: 14,
    })
    this.toolkit.redoLayout()
    this.sheet.innerHTML = this.toolkit.renderToSVG(1)
    for (const [id, mark] of this.marks) this.element(id)?.classList.add(mark)
    for (const ghost of this.ghosts) this.drawGhost(ghost)
    this.cursorTop = -1
    if (this.current) this.moveTo(this.current)
  }

  destroy() {
    this.host.replaceChildren()
  }

  mark(ids: string[], mark: Mark) {
    for (const id of ids.flatMap((id) => [id, ...(this.score.tiedFrom.get(id) ?? [])])) {
      this.marks.set(id, mark)
      const element = this.element(id)
      element?.classList.remove(...MARKS)
      element?.classList.add(mark)
    }
  }

  addGhost(midi: number, step: number) {
    if (this.ghosts.some((ghost) => ghost.midi === midi && ghost.step === step)) return
    const ghost = { midi, step }
    this.ghosts.push(ghost)
    this.drawGhost(ghost)
  }

  clear() {
    for (const id of this.marks.keys()) this.element(id)?.classList.remove(...MARKS)
    this.marks.clear()
    this.ghosts = []
    for (const element of this.sheet.querySelectorAll('.ghost')) element.remove()
  }

  /** Shows which notes come next and keeps them in view. */
  moveTo(step: Step | undefined) {
    this.current = step
    for (const element of this.lit) element.classList.remove('next')
    this.lit = []
    this.cursor.hidden = !step
    if (!step) return

    let left = Infinity
    let right = -Infinity
    for (const note of step.notes) {
      for (const id of note.ids) {
        const element = this.element(id)
        if (!element) continue
        element.classList.add('next')
        this.lit.push(element)
        const box = (element.querySelector('.notehead') ?? element).getBoundingClientRect()
        left = Math.min(left, box.left)
        right = Math.max(right, box.right)
      }
    }
    const system = this.lit[0]?.closest('.system')
    if (!system) return
    const origin = this.host.getBoundingClientRect()
    const measure = this.lit[0].closest('.measure') ?? system
    const lines = [...measure.querySelectorAll('g.staff > path')].map((line) => line.getBoundingClientRect())
    const top = Math.min(...lines.map((line) => line.top)) - CURSOR_OVERHANG
    const bottom = Math.max(...lines.map((line) => line.bottom)) + CURSOR_OVERHANG
    this.cursor.style.transform = `translate(${left - origin.left - 8}px, ${top - origin.top}px)`
    this.cursor.style.width = `${right - left + 16}px`
    this.cursor.style.height = `${bottom - top}px`
    this.keepInView(system)
  }

  /** The note under the pointer, for jumping to a place in the score. */
  noteAt(target: EventTarget | null): ScoreNote | undefined {
    const element = target instanceof Element ? target.closest('g.note') : null
    return element ? this.score.notes.get(element.id) : undefined
  }

  private keepInView(system: Element) {
    const view = this.scroller.getBoundingClientRect()
    const box = system.getBoundingClientRect()
    const top = Math.round(box.top - view.top + this.scroller.scrollTop)
    if (top === this.cursorTop) return
    this.cursorTop = top
    // Leaves room above, and shows the next line early enough to read ahead.
    this.scroller.scrollTo({ top: top - Math.min(view.height * 0.12, 80), behavior: 'smooth' })
  }

  private element(id: string) {
    return this.sheet.querySelector(`#${CSS.escape(id)}`)
  }

  /** Draws the note that was actually played, next to the notes that were expected. */
  private drawGhost({ midi, step: stepIndex }: Ghost) {
    const step = this.score.steps[stepIndex]
    const expected = step.notes.flatMap((n) => n.ids).map((id) => this.score.notes.get(id)!)
    const closest = expected.toSorted((a, b) => Math.abs(a.midi - midi) - Math.abs(b.midi - midi))[0]

    const notehead = this.element(closest.id)?.querySelector('.notehead use')
    const position = notehead && translation(notehead)
    const staff = this.element(closest.id)?.closest('g.staff')
    const lines = staff && staffLines(staff)
    if (!notehead || !position || !lines) return

    const half = (lines[4] - lines[0]) / 8 // one staff step: from a line to the next space
    const spelling = spell(midi, this.score.measures[step.measure].fifths)
    const printed = spelling.step - closest.octaveShift * 7
    const y = position.y - (printed - closest.printedStep) * half

    const occupied = expected.some((n) => n.staff === closest.staff && Math.abs(n.printedStep - printed) < 2)
    const x = position.x + half * (occupied ? 4.2 : 1.2)

    const group = document.createElementNS(SVG, 'g')
    group.setAttribute('class', 'ghost')
    const ledger = (at: number) => {
      const line = document.createElementNS(SVG, 'path')
      line.setAttribute('d', `M${x - half * 2} ${at} L${x + half * 2} ${at}`)
      group.append(line)
    }
    for (let at = lines[0] - half * 2; at >= y - 1; at -= half * 2) ledger(at)
    for (let at = lines[4] + half * 2; at <= y + 1; at += half * 2) ledger(at)
    const head = document.createElementNS(SVG, 'ellipse')
    head.setAttribute('rx', String(half * 1.3))
    head.setAttribute('ry', String(half * 0.9))
    head.setAttribute('transform', `translate(${x}, ${y}) rotate(-22)`)
    group.append(head)
    if (spelling.accidental) {
      const text = document.createElementNS(SVG, 'text')
      text.setAttribute('x', String(x - half * 1.6))
      text.setAttribute('y', String(y + half * 1.1))
      text.setAttribute('font-size', `${half * 4}px`)
      text.setAttribute('text-anchor', 'end')
      text.textContent = spelling.accidental
      group.append(text)
    }
    notehead.closest('g.measure')?.append(group)
  }
}

function translation(element: Element) {
  const match = element.getAttribute('transform')?.match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)/)
  return match ? { x: Number(match[1]), y: Number(match[2]) } : undefined
}

function staffLines(staff: Element): number[] | undefined {
  const lines = [...staff.querySelectorAll(':scope > path')]
    .map((path) => Number(path.getAttribute('d')?.match(/^M\s*[-\d.]+[ ,]+([-\d.]+)/)?.[1]))
    .filter(Number.isFinite)
  return lines.length >= 5 ? lines.slice(0, 5).sort((a, b) => a - b) : undefined
}
