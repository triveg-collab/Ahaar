import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getSavedMusicEnabled,
  setSavedMusicEnabled,
  startIdleMusic,
  stopIdleMusic,
  unlockIdleAudio,
} from '../lib/idleMusic.ts';

const ANIMATIONS_PREF_KEY = 'ahaar_idle_fx_v2';
const SNOW_PREF_KEY = 'ahaar_bg_fx_v1';
export const TOTAL_IDLE_SCENES = 6;

function readSavedBool(key: string, fallback = true): boolean {
  if (typeof window === 'undefined') return fallback;
  try {
    const saved = window.localStorage.getItem(key);
    if (saved === '0') return false;
    if (saved === '1') return true;
  } catch {
    // ignore storage errors
  }
  return fallback;
}

function writeSavedBool(key: string, value: boolean) {
  try {
    window.localStorage.setItem(key, value ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

interface UseIdleStateOptions {
  /** Milliseconds of inactivity before entering idle mode */
  timeoutMs?: number;
  /** Whether the hook is actively monitoring */
  active?: boolean;
}

export function useIdleState({ timeoutMs = 4000, active = true }: UseIdleStateOptions = {}) {
  const [animationsEnabled, setAnimationsEnabled] = useState<boolean>(() =>
    readSavedBool(ANIMATIONS_PREF_KEY, true),
  );
  const [snowEnabled, setSnowEnabled] = useState<boolean>(() =>
    readSavedBool(SNOW_PREF_KEY, true),
  );

  const [musicEnabled, setMusicEnabled] = useState<boolean>(() => getSavedMusicEnabled());
  const [isIdle, setIsIdle] = useState(false);
  const [sceneIndex, setSceneIndex] = useState<number>(0);

  const isIdleRef = useRef(false);
  const sceneRef = useRef(-1);
  const previewStampRef = useRef(0);

  useEffect(() => {
    isIdleRef.current = isIdle;
  }, [isIdle]);

  const enterIdle = useCallback(() => {
    // Rotate to a different animation scene every single time idle activates
    const nextScene = (sceneRef.current + 1) % TOTAL_IDLE_SCENES;
    sceneRef.current = nextScene;
    setSceneIndex(nextScene);
    isIdleRef.current = true;
    setIsIdle(true);
  }, []);

  const advanceScene = useCallback(() => {
    if (!isIdleRef.current) return;
    const nextScene = (sceneRef.current + 1) % TOTAL_IDLE_SCENES;
    sceneRef.current = nextScene;
    setSceneIndex(nextScene);
  }, []);

  const exitIdle = useCallback(() => {
    previewStampRef.current = 0;
    if (isIdleRef.current) {
      isIdleRef.current = false;
      setIsIdle(false);
    }
    stopIdleMusic();
  }, []);

  const toggleAnimationsEnabled = useCallback(() => {
    setAnimationsEnabled((prev) => {
      const next = !prev;
      writeSavedBool(ANIMATIONS_PREF_KEY, next);
      if (!next) {
        previewStampRef.current = 0;
        isIdleRef.current = false;
        setIsIdle(false);
        stopIdleMusic();
      }
      return next;
    });
  }, []);

  const toggleSnowEnabled = useCallback(() => {
    setSnowEnabled((prev) => {
      const next = !prev;
      writeSavedBool(SNOW_PREF_KEY, next);
      return next;
    });
  }, []);

  const toggleFxEnabled = useCallback(() => {
    const bothOff = !animationsEnabled && !snowEnabled;
    const next = bothOff;
    setAnimationsEnabled(next);
    setSnowEnabled(next);
    writeSavedBool(ANIMATIONS_PREF_KEY, next);
    writeSavedBool(SNOW_PREF_KEY, next);
    if (!next) {
      previewStampRef.current = 0;
      isIdleRef.current = false;
      setIsIdle(false);
      stopIdleMusic();
    }
  }, [animationsEnabled, snowEnabled]);

  const toggleMusicEnabled = useCallback(() => {
    unlockIdleAudio();
    setMusicEnabled((prev) => {
      const next = !prev;
      setSavedMusicEnabled(next);
      if (!next) {
        stopIdleMusic();
      } else if (isIdleRef.current) {
        startIdleMusic(sceneRef.current);
      }
      return next;
    });
  }, []);

  const triggerPreview = useCallback(() => {
    // Unlock audio immediately inside the user's tap/click gesture
    unlockIdleAudio();
    setAnimationsEnabled(true);
    writeSavedBool(ANIMATIONS_PREF_KEY, true);
    previewStampRef.current = Date.now();
    enterIdle();
  }, [enterIdle]);

  const dismissIdle = useCallback(() => {
    exitIdle();
  }, [exitIdle]);

  // Play gentle scene-matched music strictly while idle & music is enabled
  useEffect(() => {
    if (animationsEnabled && isIdle && musicEnabled && active) {
      startIdleMusic(sceneIndex);
    } else {
      stopIdleMusic();
    }
    return () => {
      stopIdleMusic();
    };
  }, [animationsEnabled, isIdle, musicEnabled, active, sceneIndex]);

  useEffect(() => {
    if (!active || !animationsEnabled) {
      exitIdle();
      return;
    }

    let timerId: number | null = null;
    let lastReset = 0;
    let idleOriginX: number | null = null;
    let idleOriginY: number | null = null;

    const scheduleIdle = () => {
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        if (!document.hidden && !isIdleRef.current) {
          idleOriginX = null;
          idleOriginY = null;
          enterIdle();
        }
      }, timeoutMs);
    };

    const handleActivity = (evt: Event) => {
      // Unlock Web Audio silently on first user gesture so auto-idle can play music later
      if (evt.type === 'pointerdown' || evt.type === 'keydown' || evt.type === 'touchstart') {
        unlockIdleAudio();
      }

      // Allow interacting with Sound On/Off or Effects controls without dismissing idle mode
      if (
        evt.target instanceof Element &&
        evt.target.closest('[data-idle-control="true"]')
      ) {
        return;
      }

      const now = Date.now();
      if (
        previewStampRef.current > 0 &&
        now - previewStampRef.current < 2200 &&
        (evt.type === 'pointermove' || evt.type === 'pointerdown' || evt.type === 'touchstart')
      ) {
        return;
      }

      // Ignore tiny cursor/trackpad jitter while watching the 3D idle story
      if (isIdleRef.current && evt.type === 'pointermove' && evt instanceof PointerEvent) {
        if (idleOriginX === null || idleOriginY === null) {
          idleOriginX = evt.clientX;
          idleOriginY = evt.clientY;
          return;
        }
        const dist = Math.hypot(evt.clientX - idleOriginX, evt.clientY - idleOriginY);
        if (dist < 22) {
          return;
        }
      }

      if (isIdleRef.current) {
        idleOriginX = null;
        idleOriginY = null;
        exitIdle();
      }

      if (now - lastReset < 500) return;
      lastReset = now;
      scheduleIdle();
    };

    const onVisibilityChange = () => {
      if (document.hidden && isIdleRef.current) {
        exitIdle();
      }
    };

    const events: (keyof WindowEventMap)[] = [
      'pointermove',
      'pointerdown',
      'keydown',
      'touchstart',
      'wheel',
      'scroll',
    ];

    events.forEach((evt) => {
      window.addEventListener(evt, handleActivity, { passive: true });
    });
    document.addEventListener('visibilitychange', onVisibilityChange);

    scheduleIdle();

    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      events.forEach((evt) => {
        window.removeEventListener(evt, handleActivity);
      });
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [active, animationsEnabled, timeoutMs, enterIdle, exitIdle]);

  return {
    isIdle: animationsEnabled && isIdle,
    sceneIndex,
    fxEnabled: animationsEnabled,
    animationsEnabled,
    snowEnabled,
    musicEnabled,
    toggleFxEnabled,
    toggleAnimationsEnabled,
    toggleSnowEnabled,
    toggleMusicEnabled,
    triggerPreview,
    advanceScene,
    dismissIdle,
  };
}
