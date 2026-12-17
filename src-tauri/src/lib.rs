mod clock;
mod midi;

pub fn run() {
    tauri::Builder::default()
        .manage(midi::Midi::default())
        .invoke_handler(tauri::generate_handler![midi::start_midi])
        .run(tauri::generate_context!())
        .expect("could not start Notelight");
}
