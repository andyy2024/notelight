//! Listens to every connected MIDI instrument and sends its notes to the frontend.

use std::{
    collections::HashMap,
    sync::{Arc, Mutex, Once},
    thread,
    time::Duration,
};

use midir::{Ignore, MidiInput, MidiInputConnection, MidiInputPort};
use serde::Serialize;
use tauri::{State, ipc::Channel};

use crate::clock;

/// How often to look for instruments that were plugged in or removed.
const SCAN_INTERVAL: Duration = Duration::from_secs(1);

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum NoteKind {
    On,
    Off,
}

/// Mirrors `NoteEvent` in src/input/types.ts.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NoteEvent {
    #[serde(rename = "type")]
    kind: NoteKind,
    midi: u8,
    velocity: u8,
    time_ms: f64,
}

/// Mirrors `InputStatus` in src/input/types.ts.
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct InputStatus {
    devices: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
}

#[derive(Clone, Serialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum MidiMessage {
    Note { event: NoteEvent },
    Status { status: InputStatus },
}

#[derive(Default)]
struct Listener {
    channel: Option<Channel<MidiMessage>>,
    status: InputStatus,
}

impl Listener {
    fn send(&self, message: MidiMessage) {
        if let Some(channel) = &self.channel {
            // This only fails when the window is closing.
            let _ = channel.send(message);
        }
    }

    fn set_status(&mut self, status: InputStatus) {
        if self.status != status {
            self.status = status.clone();
            self.send(MidiMessage::Status { status });
        }
    }
}

#[derive(Default)]
pub struct Midi {
    listener: Arc<Mutex<Listener>>,
    scanner: Once,
}

/// Sends notes to this channel from now on, replacing the one from before a page reload.
#[tauri::command]
pub fn start_midi(midi: State<'_, Midi>, channel: Channel<MidiMessage>) {
    {
        let mut listener = midi.listener.lock().unwrap();
        listener.channel = Some(channel);
        let status = listener.status.clone();
        listener.send(MidiMessage::Status { status });
    }
    midi.scanner.call_once(|| {
        let listener = midi.listener.clone();
        thread::spawn(move || scan(listener));
    });
}

fn scan(listener: Arc<Mutex<Listener>>) {
    let mut connections: HashMap<String, (String, MidiInputConnection<()>)> = HashMap::new();
    loop {
        let status = match update_connections(&mut connections, &listener) {
            Ok(status) => status,
            Err(error) => InputStatus {
                devices: vec![],
                error: Some(format!("MIDI isn't available: {error}")),
            },
        };
        listener.lock().unwrap().set_status(status);
        thread::sleep(SCAN_INTERVAL);
    }
}

fn update_connections(
    connections: &mut HashMap<String, (String, MidiInputConnection<()>)>,
    listener: &Arc<Mutex<Listener>>,
) -> Result<InputStatus, midir::InitError> {
    let input = MidiInput::new("Notelight")?;
    let ports = input.ports();
    connections.retain(|id, _| ports.iter().any(|port| port.id() == *id));

    let mut error = None;
    for port in &ports {
        if connections.contains_key(&port.id()) {
            continue;
        }
        let name = input
            .port_name(port)
            .unwrap_or_else(|_| "MIDI instrument".into());
        match connect(port, listener.clone()) {
            Ok(connection) => {
                connections.insert(port.id(), (name, connection));
            }
            // Windows lets only one program at a time use a MIDI device.
            Err(_) => {
                error = Some(format!(
                    "{name} can't be opened. Close other programs that use it."
                ));
            }
        }
    }

    let mut devices: Vec<_> = connections.values().map(|(name, _)| name.clone()).collect();
    devices.sort();
    Ok(InputStatus { devices, error })
}

fn connect(
    port: &MidiInputPort,
    listener: Arc<Mutex<Listener>>,
) -> Result<MidiInputConnection<()>, String> {
    let mut input = MidiInput::new("Notelight").map_err(|error| error.to_string())?;
    // Pianos send timing and "still here" messages many times per second.
    input.ignore(Ignore::All);
    input
        .connect(
            port,
            "notes",
            move |_, bytes, _| {
                if let Some(event) = decode(bytes, clock::now_ms()) {
                    listener.lock().unwrap().send(MidiMessage::Note { event });
                }
            },
            (),
        )
        .map_err(|error| error.to_string())
}

fn decode(bytes: &[u8], time_ms: f64) -> Option<NoteEvent> {
    let &[status, midi, velocity] = bytes else {
        return None;
    };
    let kind = match status & 0xf0 {
        // Many pianos send "note on" with velocity 0 instead of "note off".
        0x90 if velocity > 0 => NoteKind::On,
        0x80 | 0x90 => NoteKind::Off,
        _ => return None,
    };
    Some(NoteEvent {
        kind,
        midi,
        velocity,
        time_ms,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn kind(bytes: &[u8]) -> Option<NoteKind> {
        decode(bytes, 0.0).map(|event| event.kind)
    }

    #[test]
    fn decodes_notes_on_any_channel() {
        assert_eq!(kind(&[0x90, 60, 80]), Some(NoteKind::On));
        assert_eq!(kind(&[0x93, 60, 80]), Some(NoteKind::On));
        assert_eq!(kind(&[0x80, 60, 0]), Some(NoteKind::Off));
    }

    #[test]
    fn note_on_without_velocity_is_note_off() {
        assert_eq!(kind(&[0x90, 60, 0]), Some(NoteKind::Off));
    }

    #[test]
    fn ignores_pedals_and_other_messages() {
        assert_eq!(kind(&[0xb0, 64, 127]), None);
        assert_eq!(kind(&[0xfe]), None);
    }
}
