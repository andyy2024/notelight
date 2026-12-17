import { isTauri } from '@tauri-apps/api/core'
import { useEffect, useEffectEvent, useState } from 'react'
import { tauriMidiInput } from '../input/tauriMidi.ts'
import type { InputStatus, NoteEvent } from '../input/types.ts'
import { webMidiInput } from '../input/webMidi.ts'

export function useMidi(onNote: (event: NoteEvent) => void): InputStatus {
  const [status, setStatus] = useState<InputStatus>({ devices: [] })
  const handleNote = useEffectEvent(onNote)

  useEffect(() => {
    const input = isTauri() ? tauriMidiInput() : webMidiInput()
    input
      .start((event) => handleNote(event), setStatus)
      .catch((error) => setStatus({ devices: [], error: String(error) }))
    return () => input.stop()
  }, [])

  return status
}
