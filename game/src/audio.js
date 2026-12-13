// Lumenfall Wardens — procedural WebAudio: every sound is synthesized from
// oscillators and filtered noise, so the game ships no audio files and makes
// no network requests. The context starts on the first user gesture.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

function tone(freq, dur, { type = 'sine', gain = 0.12, slideTo = null, delay = 0 } = {}) {
  const ac = ensureContext();
  if (!ac || muted) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, { gain = 0.1, filterFreq = 1200, delay = 0 } = {}) {
  const ac = ensureContext();
  if (!ac || muted) return;
  const t0 = ac.currentTime + delay;
  const buffer = ac.createBuffer(1, Math.max(1, ac.sampleRate * dur), ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const source = ac.createBufferSource();
  source.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq;
  const amp = ac.createGain();
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  source.connect(filter).connect(amp).connect(ac.destination);
  source.start(t0);
}

export const sfx = {
  select() { tone(660, 0.07, { type: 'triangle', gain: 0.06 }); },
  cursor() { tone(440, 0.04, { type: 'triangle', gain: 0.03 }); },
  move() { noiseBurst(0.12, { gain: 0.04, filterFreq: 500 }); },
  sword() { noiseBurst(0.16, { gain: 0.12, filterFreq: 2600 }); tone(220, 0.14, { type: 'sawtooth', gain: 0.05, slideTo: 90 }); },
  bow() { tone(900, 0.16, { type: 'triangle', gain: 0.07, slideTo: 300 }); noiseBurst(0.08, { gain: 0.05, filterFreq: 3400 }); },
  magic() { tone(520, 0.3, { type: 'sine', gain: 0.09, slideTo: 1240 }); tone(780, 0.3, { type: 'sine', gain: 0.05, slideTo: 1560, delay: 0.05 }); },
  thunder() { noiseBurst(0.45, { gain: 0.2, filterFreq: 220 }); tone(70, 0.4, { type: 'sine', gain: 0.16, slideTo: 40 }); },
  hit() { noiseBurst(0.1, { gain: 0.12, filterFreq: 900 }); tone(160, 0.1, { type: 'square', gain: 0.05, slideTo: 80 }); },
  crit() { tone(1180, 0.18, { type: 'square', gain: 0.07, slideTo: 590 }); noiseBurst(0.2, { gain: 0.14, filterFreq: 1800 }); },
  miss() { noiseBurst(0.14, { gain: 0.05, filterFreq: 3000 }); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.22, { type: 'sine', gain: 0.07, delay: i * 0.07 })); },
  shield() { tone(392, 0.25, { type: 'triangle', gain: 0.08 }); tone(587, 0.25, { type: 'triangle', gain: 0.06, delay: 0.06 }); },
  bell() { tone(196, 1.1, { type: 'sine', gain: 0.16 }); tone(294, 0.9, { type: 'sine', gain: 0.08 }); tone(98, 1.2, { type: 'sine', gain: 0.12 }); },
  death() { tone(300, 0.4, { type: 'sawtooth', gain: 0.06, slideTo: 60 }); },
  turn() { tone(494, 0.12, { type: 'triangle', gain: 0.06 }); tone(740, 0.14, { type: 'triangle', gain: 0.06, delay: 0.08 }); },
  victory() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, { type: 'triangle', gain: 0.1, delay: i * 0.13 })); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, { type: 'triangle', gain: 0.09, delay: i * 0.16 })); },
  levelup() { [659, 880, 1319].forEach((f, i) => tone(f, 0.2, { type: 'square', gain: 0.045, delay: i * 0.06 })); },
};
