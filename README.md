# Notelight

Play sheet music on a real instrument and see which notes were right. The score follows you: green for right, red for wrong, with the note you actually played drawn next to the one you were meant to play.

Early development. Today it opens MusicXML scores (`.musicxml`, `.xml`, `.mxl`), listens to a MIDI piano, and has a tempo-less mode where only pitch matters. See [PLAN.md](PLAN.md) for what comes next.

## Run it

You need Node 24, Rust, and [Tauri's prerequisites](https://tauri.app/start/prerequisites/).

```sh
npm install
npm run tauri dev
```

`npm run dev` runs it in Chrome or Edge instead, using the browser's own MIDI support. There, `playNote(60)` and `playNext(10)` in the console play notes without an instrument.

## Test it

```sh
npm test
cd src-tauri && cargo test
```

No scores are included, because most are copyrighted. Bring your own.

## License

[GPL-3.0](LICENSE)
