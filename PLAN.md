# Plan

The goal is to play along with real recordings: load a backing track without the piano, load the sheet music, and feel like you're playing with the band. Piano and guitar first, on the desktop, fully open source. When in doubt, choose what makes the musician most comfortable.

## Decisions

| Area | Choice |
|---|---|
| App shell | Tauri |
| Frontend | React, TypeScript, React Compiler, Vite |
| Styling | Tailwind CSS 4; plain CSS classes for the score's SVG |
| Score rendering | Verovio |
| MIDI, audio, master clock | Rust: `midir`, later `cpal` |
| Scoring logic | TypeScript |
| Score formats | MusicXML, then PDF and MuseScore files |
| Mic pitch detection (later) | YIN for single notes, a small model such as Basic Pitch for chords. Checks for the notes the score expects instead of transcribing blindly |
| Audio-to-score alignment (later) | Automatic, and always correctable by hand |
| License | GPL-3.0 |

Out of scope: separating instruments from a recording, and shipping songs.

## Design rules

1. **Every import becomes MusicXML.** New importers don't touch the player.
2. **Manual and automatic sync produce the same bar-to-time map.**
3. **MIDI and microphone produce the same note event.** Scoring doesn't care about the source.
4. **One clock, in Rust, for MIDI timestamps and audio position.**
5. **Fast visuals bypass React.** The cursor and note colours change the SVG directly.
6. **Repeats can be unrolled.** A recording may play a section more times than the chart says.

## Tempo-less mode

Only pitch matters, and the score follows the player.

| Level | After a wrong note |
|---|---|
| Relaxed | It's marked and the score moves on |
| Standard | The score waits for the right notes |
| Super strict | Back to the start of the section |

- "Show wrong notes" draws the pitch you played. Without it, the expected note turns red.
- Chords can be played in any order, so rolled chords work too.
- Tied notes aren't played again.
- Grace notes are optional, except in Super strict.

## Timed mode (next)

Green for on time, amber for early or late, red for missed. The tolerance is adjustable, and results describe tendencies, such as "rushing by 30 ms".

## Build order

1. ~~Show a score and follow a MIDI piano in tempo-less mode.~~ Still to be tried on a real piano.
2. Backing track, tap-to-sync, timed scoring, section loops, slowdown without changing pitch. Automatic alignment follows once tap-to-sync works.
3. PDF import. PDFs exported from notation software are read directly, because their symbols have exact positions; scans go through Audiveris. Always with a review step.
4. Acoustic guitar: melodies first, then chords.
5. Acoustic piano: full polyphonic detection.
