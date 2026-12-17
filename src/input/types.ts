/** What every input produces, so scoring never needs to know where a note came from. */
export interface NoteEvent {
  type: 'on' | 'off'
  midi: number
  /** 0 to 127 */
  velocity: number
  /** Milliseconds. Only differences between events from the same input are meaningful. */
  timeMs: number
}

export interface InputStatus {
  /** Names of the connected instruments. */
  devices: string[]
  error?: string
}

export interface NoteInput {
  start(onNote: (event: NoteEvent) => void, onStatus: (status: InputStatus) => void): Promise<void>
  stop(): void
}
