import type { NoteEvent, NoteInput } from './types.ts'

/** Used when the app runs in a browser during development. The desktop app reads MIDI in Rust. */
export function webMidiInput(): NoteInput {
  let access: MIDIAccess | undefined
  let stopped = false

  return {
    async start(onNote, onStatus) {
      if (!navigator.requestMIDIAccess) {
        onStatus({ devices: [], error: "This browser can't read MIDI. Use Chrome or Edge." })
        return
      }
      try {
        access = await navigator.requestMIDIAccess()
      } catch {
        onStatus({ devices: [], error: 'MIDI access is blocked. Allow it in the site settings.' })
        return
      }
      if (stopped) return

      const onMessage = (message: MIDIMessageEvent) => {
        const event = message.data && decode(message.data, message.timeStamp)
        if (event) onNote(event)
      }
      const connect = () => {
        const inputs = [...access!.inputs.values()].filter((input) => input.state === 'connected')
        for (const input of inputs) input.onmidimessage = onMessage
        onStatus({ devices: inputs.map((input) => input.name ?? 'MIDI instrument') })
      }
      access.onstatechange = connect
      connect()
    },
    stop() {
      stopped = true
      if (!access) return
      access.onstatechange = null
      for (const input of access.inputs.values()) input.onmidimessage = null
    },
  }
}

export function decode(data: Uint8Array, timeMs: number): NoteEvent | undefined {
  const [status, midi, velocity] = data
  const kind = status & 0xf0
  // Many pianos send "note on" with velocity 0 instead of "note off".
  if (kind === 0x90 && velocity > 0) return { type: 'on', midi, velocity, timeMs }
  if (kind === 0x80 || kind === 0x90) return { type: 'off', midi, velocity, timeMs }
}
