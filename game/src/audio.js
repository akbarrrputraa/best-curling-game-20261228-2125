// Synthesized rink sound — no audio files. A low rumble while a stone
// slides, granite clacks on contact, brush swishes while sweeping, and a
// soft chime when an end is scored. Everything is WebAudio oscillators
// and filtered noise, created lazily on the first user gesture.

let ctx = null;
let master = null;
let rumbleGain = null;
let sweepGain = null;
let muted = false;

function ensureContext() {
  if (ctx) return true;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.8;
  master.connect(ctx.destination);
  // Stone rumble: looping brown-ish noise through a lowpass.
  const noise = makeNoiseBuffer(2);
  const rumble = ctx.createBufferSource();
  rumble.buffer = noise;
  rumble.loop = true;
  const rumbleFilter = ctx.createBiquadFilter();
  rumbleFilter.type = 'lowpass';
  rumbleFilter.frequency.value = 220;
  rumbleGain = ctx.createGain();
  rumbleGain.gain.value = 0;
  rumble.connect(rumbleFilter).connect(rumbleGain).connect(master);
  rumble.start();
  // Brush swish: brighter noise, bandpassed.
  const sweep = ctx.createBufferSource();
  sweep.buffer = noise;
  sweep.loop = true;
  sweep.playbackRate.value = 1.7;
  const sweepFilter = ctx.createBiquadFilter();
  sweepFilter.type = 'bandpass';
  sweepFilter.frequency.value = 1800;
  sweepFilter.Q.value = 0.8;
  sweepGain = ctx.createGain();
  sweepGain.gain.value = 0;
  sweep.connect(sweepFilter).connect(sweepGain).connect(master);
  sweep.start();
  return true;
}

function makeNoiseBuffer(seconds) {
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, rate * seconds, rate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02; // brown-ish
    data[i] = last * 3.2;
  }
  return buffer;
}

export function unlockAudio() {
  if (ensureContext() && ctx.state === 'suspended') ctx.resume();
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.8;
  return muted;
}

export function isMuted() {
  return muted;
}

// Called every frame while a stone slides: speed 0..8 m/s, sweeping bool.
export function updateSlideSound(speed, sweeping) {
  if (!ctx || !rumbleGain) return;
  const t = ctx.currentTime;
  rumbleGain.gain.setTargetAtTime(Math.min(0.5, speed * 0.07), t, 0.08);
  sweepGain.gain.setTargetAtTime(sweeping && speed > 0.4 ? 0.16 : 0, t, 0.05);
}

export function stopSlideSound() {
  updateSlideSound(0, false);
}

export function playClack(strength) {
  if (!ensureContext()) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(1900 + strength * 900, t);
  osc.frequency.exponentialRampToValueAtTime(700, t + 0.07);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.12 + strength * 0.3, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + 0.14);
}

export function playRelease() {
  if (!ensureContext()) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(320, t);
  osc.frequency.exponentialRampToValueAtTime(180, t + 0.18);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.08, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + 0.22);
}

export function playScore(count) {
  if (!ensureContext()) return;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.slice(0, Math.min(notes.length, 1 + count)).forEach((freq, i) => {
    const t = ctx.currentTime + i * 0.13;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.14, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    osc.connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + 0.55);
  });
}
