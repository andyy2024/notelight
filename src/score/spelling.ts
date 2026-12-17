const SHARPS = [3, 0, 4, 1, 5, 2, 6] // F C G D A E B, as letter indexes from C
const SEMITONES = [0, 2, 4, 5, 7, 9, 11]

export interface Spelling {
  /** Staff steps from C0, the same scale as ScoreNote.printedStep. */
  step: number
  accidental: '' | '♯' | '♭' | '♮'
}

const keyAlter = (letter: number, fifths: number) =>
  fifths > 0
    ? Number(SHARPS.slice(0, fifths).includes(letter))
    : -Number([...SHARPS].reverse().slice(0, -fifths).includes(letter))

/** Where a pitch belongs on the staff, in the way that looks most natural in this key. */
export function spell(midi: number, fifths: number): Spelling {
  const find = (alterFor: (letter: number) => number | undefined) => {
    for (let letter = 0; letter < 7; letter++) {
      const alter = alterFor(letter)
      if (alter === undefined) continue
      const natural = midi - alter
      if ((((natural - SEMITONES[letter]) % 12) + 12) % 12 === 0) {
        return (Math.floor(natural / 12) - 1) * 7 + letter
      }
    }
  }
  const inKey = find((letter) => keyAlter(letter, fifths))
  if (inKey !== undefined) return { step: inKey, accidental: '' }
  const natural = find((letter) => (keyAlter(letter, fifths) ? 0 : undefined))
  if (natural !== undefined) return { step: natural, accidental: '♮' }
  const alter = fifths >= 0 ? 1 : -1
  const altered = find((letter) => (keyAlter(letter, fifths) ? undefined : alter))
  return { step: altered!, accidental: alter > 0 ? '♯' : '♭' }
}
