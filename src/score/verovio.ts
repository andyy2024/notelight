import type { VerovioToolkit } from 'verovio/esm'
import { buildScore, type Score } from './model.ts'

export type Toolkit = VerovioToolkit

let loading: Promise<Toolkit> | undefined

/** Verovio is several megabytes of WebAssembly, so it's loaded once, on first use. */
export function loadToolkit(): Promise<Toolkit> {
  loading ??= (async () => {
    const [{ default: createModule }, { VerovioToolkit }] = await Promise.all([
      import('verovio/wasm'),
      import('verovio/esm'),
    ])
    return new VerovioToolkit(await createModule())
  })()
  return loading
}

export function readScore(toolkit: Toolkit, data: string | ArrayBuffer): Score {
  const ok = typeof data === 'string' ? toolkit.loadData(data) : toolkit.loadZipDataBuffer(data)
  if (!ok) throw new Error("This file isn't a MusicXML score Verovio can read.")
  toolkit.renderToMIDI() // fills in the pitches read below
  return buildScore(toolkit.getMEI(), (id) => toolkit.getMIDIValuesForElement(id).pitch)
}
