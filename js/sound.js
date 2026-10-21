// Signale wie bei den Countdown-Timern der Papier-DPS: kurzer Piepton und Vibration.
let ctx = null;
let muted = false;

export function setMuted(v) {
  muted = v;
}
export const isMuted = () => muted;

// Muss aus einer Nutzeraktion heraus aufgerufen werden (Browser-Vorgabe).
export function unlockAudio() {
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
  } catch {
    ctx = null;
  }
}

function tone(freq, start, dur, vol = 0.18) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'square';
  o.frequency.value = freq;
  g.gain.setValueAtTime(vol, ctx.currentTime + start);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur);
  o.connect(g).connect(ctx.destination);
  o.start(ctx.currentTime + start);
  o.stop(ctx.currentTime + start + dur + 0.02);
}

const PATTERNS = {
  done: { tones: [[1760, 0, 0.09], [1760, 0.14, 0.09], [1760, 0.28, 0.09]], vib: [80, 60, 80, 60, 80] },
  arrive: { tones: [[660, 0, 0.18], [880, 0.2, 0.25]], vib: [200, 100, 200] },
  patient: { tones: [[523, 0, 0.15], [784, 0.17, 0.15], [1046, 0.34, 0.2]], vib: [150, 80, 150] },
  phase: { tones: [[440, 0, 0.3]], vib: [300] },
  error: { tones: [[220, 0, 0.18]], vib: [60] },
};

export function signal(kind) {
  if (muted) return;
  const p = PATTERNS[kind] || PATTERNS.done;
  try {
    if (navigator.vibrate) navigator.vibrate(p.vib);
  } catch {
    /* Vibration nicht verfügbar */
  }
  if (!ctx) return;
  try {
    for (const [f, s, d] of p.tones) tone(f, s, d);
  } catch {
    /* Audio nicht verfügbar */
  }
}

// Bildschirm während der Übung anlassen.
let lock = null;
export async function keepAwake(on) {
  try {
    if (on && !lock && 'wakeLock' in navigator && document.visibilityState === 'visible') {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => (lock = null));
    } else if (!on && lock) {
      await lock.release();
      lock = null;
    }
  } catch {
    lock = null;
  }
}
