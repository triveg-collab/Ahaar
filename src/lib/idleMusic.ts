/**
 * Serene Morning Dew & Botanical Garden ambient synthesizer for AHAAR.
 * Completely newly composed for the photorealistic morning-dew idle showcase:
 *   - Soft warm breathing wind/breeze bed (low-passed noise)
 *   - Warm harmonic garden drone pad (soft detuned sine layers)
 *   - Gentle crystalline dew-drop harp / kalimba notes (peaceful pentatonic)
 *   - Occasional subtle morning birdsong chirps in the distance
 *
 * Zero external MP3 files, zero network requests, near-zero CPU/memory overhead,
 * smooth fade-in on idle and immediate gentle fade-out the moment shopping resumes.
 */

const SOUND_PREF_KEY = 'ahaar_idle_music_v1';

interface AmbientTrack {
  name: string;
  tempoMs: number;
  padFreqs: number[];
  padVolume: number;
  /** Gentle pentatonic dew-chime notes (Hz) */
  notes: (number | null)[];
  noteVolume: number;
  /** Secondary softer harmonic bell/flute line */
  fluteFreqs: (number | null)[];
  fluteVolume: number;
  /** Probability per tick of a soft distant morning bird chirp */
  birdChance: number;
  breezeVolume: number;
}

const MORNING_TRACKS: AmbientTrack[] = [
  // Track 0: Dawn Garden Breeze — calm major-9th pad, dew-drop harp & faint morning birdsong
  {
    name: 'Dawn Garden Breeze',
    tempoMs: 520,
    padFreqs: [174.61, 220.0, 261.63, 329.63], // Fmaj7 warm low pad
    padVolume: 0.014,
    noteVolume: 0.036,
    notes: [
      523.25, null, 659.25, null, 783.99, null, 659.25, null,
      587.33, null, 698.46, null, 880.0, null, 698.46, null,
      523.25, null, 659.25, null, 1046.5, null, 880.0, null,
      783.99, null, 659.25, null, 523.25, null, null, null,
    ],
    fluteVolume: 0.016,
    fluteFreqs: [
      349.23, null, null, null, 440.0, null, null, null,
      392.0, null, null, null, 329.63, null, null, null,
      349.23, null, null, null, 523.25, null, null, null,
      440.0, null, null, null, 349.23, null, null, null,
    ],
    birdChance: 0.08,
    breezeVolume: 0.012,
  },
  // Track 1: Sunlight Through Leaves — peaceful Bhupali-inspired morning flute & shimmering dew chimes
  {
    name: 'Sunlight Through Leaves',
    tempoMs: 490,
    padFreqs: [130.81, 196.0, 261.63], // C5 pure tanpura-like drone
    padVolume: 0.016,
    noteVolume: 0.034,
    notes: [
      523.25, 587.33, 659.25, null, 783.99, null, 659.25, null,
      880.0, null, 783.99, 659.25, 587.33, null, 523.25, null,
      659.25, 783.99, 880.0, null, 1046.5, null, 880.0, null,
      783.99, 659.25, 587.33, null, 523.25, null, null, null,
    ],
    fluteVolume: 0.019,
    fluteFreqs: [
      261.63, null, null, 329.63, null, null, 392.0, null,
      null, null, 440.0, null, null, 392.0, null, null,
      329.63, null, null, 392.0, null, null, 523.25, null,
      null, null, 440.0, null, 392.0, null, null, null,
    ],
    birdChance: 0.1,
    breezeVolume: 0.01,
  },
  // Track 2: Quiet Dew Sanctuary — slow crystal kalimba & soft forest mist
  {
    name: 'Quiet Dew Sanctuary',
    tempoMs: 600,
    padFreqs: [196.0, 246.94, 293.66, 369.99], // Gmaj7 soft mist
    padVolume: 0.013,
    noteVolume: 0.038,
    notes: [
      392.0, null, 493.88, null, 587.33, null, 739.99, null,
      659.25, null, 587.33, null, 493.88, null, null, null,
      440.0, null, 587.33, null, 659.25, null, 880.0, null,
      783.99, null, 659.25, null, 587.33, null, null, null,
    ],
    fluteVolume: 0.015,
    fluteFreqs: [
      293.66, null, null, null, 369.99, null, null, null,
      392.0, null, null, null, 293.66, null, null, null,
      329.63, null, null, null, 440.0, null, null, null,
      392.0, null, null, null, 293.66, null, null, null,
    ],
    birdChance: 0.07,
    breezeVolume: 0.014,
  },
];

let sharedCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let stepTimer: number | null = null;
let currentStep = 0;
let playingTrack: number | null = null;
let padOscs: OscillatorNode[] = [];
let padGainNode: GainNode | null = null;
let breezeSource: AudioBufferSourceNode | null = null;
let breezeGainNode: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;

function ensureContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedCtx) {
    try {
      sharedCtx = new AudioCtx();
      masterGain = sharedCtx.createGain();
      masterGain.gain.value = 0.0001;
      masterGain.connect(sharedCtx.destination);
    } catch {
      return null;
    }
  }
  return sharedCtx;
}

function getSoftNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer) return noiseBuffer;
  const sampleRate = ctx.sampleRate;
  const length = sampleRate * 3;
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  // Warm pink-ish breeze noise (smoother than harsh white noise)
  let lastOut = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    data[i] = (lastOut + 0.03 * white) / 1.03;
    lastOut = data[i];
    data[i] *= 2.8;
  }
  noiseBuffer = buffer;
  return buffer;
}

export function unlockIdleAudio(): void {
  const ctx = ensureContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

export function getSavedMusicEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(SOUND_PREF_KEY) !== '0';
  } catch {
    return true;
  }
}

export function setSavedMusicEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SOUND_PREF_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

function stopContinuousLayers() {
  padOscs.forEach((osc) => {
    try {
      osc.stop();
      osc.disconnect();
    } catch {
      // ignore
    }
  });
  padOscs = [];
  if (padGainNode) {
    try {
      padGainNode.disconnect();
    } catch {
      // ignore
    }
    padGainNode = null;
  }
  if (breezeSource) {
    try {
      breezeSource.stop();
      breezeSource.disconnect();
    } catch {
      // ignore
    }
    breezeSource = null;
  }
  if (breezeGainNode) {
    try {
      breezeGainNode.disconnect();
    } catch {
      // ignore
    }
    breezeGainNode = null;
  }
}

function startPadAndBreeze(ctx: AudioContext, track: AmbientTrack) {
  if (!masterGain) return;
  stopContinuousLayers();

  const now = ctx.currentTime;

  // Soft warm harmonic drone pad (low-passed for plush velvet warmth)
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(520, now);
  filter.Q.setValueAtTime(0.6, now);

  padGainNode = ctx.createGain();
  padGainNode.gain.setValueAtTime(0.0001, now);
  padGainNode.gain.linearRampToValueAtTime(track.padVolume, now + 1.8);

  filter.connect(padGainNode);
  padGainNode.connect(masterGain);

  padOscs = track.padFreqs.map((freq, idx) => {
    const osc = ctx.createOscillator();
    osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
    // Micro detune gives organic breathy chorus warmth
    osc.frequency.setValueAtTime(freq + (idx - 1.5) * 0.45, now);
    osc.connect(filter);
    osc.start(now);
    return osc;
  });

  // Gentle morning breeze whisper (band-passed soft wind)
  const breezeFilter = ctx.createBiquadFilter();
  breezeFilter.type = 'bandpass';
  breezeFilter.frequency.setValueAtTime(420, now);
  breezeFilter.Q.setValueAtTime(0.7, now);

  breezeGainNode = ctx.createGain();
  breezeGainNode.gain.setValueAtTime(0.0001, now);
  breezeGainNode.gain.linearRampToValueAtTime(track.breezeVolume, now + 2.2);

  breezeSource = ctx.createBufferSource();
  breezeSource.buffer = getSoftNoiseBuffer(ctx);
  breezeSource.loop = true;
  breezeSource.connect(breezeFilter);
  breezeFilter.connect(breezeGainNode);
  breezeGainNode.connect(masterGain);
  breezeSource.start(now);
}

/** Crystalline dew-drop harp / kalimba pluck */
function playDewDropChime(ctx: AudioContext, freq: number, volume: number, durationSec: number) {
  if (!masterGain) return;
  const now = ctx.currentTime;

  const osc = ctx.createOscillator();
  const overtone = ctx.createOscillator();
  const gain = ctx.createGain();
  const overtoneGain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, now);

  // Delicate bell shimmer harmonic
  overtone.type = 'sine';
  overtone.frequency.setValueAtTime(freq * 2, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  overtoneGain.gain.setValueAtTime(0.0001, now);
  overtoneGain.gain.linearRampToValueAtTime(volume * 0.22, now + 0.015);
  overtoneGain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec * 0.52);

  osc.connect(gain);
  overtone.connect(overtoneGain);
  overtoneGain.connect(gain);
  gain.connect(masterGain);

  osc.start(now);
  overtone.start(now);
  osc.stop(now + durationSec + 0.04);
  overtone.stop(now + durationSec * 0.56 + 0.04);
}

/** Soft bamboo-flute / warm morning breath note */
function playSoftFlute(ctx: AudioContext, freq: number, volume: number, durationSec: number) {
  if (!masterGain) return;
  const now = ctx.currentTime;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const filter = ctx.createBiquadFilter();

  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, now);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(980, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.28);
  gain.gain.setValueAtTime(volume * 0.85, now + durationSec * 0.62);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(masterGain);

  osc.start(now);
  osc.stop(now + durationSec + 0.05);
}

/** Delicate distant garden birdsong chirp */
function playMorningBirdChirp(ctx: AudioContext) {
  if (!masterGain) return;
  const now = ctx.currentTime;
  const base = 2400 + Math.random() * 900;
  const chirps = Math.random() > 0.45 ? 2 : 1;

  for (let c = 0; c < chirps; c++) {
    const start = now + c * 0.14;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(base, start);
    osc.frequency.exponentialRampToValueAtTime(base * 1.28, start + 0.055);
    osc.frequency.exponentialRampToValueAtTime(base * 0.94, start + 0.11);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.0075, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.12);

    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(start);
    osc.stop(start + 0.14);
  }
}

export function getIdleTrackName(sceneIndex: number): string {
  const idx = ((sceneIndex % MORNING_TRACKS.length) + MORNING_TRACKS.length) % MORNING_TRACKS.length;
  return MORNING_TRACKS[idx].name;
}

/**
 * Starts the serene morning-dew botanical garden soundtrack matching the idle scene.
 */
export function startIdleMusic(sceneIndex: number): void {
  const ctx = ensureContext();
  if (!ctx) return;

  const normalized =
    ((sceneIndex % MORNING_TRACKS.length) + MORNING_TRACKS.length) % MORNING_TRACKS.length;
  if (playingTrack === normalized && stepTimer !== null) return;

  stopIdleMusic();
  playingTrack = normalized;
  currentStep = 0;

  const beginLoop = () => {
    if (playingTrack !== normalized || !sharedCtx || sharedCtx.state !== 'running') return;
    const track = MORNING_TRACKS[normalized];

    if (masterGain) {
      try {
        const now = sharedCtx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setValueAtTime(0.0001, now);
        masterGain.gain.linearRampToValueAtTime(1, now + 0.9);
      } catch {
        // ignore
      }
    }

    startPadAndBreeze(sharedCtx, track);

    const tick = () => {
      if (document.hidden || playingTrack === null) return;
      if (!sharedCtx || sharedCtx.state !== 'running') return;

      const idx = currentStep % track.notes.length;
      const chimeFreq = track.notes[idx];
      if (chimeFreq) {
        playDewDropChime(sharedCtx, chimeFreq, track.noteVolume, 1.45);
      }

      const fluteFreq = track.fluteFreqs[idx];
      if (fluteFreq) {
        playSoftFlute(sharedCtx, fluteFreq, track.fluteVolume, 1.85);
      }

      if (Math.random() < track.birdChance) {
        playMorningBirdChirp(sharedCtx);
      }

      currentStep = (currentStep + 1) % track.notes.length;
    };

    if (stepTimer !== null) window.clearInterval(stepTimer);
    tick();
    stepTimer = window.setInterval(tick, track.tempoMs);
  };

  if (ctx.state === 'running') {
    beginLoop();
  } else {
    ctx.resume().then(beginLoop).catch(() => {});
  }
}

/**
 * Smoothly fades out and stops ambient morning music immediately.
 */
export function stopIdleMusic(): void {
  if (stepTimer !== null) {
    window.clearInterval(stepTimer);
    stepTimer = null;
  }
  playingTrack = null;
  currentStep = 0;

  if (sharedCtx && masterGain) {
    try {
      const now = sharedCtx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(0.0001, now, 0.08);
    } catch {
      // ignore
    }
  }
  stopContinuousLayers();
}
