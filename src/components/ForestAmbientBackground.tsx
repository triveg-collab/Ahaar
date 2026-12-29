import { useMemo } from 'react';
import { useTheme } from '../context/ThemeContext.tsx';

/**
 * Exclusive full-page living ambient background rendered ONLY in Dark Green mode (`theme === 'calm'`).
 * Pure GPU-composited aurora waves, botanical vignette, and drifting emerald dew spores — zero lag on phones.
 */
export function ForestAmbientBackground() {
  const { isCalm } = useTheme();

  const spores = useMemo(() => {
    const isSmall = typeof window !== 'undefined' && window.innerWidth < 640;
    const count = isSmall ? 14 : 24;
    return Array.from({ length: count }, (_, i) => ({
      id: i,
      left: ((i * 29 + 7) % 96) + 2,
      top: ((i * 41 + 13) % 92) + 4,
      size: i % 4 === 0 ? 4 : i % 2 === 0 ? 3 : 2,
      duration: 9 + (i % 6) * 2.1,
      delay: -(i * 1.15),
      driftX: (i % 2 === 0 ? 1 : -1) * (14 + (i % 5) * 7),
      driftY: -(26 + (i % 4) * 14),
    }));
  }, []);

  if (!isCalm) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none"
      style={{
        background:
          'radial-gradient(ellipse 115% 85% at 50% 0%, #0E3B24 0%, #072215 48%, #04130C 100%)',
      }}
    >
      {/* Slow-breathing emerald aurora curtains */}
      <div
        className="animate-calm-aurora-a absolute -top-[18%] -left-[12%] w-[78vw] h-[72vw] max-w-[920px] max-h-[820px] rounded-full opacity-55"
        style={{
          background:
            'radial-gradient(circle at 42% 45%, rgba(44, 158, 96, 0.36) 0%, rgba(20, 92, 54, 0.16) 44%, rgba(5, 22, 14, 0) 72%)',
          filter: 'blur(42px)',
        }}
      />
      <div
        className="animate-calm-aurora-b absolute top-[22%] -right-[16%] w-[74vw] h-[74vw] max-w-[860px] max-h-[860px] rounded-full opacity-50"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, rgba(16, 138, 102, 0.28) 0%, rgba(12, 74, 52, 0.16) 48%, rgba(5, 22, 14, 0) 74%)',
          filter: 'blur(48px)',
        }}
      />
      <div
        className="animate-calm-aurora-c absolute -bottom-[22%] left-[12%] w-[82vw] h-[58vw] max-w-[1000px] max-h-[680px] rounded-full opacity-45"
        style={{
          background:
            'radial-gradient(circle at 50% 55%, rgba(110, 201, 144, 0.22) 0%, rgba(22, 90, 52, 0.14) 50%, rgba(4, 19, 12, 0) 75%)',
          filter: 'blur(46px)',
        }}
      />

      {/* Ultra-fine sweeping diagonal forest shimmer */}
      <div
        className="animate-calm-canopy-sweep absolute inset-0 opacity-30"
        style={{
          background:
            'linear-gradient(118deg, rgba(126, 228, 165, 0) 20%, rgba(110, 201, 144, 0.08) 48%, rgba(22, 92, 54, 0.04) 56%, rgba(126, 228, 165, 0) 78%)',
        }}
      />

      {/* Soft botanical floating dew spores */}
      {spores.map((s) => (
        <span
          key={s.id}
          className="animate-calm-spore absolute rounded-full"
          style={{
            left: `${s.left}%`,
            top: `${s.top}%`,
            width: `${s.size}px`,
            height: `${s.size}px`,
            background:
              s.id % 3 === 0
                ? 'rgba(155, 238, 188, 0.72)'
                : 'rgba(110, 201, 144, 0.52)',
            boxShadow: '0 0 10px rgba(123, 227, 161, 0.48)',
            animationDuration: `${s.duration}s`,
            animationDelay: `${s.delay}s`,
            ['--spore-x' as string]: `${s.driftX}px`,
            ['--spore-y' as string]: `${s.driftY}px`,
          }}
        />
      ))}

      {/* Subtle emerald vignette framing for effortless depth */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 90% 80% at 50% 42%, rgba(0,0,0,0) 45%, rgba(2,10,6,0.52) 100%)',
        }}
      />
    </div>
  );
}
