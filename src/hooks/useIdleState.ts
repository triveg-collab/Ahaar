import { useCallback, useEffect, useRef, useState } from 'react';

const PREF_KEY = 'ahaar_idle_fx_v2';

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

  const [isIdle, setIsIdle] = useState(false);
  const isIdleRef = useRef(false);
  const previewStampRef = useRef(0);

  useEffect(() => {
    isIdleRef.current = isIdle;
  }, [isIdle]);

  const toggleFxEnabled = useCallback(() => {
    setFxEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(PREF_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      if (!next && isIdleRef.current) {
        isIdleRef.current = false;
        setIsIdle(false);
      }
      return next;
    });
  }, []);

  const triggerPreview = useCallback(() => {
    setFxEnabled(true);
    try {
      window.localStorage.setItem(PREF_KEY, '1');
    } catch {
      // ignore
    }
    previewStampRef.current = Date.now();
    if (!isIdleRef.current) {
      isIdleRef.current = true;
      setIsIdle(true);
    }
  }, []);

  const dismissIdle = useCallback(() => {
    previewStampRef.current = 0;
    if (isIdleRef.current) {
      isIdleRef.current = false;
      setIsIdle(false);
    }
  }, []);

  useEffect(() => {
    if (!active || !fxEnabled) {
      if (isIdleRef.current) {
        isIdleRef.current = false;
        setIsIdle(false);
      }
      return;
    }

    let timerId: number | null = null;
    let lastReset = 0;

    const scheduleIdle = () => {
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        if (!document.hidden && !isIdleRef.current) {
          isIdleRef.current = true;
          setIsIdle(true);
        }
      }, timeoutMs);
    };

    const handleActivity = (evt: Event) => {
      const now = Date.now();
      if (
        previewStampRef.current > 0 &&
        now - previewStampRef.current < 1600 &&
        (evt.type === 'pointermove' || evt.type === 'pointerdown' || evt.type === 'touchstart')
      ) {
        return;
      }

      if (isIdleRef.current) {
        previewStampRef.current = 0;
        isIdleRef.current = false;
        setIsIdle(false);
      }

      // Throttle timer reschedules aggressively to eliminate scroll/mouse overhead
      if (now - lastReset < 500) return;
      lastReset = now;
      scheduleIdle();
    };

    const onVisibilityChange = () => {
      if (document.hidden && isIdleRef.current) {
        isIdleRef.current = false;
        setIsIdle(false);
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
  }, [active, fxEnabled, timeoutMs]);

  return {
    isIdle: fxEnabled && isIdle,
    isPreviewing: false,
    fxEnabled,
    toggleFxEnabled,
    triggerPreview,
    dismissIdle,
  };
}
