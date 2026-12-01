// Emberfall — sound. One job: every sound the game makes, synthesised with
// WebAudio at run time. No audio files, no network. Audio starts only after
// the player's first gesture, and M toggles mute.
export function createAudio() {
  const audio = {
    context: null,
    master: null,
    muted: false,
    fireGain: null,
    fireNodes: null,
  };
  return audio;
}

/** Create the context on first user gesture; safe to call repeatedly. */
export function ensureAudio(audio) {
  if (audio.context || typeof window === 'undefined') return;
  try {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    audio.context = new Ctor();
    audio.master = audio.context.createGain();
    audio.master.gain.value = 0.5;
    audio.master.connect(audio.context.destination);
  } catch {
    audio.context = null;
  }
}

/** Resume a suspended context after a gesture. */
export function resumeAudio(audio) {
  if (audio.context && audio.context.state === 'suspended') {
    audio.context.resume().catch(() => undefined);
  }
}

/** Mute or unmute everything. */
export function setMuted(audio, muted) {
  audio.muted = muted;
  if (audio.master && audio.context) {
    audio.master.gain.setTargetAtTime(muted ? 0 : 0.5, audio.context.currentTime, 0.05);
  }
}

function tone(audio, frequency, duration, type, volume, slideTo) {
  if (!audio.context || audio.muted) return;
  const now = audio.context.currentTime;
  const osc = audio.context.createOscillator();
  const gain = audio.context.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(frequency, now);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(audio.master);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

function noiseBurst(audio, duration, volume, filterFrequency) {
  if (!audio.context || audio.muted) return;
  const now = audio.context.currentTime;
  const length = Math.max(1, Math.floor(audio.context.sampleRate * duration));
  const buffer = audio.context.createBuffer(1, length, audio.context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = audio.context.createBufferSource();
  source.buffer = buffer;
  const filter = audio.context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFrequency || 1200;
  const gain = audio.context.createGain();
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(audio.master);
  source.start(now);
}

// Named sound effects. Each is one or two tiny synth calls.
export const sfx = {
  chop(audio) { tone(audio, 180, 0.09, 'triangle', 0.5, 90); noiseBurst(audio, 0.06, 0.25, 900); },
  mine(audio) { tone(audio, 320, 0.07, 'square', 0.22, 140); noiseBurst(audio, 0.05, 0.3, 2400); },
  pickup(audio) { tone(audio, 660, 0.09, 'sine', 0.35, 990); },
  eat(audio) { tone(audio, 300, 0.12, 'sine', 0.4, 520); tone(audio, 420, 0.1, 'sine', 0.25, 640); },
  craft(audio) { tone(audio, 520, 0.08, 'triangle', 0.35, 780); tone(audio, 780, 0.12, 'triangle', 0.3, 1040); },
  hurt(audio) { tone(audio, 140, 0.22, 'sawtooth', 0.4, 60); },
  wolfDie(audio) { tone(audio, 220, 0.4, 'sawtooth', 0.3, 50); },
  howl(audio) { tone(audio, 620, 0.9, 'sine', 0.16, 880); tone(audio, 880, 0.7, 'sine', 0.1, 620); },
  click(audio) { tone(audio, 900, 0.05, 'sine', 0.2, 700); },
  denied(audio) { tone(audio, 200, 0.15, 'square', 0.2, 140); },
  win(audio) { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(audio, f, 0.35, 'triangle', 0.35), i * 140)); },
  lose(audio) { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(audio, f, 0.4, 'triangle', 0.3), i * 160)); },
  dawn(audio) { tone(audio, 440, 0.5, 'sine', 0.18, 660); tone(audio, 660, 0.6, 'sine', 0.12, 880); },
};

/** Start the campfire crackle loop; call once, it follows `nearFire` each frame. */
export function startFireLoop(audio) {
  if (!audio.context || audio.fireNodes) return;
  const length = audio.context.sampleRate * 2;
  const buffer = audio.context.createBuffer(1, length, audio.context.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = last * 3.2;
  }
  const source = audio.context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = audio.context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  const gain = audio.context.createGain();
  gain.gain.value = 0;
  source.connect(filter);
  filter.connect(gain);
  gain.connect(audio.master);
  source.start();
  audio.fireGain = gain;
  audio.fireNodes = { source, filter, gain };
}

/** Set crackle loudness 0..1 from how close the player is to a fire. */
export function setFireLevel(audio, level) {
  if (!audio.context || !audio.fireGain || audio.muted) return;
  audio.fireGain.gain.setTargetAtTime(level * 0.14, audio.context.currentTime, 0.2);
}
