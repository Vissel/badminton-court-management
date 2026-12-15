// Web Audio beeps for card check-in feedback (no audio files needed). The
// mute preference is persisted so the counter PC remembers it across reloads.
const MUTE_STORAGE_KEY = "rfid_checkin_sound_muted";

let audioCtx = null;

export function isRfidSoundMuted() {
    if (typeof window === "undefined") return false;
    try {
        return window.localStorage.getItem(MUTE_STORAGE_KEY) === "true";
    } catch {
        return false;
    }
}

export function setRfidSoundMuted(muted) {
    if (typeof window === "undefined") return;
    try {
        window.localStorage.setItem(MUTE_STORAGE_KEY, String(Boolean(muted)));
    } catch {
        // localStorage may be blocked; the in-memory toggle still works.
    }
}

function getAudioContext() {
    if (typeof window === "undefined") return null;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;

    if (!audioCtx) {
        audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => { });
    }
    return audioCtx;
}

function playTone({ freq = 880, duration = 0.14, delay = 0, type = "sine", gainValue = 0.18 }) {
    if (isRfidSoundMuted()) return;

    const ctx = getAudioContext();
    if (!ctx) return;

    const startTime = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(gainValue, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
}

// Check-in succeeded: two bright ascending beeps.
export function playSuccessSound() {
    playTone({ freq: 880, duration: 0.11, delay: 0, type: "sine", gainValue: 0.18 });
    playTone({ freq: 1174.66, duration: 0.16, delay: 0.12, type: "sine", gainValue: 0.18 });
}

// Card already checked in: two lower warning beeps.
export function playDuplicateSound() {
    playTone({ freq: 440, duration: 0.14, delay: 0, type: "triangle", gainValue: 0.2 });
    playTone({ freq: 392, duration: 0.18, delay: 0.16, type: "triangle", gainValue: 0.2 });
}

// Unknown card / error: one low, longer tone.
export function playErrorSound() {
    playTone({ freq: 240, duration: 0.28, delay: 0, type: "sawtooth", gainValue: 0.14 });
}
