/**
 * Lightweight Web Audio music-box synthesizer for AHAAR idle animations.
 * Zero external audio files, zero network requests, stops immediately when active.
 */

const SOUND_PREF_KEY = 'ahaar_idle_music_v1';

// Soft gentle melodies (frequencies in Hz) matched to each of the 4 idle scenes
const SCENE_MELODIES: { tempoMs: number; notes: (number | null)[]; wave: OscillatorType; volume: number }[] = [
  // Scene 0: Genie Lamp Awakening — sparkling magical ascending arpeggio
  {
    tempoMs: 260,
    wave: 'triangle',
    volume: 0.048,
    notes: [
      392.0, 493.88, 587.33, 739.99, 783.99, null, 739.99, 587.33,
      440.0, 523.25, 659.25, 783.99, 880.0, null, 783.99, 659.25,
      493.88, 587.33, 739.99, 987.77, null, 880.0, 739.99, 587.33,
      523.25, 659.25, 783.99, 1046.5, null, null, 783.99, null,
    ],
  },
  // Scene 1: Winter Skate Parade — delicate twinkling winter waltz chimes
  {
    tempoMs: 320,
    wave: 'sine',
    volume: 0.055,
    notes: [
      659.25, null, 783.99, 880.0, null, 783.99,
      659.25, null, 587.33, 523.25, null, null,
      587.33, null, 659.25, 783.99, null, 659.25,
      587.33, null, 493.88, 392.0, null, null,
      523.25, null, 659.25, 783.99, null, 1046.5,
      987.77, null, 880.0, 783.99, null, null,
    ],
  },
  // Scene 2: Harvest Hop & Conga — playful bouncy vegetable dance
  {
    tempoMs: 220,
    wave: 'triangle',
    volume: 0.045,
    notes: [
      523.25, 659.25, 783.99, 659.25, 587.33, null, 659.25, null,
      523.25, 659.25, 880.0, 783.99, 659.25, null, 587.33, null,
      440.0, 523.25, 659.25, 523.25, 587.33, 659.25, 783.99, null,
      880.0, 783.99, 659.25, 587.33, 523.25, null, null, null,
    ],
  },
  // Scene 3: Midnight Lamp Picnic — calm cozy lullaby harp
  {
    tempoMs: 420,
    wave: 'sine',
    volume: 0.05,
    notes: [
      392.0, 493.88, 587.33, null, 659.25, null, 587.33, null,
      349.23, 440.0, 523.25, null, 587.33, null, 523.25, null,
      329.63, 392.0, 493.88, null, 587.33, null, 493.88, null,
      293.66, 392.0, 440.0, 493.88, 392.0, null, null, null,
    ],
  },
  // Scene 4: Veggie Trampoline Party — joyful springy bounce melody
  {
    tempoMs: 210,
    wave: 'triangle',
    volume: 0.048,
    notes: [
      523.25, 783.99, 659.25, 1046.5, null, 987.77, 880.0, null,
      587.33, 880.0, 739.99, 987.77, null, 880.0, 783.99, null,
      659.25, 987.77, 783.99, 1046.5, 987.77, 880.0, 783.99, 659.25,
      587.33, 659.25, 783.99, 1046.5, null, null, 783.99, null,
    ],
  },
  // Scene 5: Monster vs Genie Rescue — dramatic suspense to heroic victory fanfare
  {
    tempoMs: 220,
    wave: 'triangle',
    volume: 0.05,
    notes: [
      293.66, null, 311.13, 293.66, 261.63, null, 246.94, null,
      293.66, 349.23, 440.0, 415.3, 440.0, null, 349.23, null,
      392.0, 493.88, 587.33, null, 587.33, 659.25, 783.99, null,
      659.25, 783.99, 987.77, 1046.5, 987.77, 880.0, 783.99, null,
      523.25, 659.25, 783.99, 1046.5, null, 1046.5, null, null,
    ],
  },
];

let sharedCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let stepTimer: number | null = null;
let currentStep = 0;
let playingScene: number | null = null;

function ensureContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedCtx) {
    try {
      sharedCtx = new AudioCtx();
      masterGain = sharedCtx.createGain();
      masterGain.gain.value = 1;
      masterGain.connect(sharedCtx.destination);
    } catch {
      return null;
    }
  }
  return sharedCtx;
}

/**
 * Unlocks AudioContext on user gesture so idle music can play smoothly without browser blocking.
 */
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

function playNote(ctx: AudioContext, freq: number, wave: OscillatorType, volume: number, durationSec: number) {
  if (!masterGain) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const noteGain = ctx.createGain();

  osc.type = wave;
  osc.frequency.setValueAtTime(freq, now);

  // Soft music-box pluck envelope (zero clicks/pops)
  noteGain.gain.setValueAtTime(0.0001, now);
  noteGain.gain.linearRampToValueAtTime(volume, now + 0.025);
  noteGain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(noteGain);
  noteGain.connect(masterGain);

  osc.start(now);
  osc.stop(now + durationSec + 0.03);
}

/**
 * Starts the gentle looping melody matching the given idle scene index.
 */
export function startIdleMusic(sceneIndex: number): void {
  const ctx = ensureContext();
  if (!ctx) return;

  const normalized = ((sceneIndex % SCENE_MELODIES.length) + SCENE_MELODIES.length) % SCENE_MELODIES.length;
  if (playingScene === normalized && stepTimer !== null) return;

  stopIdleMusic();
  playingScene = normalized;
  currentStep = 0;

  const beginLoop = () => {
    if (playingScene !== normalized || !sharedCtx || sharedCtx.state !== 'running') return;
    if (masterGain) {
      try {
        masterGain.gain.cancelScheduledValues(sharedCtx.currentTime);
        masterGain.gain.setValueAtTime(1, sharedCtx.currentTime);
      } catch {
        // ignore
      }
    }

    const melody = SCENE_MELODIES[normalized];

    const tick = () => {
      if (document.hidden || playingScene === null) return;
      if (!sharedCtx || sharedCtx.state !== 'running') return;
      const note = melody.notes[currentStep % melody.notes.length];
      if (note) {
        playNote(sharedCtx, note, melody.wave, melody.volume, Math.max(0.32, (melody.tempoMs * 1.9) / 1000));
      }
      currentStep = (currentStep + 1) % melody.notes.length;
    };

    if (stepTimer !== null) window.clearInterval(stepTimer);
    tick();
    stepTimer = window.setInterval(tick, melody.tempoMs);
  };

  if (ctx.state === 'running') {
    beginLoop();
  } else {
    ctx.resume().then(beginLoop).catch(() => {});
  }
}

/**
 * Gently fades out and stops idle music immediately.
 */
export function stopIdleMusic(): void {
  if (stepTimer !== null) {
    window.clearInterval(stepTimer);
    stepTimer = null;
  }
  playingScene = null;
  currentStep = 0;

  if (sharedCtx && masterGain) {
    try {
      const now = sharedCtx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(0.0001, now, 0.04);
    } catch {
      // ignore
    }
  }
}
