import { useEffect, useState } from 'react';

export const AHAAR_LOGO_URL = '/assets/aistudio/image_e818c161.png';

interface SplashScreenProps {
  /** Exact duration in milliseconds before the website reveals. Defaults to 1900ms. */
  durationMs?: number;
  onComplete: () => void;
}

/**
 * Clean full-screen brand splash displaying the official AHAAR logo
 * for 1.9 seconds while the storefront initializes underneath.
 */
export function SplashScreen({ durationMs = 1900, onComplete }: SplashScreenProps) {
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    const fadeStart = Math.max(0, durationMs - 280);
    const fadeTimer = window.setTimeout(() => {
      setFadingOut(true);
    }, fadeStart);
    const doneTimer = window.setTimeout(() => {
      onComplete();
    }, durationMs);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [durationMs, onComplete]);

  return (
    <div
      role="status"
      aria-label="Loading AHAAR"
      className={`fixed inset-0 z-[100] bg-[#F6F8F5] dark:bg-[#0D140F] calm:bg-[#071810] flex flex-col items-center justify-center transition-opacity duration-300 ease-out ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col items-center">
        <div className="animate-splash-logo w-48 h-48 sm:w-56 sm:h-56 rounded-2xl overflow-hidden bg-[#F7F5EE] border border-[#DAE4DC] dark:border-[#1F4431] shadow-lg">
          <img
            src={AHAAR_LOGO_URL}
            alt="AHAAR"
            className="w-full h-full object-contain"
          />
        </div>

        <div className="mt-6 w-28 h-[2px] rounded-full bg-[#DAE4DC] dark:bg-[#1E3B2B] overflow-hidden">
          <div
            className="h-full bg-[#134A28] dark:bg-[#6BD496] origin-left"
            style={{
              animation: `slideProgress ${durationMs}ms linear forwards`,
            }}
          />
        </div>
      </div>
    </div>
  );
}
