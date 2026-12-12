// Synthesised sound for PAPERWAKE — no audio files, everything is an
// oscillator or filtered noise made on the spot: water laps, a brass seal
// chime, the eel's low warning, the gate bell.
let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type, gain, slideTo) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  const t = ac.currentTime;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function splashNoise(dur, gain, cutoff) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const len = Math.floor(ac.sampleRate * dur);
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  const amp = ac.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start();
}

export const sounds = {
  sail() { splashNoise(0.16, 0.05, 900); },
  bump() { tone(110, 0.12, 'sine', 0.12, 70); splashNoise(0.1, 0.04, 500); },
  seal() { tone(880, 0.35, 'sine', 0.12); setTimeout(() => tone(1318, 0.4, 'sine', 0.1), 90); },
  flask() { tone(523, 0.18, 'triangle', 0.1, 784); },
  ping() { tone(1568, 0.7, 'sine', 0.07, 1175); },
  current() { splashNoise(0.35, 0.09, 1400); },
  eelNear() { tone(98, 0.5, 'sawtooth', 0.035, 82); },
  caught() { tone(392, 0.5, 'sawtooth', 0.08, 98); splashNoise(0.5, 0.12, 700); },
  gateOpen() { tone(659, 0.5, 'triangle', 0.12); setTimeout(() => tone(988, 0.7, 'triangle', 0.12), 160); },
  win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.55, 'triangle', 0.12), i * 150)); },
  stranded() { tone(330, 0.9, 'sine', 0.1, 165); },
};
