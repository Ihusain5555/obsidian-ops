// Procedural sound effects via WebAudio — no audio files needed.
let ctx = null;
let master = null;
let volume = 0.7;
let noiseBuf = null;
let ambientStarted = false;

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = volume;
    master.connect(ctx.destination);
    const len = ctx.sampleRate * 2;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
  return true;
}

export function unlockAudio() { ensure(); }

export function setVolume(v) {
  volume = v;
  if (master) master.gain.value = v;
}

function tone({ type = 'sine', freq = 440, freqEnd, dur = 0.2, gain = 0.3, delay = 0, curve = 'exp' }) {
  if (!ensure()) return;
  const t0 = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (freqEnd) o.frequency.exponentialRampToValueAtTime(Math.max(freqEnd, 1), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  if (curve === 'exp') g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  else g.gain.linearRampToValueAtTime(0, t0 + dur);
  o.connect(g).connect(master);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

function noise({ dur = 0.15, freq = 1000, freqEnd, q = 0.8, gain = 0.4, delay = 0, type = 'lowpass' }) {
  if (!ensure()) return;
  const t0 = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t0);
  if (freqEnd) f.frequency.exponentialRampToValueAtTime(Math.max(freqEnd, 20), t0 + dur);
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t0);
  src.stop(t0 + dur + 0.02);
}

export const SFX = {
  shot(kind) {
    switch (kind) {
      case 'pistol':
        noise({ dur: 0.13, freq: 1600, freqEnd: 300, gain: 0.5 });
        tone({ type: 'square', freq: 170, freqEnd: 60, dur: 0.09, gain: 0.3 });
        break;
      case 'smg':
        noise({ dur: 0.08, freq: 2100, freqEnd: 500, gain: 0.38 });
        tone({ type: 'square', freq: 200, freqEnd: 80, dur: 0.06, gain: 0.22 });
        break;
      case 'ar':
        noise({ dur: 0.11, freq: 1400, freqEnd: 250, gain: 0.48 });
        tone({ type: 'square', freq: 140, freqEnd: 55, dur: 0.09, gain: 0.3 });
        break;
      case 'shotgun':
        noise({ dur: 0.3, freq: 900, freqEnd: 120, gain: 0.75 });
        tone({ type: 'square', freq: 100, freqEnd: 40, dur: 0.22, gain: 0.45 });
        break;
      case 'photon':
        tone({ type: 'sawtooth', freq: 1200, freqEnd: 180, dur: 0.28, gain: 0.32 });
        tone({ type: 'sine', freq: 2400, freqEnd: 500, dur: 0.2, gain: 0.18 });
        noise({ dur: 0.15, freq: 3000, freqEnd: 800, gain: 0.15, type: 'bandpass' });
        break;
    }
  },
  dry() { tone({ type: 'square', freq: 1900, dur: 0.03, gain: 0.15 }); },
  reload(time) {
    tone({ type: 'square', freq: 900, dur: 0.03, gain: 0.18 });
    tone({ type: 'square', freq: 600, dur: 0.04, gain: 0.18, delay: time * 0.45 });
    tone({ type: 'square', freq: 1200, dur: 0.04, gain: 0.2, delay: time * 0.9 });
  },
  hit() { tone({ type: 'square', freq: 2600, dur: 0.035, gain: 0.22 }); },
  headshot() {
    tone({ type: 'square', freq: 3200, dur: 0.04, gain: 0.24 });
    tone({ type: 'square', freq: 4100, dur: 0.05, gain: 0.16, delay: 0.03 });
  },
  melee() { noise({ dur: 0.12, freq: 700, freqEnd: 150, gain: 0.4 }); },
  zdie() {
    noise({ dur: 0.3, freq: 500, freqEnd: 90, gain: 0.35 });
    tone({ type: 'sawtooth', freq: 130, freqEnd: 40, dur: 0.35, gain: 0.22 });
  },
  zgroan(vol = 0.2) {
    const f = 60 + Math.random() * 55;
    tone({ type: 'sawtooth', freq: f, freqEnd: f * 0.7, dur: 0.7 + Math.random() * 0.5, gain: vol });
    tone({ type: 'sawtooth', freq: f * 1.5, freqEnd: f, dur: 0.6, gain: vol * 0.5, delay: 0.08 });
  },
  hurt() {
    tone({ type: 'sine', freq: 110, freqEnd: 50, dur: 0.25, gain: 0.5 });
    noise({ dur: 0.18, freq: 400, freqEnd: 100, gain: 0.3 });
  },
  purchase() {
    tone({ type: 'square', freq: 880, dur: 0.09, gain: 0.2 });
    tone({ type: 'square', freq: 1318, dur: 0.14, gain: 0.2, delay: 0.09 });
  },
  denied() { tone({ type: 'sawtooth', freq: 150, freqEnd: 90, dur: 0.25, gain: 0.3 }); },
  roundStart() {
    tone({ type: 'sawtooth', freq: 55, dur: 1.4, gain: 0.4, curve: 'lin' });
    tone({ type: 'sawtooth', freq: 82.5, dur: 1.4, gain: 0.25, curve: 'lin', delay: 0.15 });
    tone({ type: 'sine', freq: 220, freqEnd: 110, dur: 1.2, gain: 0.15, delay: 0.2 });
  },
  powerup() {
    tone({ type: 'square', freq: 660, dur: 0.08, gain: 0.2 });
    tone({ type: 'square', freq: 880, dur: 0.08, gain: 0.2, delay: 0.08 });
    tone({ type: 'square', freq: 1174, dur: 0.14, gain: 0.22, delay: 0.16 });
  },
  nuke() {
    noise({ dur: 1.1, freq: 600, freqEnd: 40, gain: 0.7 });
    tone({ type: 'sine', freq: 70, freqEnd: 25, dur: 1.0, gain: 0.5 });
  },
  boost() { noise({ dur: 0.25, freq: 500, freqEnd: 2400, gain: 0.16, type: 'bandpass', q: 1.5 }); },
  slide() { noise({ dur: 0.3, freq: 800, freqEnd: 300, gain: 0.1 }); },
  jump() { noise({ dur: 0.08, freq: 600, freqEnd: 300, gain: 0.08 }); },
  boxCycle() { tone({ type: 'square', freq: 700 + Math.random() * 600, dur: 0.05, gain: 0.13 }); },
  boxReward() {
    tone({ type: 'square', freq: 523, dur: 0.1, gain: 0.2 });
    tone({ type: 'square', freq: 659, dur: 0.1, gain: 0.2, delay: 0.1 });
    tone({ type: 'square', freq: 784, dur: 0.1, gain: 0.2, delay: 0.2 });
    tone({ type: 'square', freq: 1046, dur: 0.22, gain: 0.24, delay: 0.3 });
  },
  overclock() {
    tone({ type: 'sawtooth', freq: 200, freqEnd: 1600, dur: 0.7, gain: 0.25 });
    tone({ type: 'sine', freq: 1568, dur: 0.3, gain: 0.22, delay: 0.7 });
  },
  explosion() {
    noise({ dur: 0.9, freq: 900, freqEnd: 50, gain: 0.85 });
    tone({ type: 'sine', freq: 90, freqEnd: 22, dur: 0.7, gain: 0.6 });
    noise({ dur: 0.25, freq: 3200, freqEnd: 900, gain: 0.3, type: 'bandpass' });
  },
  power() {
    tone({ type: 'sawtooth', freq: 60, freqEnd: 240, dur: 1.3, gain: 0.35 });
    tone({ type: 'sine', freq: 440, dur: 0.4, gain: 0.2, delay: 1.1 });
    noise({ dur: 0.5, freq: 200, freqEnd: 2000, gain: 0.12, type: 'bandpass', delay: 0.9 });
  },
  door() {
    noise({ dur: 0.6, freq: 300, freqEnd: 90, gain: 0.4 });
    tone({ type: 'square', freq: 180, freqEnd: 70, dur: 0.5, gain: 0.2 });
  },
  plank() {
    noise({ dur: 0.12, freq: 1200, freqEnd: 300, gain: 0.3 });
    tone({ type: 'square', freq: 320, freqEnd: 150, dur: 0.09, gain: 0.2 });
  },
  teddy() {
    tone({ type: 'sine', freq: 880, freqEnd: 440, dur: 0.6, gain: 0.25 });
    tone({ type: 'sine', freq: 660, freqEnd: 330, dur: 0.7, gain: 0.2, delay: 0.15 });
  },
  chip() {
    tone({ type: 'square', freq: 990, dur: 0.06, gain: 0.18 });
    tone({ type: 'square', freq: 1480, dur: 0.1, gain: 0.18, delay: 0.07 });
  },
  down() {
    tone({ type: 'sawtooth', freq: 220, freqEnd: 55, dur: 1.1, gain: 0.4 });
    noise({ dur: 0.5, freq: 500, freqEnd: 100, gain: 0.25 });
  },
  revive() {
    tone({ type: 'sine', freq: 392, dur: 0.12, gain: 0.2 });
    tone({ type: 'sine', freq: 523, dur: 0.12, gain: 0.2, delay: 0.12 });
    tone({ type: 'sine', freq: 659, dur: 0.25, gain: 0.24, delay: 0.24 });
  },
  bossRoar() {
    tone({ type: 'sawtooth', freq: 45, freqEnd: 30, dur: 1.6, gain: 0.55 });
    tone({ type: 'sawtooth', freq: 90, freqEnd: 50, dur: 1.4, gain: 0.35, delay: 0.1 });
    noise({ dur: 1.2, freq: 300, freqEnd: 80, gain: 0.3, delay: 0.2 });
  },
  ambient() {
    if (!ensure() || ambientStarted) return;
    ambientStarted = true;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 220;
    const g = ctx.createGain();
    g.gain.value = 0.05;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.08;
    const lfoG = ctx.createGain();
    lfoG.gain.value = 60;
    lfo.connect(lfoG).connect(f.frequency);
    src.connect(f).connect(g).connect(master);
    src.start();
    lfo.start();
  },
};
