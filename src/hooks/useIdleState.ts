import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getSavedMusicEnabled,
  setSavedMusicEnabled,
  startIdleMusic,
  stopIdleMusic,
  unlockIdleAudio,
} from '../lib/idleMusic.ts';

const PREF_KEY = 'ahaar_idle_fx_v2';
export const TOTAL_IDLE_SCENES = 6;

interface UseIdleStateOptions {
  /** Milliseconds of inactivity before entering idle mode */
  timeoutMs?: number;
  /** Whether the hook is actively monitoring */
  active?: boolean;
}

export function useIdleState({ timeoutMs = 4000, active = true }: UseIdleStateOptions = {}) {
  const [fxEnabled, setFxEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const saved = window.localStorage.getItem(PREF_KEY);
      if (saved === '0') return false;
    } catch {
      // ignore storage errors
    }
    return true;
  });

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

  const toggleFxEnabled = useCallback(() => {
    setFxEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(PREF_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      if (!next) {
        isIdleRef.current = false;
        setIsIdle(false);
        stopIdleMusic();
      }
      return next;
    });
  }, []);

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
    setFxEnabled(true);
    try {
      window.localStorage.setItem(PREF_KEY, '1');
    } catch {
      // ignore
    }
    previewStampRef.current = Date.now();
    enterIdle();
  }, [enterIdle]);

  const dismissIdle = useCallback(() => {
    exitIdle();
  }, [exitIdle]);

  // Play gentle scene-matched music strictly while idle & music is enabled
  useEffect(() => {
    if (fxEnabled && isIdle && musicEnabled && active) {
      startIdleMusic(sceneIndex);
    } else {
      stopIdleMusic();
    }
    return () => {
      stopIdleMusic();
    };
  }, [fxEnabled, isIdle, musicEnabled, active, sceneIndex]);

  useEffect(() => {
    if (!active || !fxEnabled) {
      exitIdle();
      return;
    }

    let timerId: number | null = null;
    let lastReset = 0;

    const scheduleIdle = () => {
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        if (!document.hidden && !isIdleRef.current) {
          enterIdle();
        }
      }, timeoutMs);
    };

    const handleActivity = (evt: Event) => {
      // Unlock Web Audio silently on first user gesture so auto-idle can play music later
      if (evt.type === 'pointerdown' || evt.type === 'keydown' || evt.type === 'touchstart') {
        unlockIdleAudio();
      }

      const now = Date.now();
      if (
        previewStampRef.current > 0 &&
        now - previewStampRef.current < 1600 &&
        (evt.type === 'pointermove' || evt.type === 'pointerdown' || evt.type === 'touchstart')
      ) {
        return;
      }

      if (isIdleRef.current) {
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
  }, [active, fxEnabled, timeoutMs, enterIdle, exitIdle]);

  return {
    isIdle: fxEnabled && isIdle,
    sceneIndex,
    fxEnabled,
    musicEnabled,
    toggleFxEnabled,
    toggleMusicEnabled,
    triggerPreview,
    advanceScene,
    dismissIdle,
  };
}
