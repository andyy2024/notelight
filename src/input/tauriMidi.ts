import { Channel, invoke } from '@tauri-apps/api/core'
import type { InputStatus, NoteEvent, NoteInput } from './types.ts'

/** Mirrors `MidiMessage` in src-tauri/src/midi.rs. */
type Message = { kind: 'note'; event: NoteEvent } | { kind: 'status'; status: InputStatus }

export function tauriMidiInput(): NoteInput {
  let stopped = false
  return {
    async start(onNote, onStatus) {
      const channel = new Channel<Message>()
      channel.onmessage = (message) => {
        if (stopped) return
        if (message.kind === 'note') onNote(message.event)
        else onStatus(message.status)
      }
      await invoke('start_midi', { channel })
    },
    stop() {
      stopped = true
    },
  }
}
