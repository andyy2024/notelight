//! The one clock everything is measured against: MIDI now, audio playback later.

use std::{sync::LazyLock, time::Instant};

static START: LazyLock<Instant> = LazyLock::new(Instant::now);

/// Milliseconds since the app first asked for the time.
pub fn now_ms() -> f64 {
    START.elapsed().as_secs_f64() * 1000.0
}
