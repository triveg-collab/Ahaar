import { useEffect, useState } from 'react';

export const AHAAR_LOGO_URL = '/assets/aistudio/image_e818c161.png';

interface SplashScreenProps {
  /** Exact duration in milliseconds before the website reveals. Defaults to 1900ms. */
  durationMs?: number;
  onComplete: () => void;
}

function SplashLeaf({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M6 30C6 16 14 7 30 6C29 22 20 30 6 30Z"
        fill="currentColor"
        fillOpacity="0.88"
      />
      <path
        d="M9 27C14 20 20 14 27 9"
        stroke="rgba(255,255,255,0.45)"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Full-screen brand intro displaying the official AHAAR logo with a calm
 * morning-dew halo, light-sheen sweep, and drifting leaves for 1.9 seconds
 * on every visit/refresh while the storefront initializes underneath.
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
      className={`fixed inset-0 z-[100] bg-[#F7F5EE] dark:bg-[#0D1510] flex flex-col items-center justify-center overflow-hidden transition-opacity duration-300 ease-out ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Subtle diagonal morning sunlight glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-16 w-[60vw] max-w-md h-[140vh] rotate-[-22deg] opacity-35 dark:opacity-20"
        style={{
          background:
            'linear-gradient(180deg, rgba(110,201,144,0.28) 0%, rgba(19,74,40,0.06) 55%, rgba(19,74,40,0) 100%)',
        }}
      />

      {/* Quiet drifting accent leaves during splash */}
      <SplashLeaf className="pointer-events-none absolute top-[18%] left-[12%] w-7 h-7 text-[#2E7D4F]/35 dark:text-[#6EC990]/25 animate-dew-leaf" />
      <SplashLeaf className="pointer-events-none absolute top-[24%] right-[14%] w-5 h-5 text-[#134A28]/30 dark:text-[#8CE0AA]/25 rotate-45 animate-dew-leaf [animation-delay:-0.9s]" />

      <div className="relative flex flex-col items-center">
        {/* Expanding botanical emerald halo behind logo */}
        <div
          aria-hidden="true"
          className="animate-splash-halo pointer-events-none absolute -inset-10 rounded-full"
          style={{
            background:
              'radial-gradient(circle, rgba(110,201,144,0.34) 0%, rgba(19,74,40,0.12) 45%, rgba(19,74,40,0) 74%)',
          }}
        />

        {/* Animated Logo Frame with diagonal sheen */}
        <div className="animate-splash-logo relative w-52 h-52 sm:w-64 sm:h-64 rounded-3xl overflow-hidden bg-[#F7F5EE] border border-[#134A28]/10 shadow-[0_22px_48px_-20px_rgba(19,74,40,0.38)] dark:shadow-[0_22px_50px_-14px_rgba(0,0,0,0.72)]">
          <img
            src={AHAAR_LOGO_URL}
            alt="AHAAR"
            className="w-full h-full object-contain"
          />
          <div
            aria-hidden="true"
            className="animate-splash-sheen pointer-events-none absolute inset-y-0 left-0 w-1/2"
            style={{
              background:
                'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.6) 50%, rgba(255,255,255,0) 100%)',
            }}
          />
        </div>

        {/* Crisp progress line across the exact 1.9s splash */}
        <div className="mt-7 w-32 h-[3px] rounded-full bg-[#DCE6DD] dark:bg-[#1E3224] overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#134A28] via-[#2F8D54] to-[#6EC990] origin-left"
            style={{
              animation: `slideProgress ${durationMs}ms linear forwards`,
            }}
          />
        </div>
      </div>
    </div>
  );
}
