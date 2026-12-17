import { useEffect, useEffectEvent, useRef, useState, type DragEvent } from 'react'
import type { NoteEvent } from '../input/types.ts'
import { PracticeSession, type Progress } from '../practice/session.ts'
import type { Score } from '../score/model.ts'
import { loadToolkit, readScore, type Toolkit } from '../score/verovio.ts'
import { ScoreView } from '../score/view.ts'
import { Landing } from './Landing.tsx'
import { StatusBar } from './StatusBar.tsx'
import { loadLastScore, loadPreferences, saveLastScore, savePreferences } from './storage.ts'
import { Toolbar, type Section } from './Toolbar.tsx'
import { useMidi } from './useMidi.ts'

interface OpenScore {
  toolkit: Toolkit
  score: Score
}

export function App() {
  const [preferences, setPreferences] = useState(loadPreferences)
  const [open, setOpen] = useState<OpenScore>()
  const [section, setSection] = useState<Section>({ from: 0, to: 0 })
  const [progress, setProgress] = useState<Progress>()
  const [error, setError] = useState<string>()
  const [loading, setLoading] = useState(() => loadLastScore() !== null)

  const hostRef = useRef<HTMLDivElement>(null)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<ScoreView>(null)
  const sessionRef = useRef<PracticeSession>(null)

  const { strictness, showWrongNotes, zoom } = preferences
  const { from, to } = section

  const playNote = (event: NoteEvent) => sessionRef.current?.play(event)
  const midi = useMidi(playNote)

  function showScore(toolkit: Toolkit, data: string | ArrayBuffer) {
    const score = readScore(toolkit, data)
    if (!score.steps.length) throw new Error('This score has no notes to play.')
    setSection({ from: 0, to: score.measures.length - 1 })
    setOpen({ toolkit, score })
    setLoading(false)
    if (typeof data === 'string') saveLastScore(data)
  }

  function showError(cause: unknown) {
    setOpen(undefined)
    setLoading(false)
    setError(cause instanceof Error ? cause.message : String(cause))
  }

  async function openFile(file: File) {
    setLoading(true)
    setError(undefined)
    try {
      const zipped = file.name.toLowerCase().endsWith('.mxl')
      showScore(await loadToolkit(), zipped ? await file.arrayBuffer() : await file.text())
    } catch (cause) {
      showError(cause)
    }
  }

  const showLastScore = useEffectEvent(showScore)
  const showLastScoreError = useEffectEvent(showError)
  useEffect(() => {
    const last = loadLastScore()
    if (!last) return
    let cancelled = false
    loadToolkit()
      .then((toolkit) => !cancelled && showLastScore(toolkit, last))
      .catch((cause) => !cancelled && showLastScoreError(cause))
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => savePreferences(preferences), [preferences])

  // The score on screen. Declared first: the session below draws on this view.
  useEffect(() => {
    if (!open || !hostRef.current || !scrollerRef.current) return
    const view = new ScoreView(open.toolkit, open.score, hostRef.current, scrollerRef.current)
    viewRef.current = view
    return () => {
      viewRef.current = null
      view.destroy()
    }
  }, [open])

  useEffect(() => {
    const host = hostRef.current
    if (!open || !host) return
    let width = 0
    let timer = 0
    const observer = new ResizeObserver(() => {
      if (host.clientWidth === width) return
      width = host.clientWidth
      clearTimeout(timer)
      timer = window.setTimeout(() => viewRef.current?.render(zoom), 120)
    })
    width = host.clientWidth
    viewRef.current?.render(zoom)
    observer.observe(host)
    return () => {
      clearTimeout(timer)
      observer.disconnect()
    }
  }, [open, zoom])

  useEffect(() => {
    if (!open || !viewRef.current) return
    const settings = { strictness, showWrongNotes, from, to }
    sessionRef.current = new PracticeSession(open.score, viewRef.current, settings, setProgress)
    return () => {
      sessionRef.current = null
    }
  }, [open, strictness, showWrongNotes, from, to])

  useEffect(() => {
    if (!import.meta.env.DEV) return
    // Lets you play without an instrument from the browser console: playNote(60), playNext(10)
    const playNote = (midi: number) =>
      sessionRef.current?.play({ type: 'on', midi, velocity: 80, timeMs: performance.now() })
    const playNext = (steps = 1) => {
      for (let i = 0; i < steps; i++) sessionRef.current?.expected.forEach(playNote)
    }
    Object.assign(window, { playNote, playNext })
  }, [])

  function jumpToNote(target: EventTarget) {
    const note = viewRef.current?.noteAt(target)
    const step = note && open?.score.steps.findLast((s) => s.onset <= note.onset)
    if (step) sessionRef.current?.jumpTo(step.index)
  }

  function dropFile(event: DragEvent) {
    event.preventDefault()
    const file = event.dataTransfer.files[0]
    if (file) void openFile(file)
  }

  return (
    <div
      className="flex h-full flex-col"
      onDragOver={(event) => event.preventDefault()}
      onDrop={dropFile}
    >
      {open && progress ? (
        <Toolbar
          score={open.score}
          preferences={preferences}
          onPreferences={setPreferences}
          section={section}
          onSection={setSection}
          onRestart={() => sessionRef.current?.restart()}
          onOpenFile={openFile}
        />
      ) : null}
      {open ? (
        <main ref={scrollerRef} className="min-h-0 flex-1 overflow-y-auto px-4 pb-24 pt-4">
          <div
            ref={hostRef}
            className="relative mx-auto max-w-6xl bg-paper shadow-sm"
            onClick={(event) => jumpToNote(event.target)}
          />
        </main>
      ) : (
        <Landing loading={loading} error={error} onOpenFile={openFile} />
      )}
      <StatusBar
        midi={midi}
        score={open?.score}
        progress={open ? progress : undefined}
        strictness={strictness}
        onRestart={() => sessionRef.current?.restart()}
      />
    </div>
  )
}
