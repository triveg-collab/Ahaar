import { Leaf, Snowflake, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTheme } from '../context/ThemeContext.tsx';

interface WinterSnowCanvasProps {
  enabled: boolean;
  intensify?: boolean;
}

/**
 * Zero-lag GPU-composited CSS snowfall overlay.
 * Light-weight flake count on phones for smooth scrolling on every device.
 * Renders crisp icy-white snow in dark mode and black snow in light mode.
 */
export function WinterSnowCanvas({ enabled, intensify = false }: WinterSnowCanvasProps) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const flakes = useMemo(() => {
    const isSmall = typeof window !== 'undefined' && window.innerWidth < 640;
    const count = isSmall ? 12 : 22;
    return Array.from({ length: count }, (_, i) => {
      const left = ((i * 37 + 11) % 98) + 1;
      const size = i % 5 === 0 ? 6 : i % 2 === 0 ? 4 : 3;
      const duration = 7.5 + (i % 6) * 1.6;
      const delay = -(i * 0.9);
      const drift = (i % 2 === 0 ? 1 : -1) * (8 + (i % 4) * 5);
      return { id: i, left, size, duration, delay, drift, crystal: i % 5 === 0 };
    });
  }, []);

  if (!enabled) return null;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[15] pointer-events-none overflow-hidden transition-opacity duration-500 ${
        intensify ? (isDark ? 'opacity-70' : 'opacity-65') : isDark ? 'opacity-40' : 'opacity-45'
      }`}
    >
      {flakes.map((f) => (
        <span
          key={f.id}
          className="animate-snow-flake absolute -top-4 select-none leading-none"
          style={{
            left: `${f.left}%`,
            width: `${f.size}px`,
            height: `${f.size}px`,
            animationDuration: `${f.duration}s`,
            animationDelay: `${f.delay}s`,
            ['--snow-drift' as string]: `${f.drift}px`,
          }}
        >
          {f.crystal ? (
            <span
              className={`block text-[10px] leading-none ${
                isDark ? 'text-sky-100/85' : 'text-black/80'
              }`}
            >
              ❄
            </span>
          ) : (
            <span
              className={`block w-full h-full rounded-full ${
                isDark ? 'bg-sky-50/80' : 'bg-black/75'
              }`}
            />
          )}
        </span>
      ))}
    </div>
  );
}

interface SearchBarIdleAnimationProps {
  visible: boolean;
  sceneIndex: number;
}

const SEARCH_DEW_LABELS = [
  'Morning dew · Fresh harvest',
  'Picked before sunrise',
  'Evening delivery 5–9 PM',
  'Crisp greens, weighed live',
  'Direct from local Vizag farms',
  'Tap anywhere to search',
];

/**
 * Clean, cozy search-bar idle indicator (zero WebGL overhead so phones stay buttery smooth).
 */
export function SearchBarIdleAnimation({ visible, sceneIndex }: SearchBarIdleAnimationProps) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  if (!visible) return null;

  const label = SEARCH_DEW_LABELS[sceneIndex % SEARCH_DEW_LABELS.length];

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 pl-11 pr-4 rounded-2xl overflow-hidden flex items-center transition-colors duration-500 ${
        isDark ? 'bg-[#17261C]/96' : 'bg-[#E8F1EA]/98'
      }`}
    >
      <span
        className={`flex items-center gap-2 text-xs sm:text-sm font-medium truncate ${
          isDark ? 'text-[#7AD49B]' : 'text-[#134A28]'
        }`}
      >
        <Leaf className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">{label}</span>
      </span>
    </div>
  );
}

interface ScreenIdleOverlayProps {
  visible: boolean;
  sceneIndex: number;
  onDismiss: () => void;
  onSceneComplete?: () => void;
  musicEnabled?: boolean;
  onToggleMusic?: () => void;
  snowEnabled?: boolean;
  onToggleSnow?: () => void;
  onDisableAnimations?: () => void;
}

function BotanicalLeafSvg({ variant }: { variant: number }) {
  if (variant === 0) {
    return (
      <svg viewBox="0 0 40 40" fill="none" className="w-full h-full">
        <path
          d="M7 33C7 17 16 7 33 7C32 23 22 33 7 33Z"
          fill="currentColor"
        />
        <path
          d="M10 30C16 22 22 16 29 11"
          stroke="rgba(255,255,255,0.42)"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (variant === 1) {
    return (
      <svg viewBox="0 0 40 40" fill="none" className="w-full h-full">
        <path
          d="M20 4C11 11 9 23 20 36C31 23 29 11 20 4Z"
          fill="currentColor"
        />
        <path
          d="M20 8V32"
          stroke="rgba(255,255,255,0.4)"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 40 40" fill="none" className="w-full h-full">
      <path
        d="M5 24C12 10 26 8 35 16C28 29 15 32 5 24Z"
        fill="currentColor"
      />
      <path
        d="M9 22C16 18 24 16 31 17"
        stroke="rgba(255,255,255,0.38)"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Ultra-smooth, zero-lag Morning Dew & Drifting Leaves ambient idle layer.
 * Uses pure GPU-composited transforms and opacity — no WebGL or heavy canvas loops.
 */
export function ScreenIdleOverlay({
  visible,
  onDismiss,
  musicEnabled = true,
  onToggleMusic,
  snowEnabled = true,
  onToggleSnow,
  onDisableAnimations,
}: ScreenIdleOverlayProps) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [showBanner, setShowBanner] = useState(false);

  const leaves = useMemo(() => {
    const isSmall = typeof window !== 'undefined' && window.innerWidth < 640;
    const count = isSmall ? 10 : 18;
    const lightColors = ['#1E6B3B', '#2E7D4F', '#4A9666', '#134A28', '#5CA876'];
    const darkColors = ['#6EC990', '#8CE0AA', '#4DA870', '#A4E8BC', '#3C8A5A'];
    return Array.from({ length: count }, (_, i) => {
      const left = ((i * 29 + 7) % 96) + 2;
      const size = isSmall ? 18 + (i % 4) * 7 : 22 + (i % 5) * 8;
      const duration = 11 + (i % 6) * 2.2;
      const delay = -(i * 1.45);
      const sway = (i % 2 === 0 ? 1 : -1) * (24 + (i % 4) * 14);
      const opacity = isSmall ? 0.36 + (i % 3) * 0.1 : 0.32 + (i % 4) * 0.1;
      const rotStart = -28 + (i % 5) * 14;
      const rotMid = rotStart + (i % 2 === 0 ? 48 : -44);
      const rotEnd = rotStart + (i % 2 === 0 ? 14 : -18);
      return {
        id: i,
        left,
        size,
        duration,
        delay,
        sway,
        opacity,
        rotStart,
        rotMid,
        rotEnd,
        variant: i % 3,
        lightColor: lightColors[i % lightColors.length],
        darkColor: darkColors[i % darkColors.length],
      };
    });
  }, []);

  const droplets = useMemo(() => {
    const isSmall = typeof window !== 'undefined' && window.innerWidth < 640;
    const count = isSmall ? 10 : 16;
    return Array.from({ length: count }, (_, i) => ({
      id: i,
      left: ((i * 43 + 13) % 94) + 3,
      top: ((i * 31 + 19) % 86) + 7,
      size: 4 + (i % 4) * 2.5,
      duration: 5.5 + (i % 4) * 1.4,
      delay: -(i * 0.7),
      driftX: (i % 2 === 0 ? 1 : -1) * (8 + (i % 3) * 6),
    }));
  }, []);

  useEffect(() => {
    if (!visible) {
      setShowBanner(false);
      return;
    }
    setShowBanner(true);
    const hideTimer = window.setTimeout(() => {
      setShowBanner(false);
    }, 2600);
    return () => window.clearTimeout(hideTimer);
  }, [visible]);

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none overflow-hidden">
      {/* Gentle atmospheric tint so morning light rays & leaves pop softly */}
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none transition-opacity duration-700"
        style={{
          background: isDark
            ? 'radial-gradient(ellipse at 25% 15%, rgba(47,141,84,0.22) 0%, rgba(11,18,13,0.45) 55%, rgba(10,16,12,0.28) 100%)'
            : 'radial-gradient(ellipse at 22% 12%, rgba(190,235,204,0.34) 0%, rgba(246,248,245,0.24) 55%, rgba(246,248,245,0.08) 100%)',
        }}
      />

      {/* Subtle diagonal morning sunlight rays */}
      <div aria-hidden="true" className="fixed inset-0 pointer-events-none overflow-hidden">
        <div
          className="animate-dew-ray absolute -top-[25%] left-[6%] w-[26vw] min-w-[160px] h-[155vh]"
          style={{
            animationDuration: '9s',
            background: isDark
              ? 'linear-gradient(180deg, rgba(140,224,170,0.24) 0%, rgba(110,201,144,0.08) 50%, rgba(110,201,144,0) 100%)'
              : 'linear-gradient(180deg, rgba(255,255,244,0.72) 0%, rgba(162,218,179,0.24) 48%, rgba(162,218,179,0) 100%)',
          }}
        />
        <div
          className="animate-dew-ray absolute -top-[28%] left-[38%] w-[22vw] min-w-[130px] h-[160vh]"
          style={{
            animationDuration: '11.5s',
            animationDelay: '-3.5s',
            background: isDark
              ? 'linear-gradient(180deg, rgba(110,201,144,0.18) 0%, rgba(110,201,144,0.05) 55%, rgba(110,201,144,0) 100%)'
              : 'linear-gradient(180deg, rgba(255,255,248,0.62) 0%, rgba(140,206,162,0.18) 52%, rgba(140,206,162,0) 100%)',
          }}
        />
        <div
          className="animate-dew-ray absolute -top-[22%] left-[68%] w-[20vw] min-w-[120px] h-[150vh]"
          style={{
            animationDuration: '10.2s',
            animationDelay: '-6s',
            background: isDark
              ? 'linear-gradient(180deg, rgba(140,224,170,0.16) 0%, rgba(110,201,144,0.04) 55%, rgba(110,201,144,0) 100%)'
              : 'linear-gradient(180deg, rgba(255,255,242,0.52) 0%, rgba(162,218,179,0.16) 50%, rgba(162,218,179,0) 100%)',
          }}
        />
      </div>

      {/* Glistening morning dew droplets */}
      <div aria-hidden="true" className="fixed inset-0 pointer-events-none">
        {droplets.map((d) => (
          <span
            key={d.id}
            className="animate-dew-droplet absolute rounded-full"
            style={{
              left: `${d.left}%`,
              top: `${d.top}%`,
              width: `${d.size}px`,
              height: `${d.size}px`,
              animationDuration: `${d.duration}s`,
              animationDelay: `${d.delay}s`,
              ['--dew-x' as string]: `${d.driftX}px`,
              background: isDark
                ? 'radial-gradient(circle at 30% 30%, rgba(235,255,242,0.92), rgba(110,201,144,0.28) 70%, rgba(110,201,144,0) 100%)'
                : 'radial-gradient(circle at 30% 30%, rgba(255,255,255,0.95), rgba(46,125,79,0.25) 70%, rgba(46,125,79,0) 100%)',
              boxShadow: isDark
                ? '0 0 8px rgba(140,224,170,0.45)'
                : '0 0 6px rgba(46,125,79,0.22)',
            }}
          />
        ))}
      </div>

      {/* Gently drifting botanical leaves */}
      <div aria-hidden="true" className="fixed inset-0 pointer-events-none">
        {leaves.map((leaf) => (
          <span
            key={leaf.id}
            className="animate-dew-leaf absolute -top-12"
            style={{
              left: `${leaf.left}%`,
              width: `${leaf.size}px`,
              height: `${leaf.size}px`,
              color: isDark ? leaf.darkColor : leaf.lightColor,
              animationDuration: `${leaf.duration}s`,
              animationDelay: `${leaf.delay}s`,
              ['--leaf-sway' as string]: `${leaf.sway}px`,
              ['--leaf-opacity' as string]: String(leaf.opacity),
              ['--leaf-rot-start' as string]: `${leaf.rotStart}deg`,
              ['--leaf-rot-mid' as string]: `${leaf.rotMid}deg`,
              ['--leaf-rot-end' as string]: `${leaf.rotEnd}deg`,
            }}
          >
            <BotanicalLeafSvg variant={leaf.variant} />
          </span>
        ))}
      </div>

      {/* Thumb-friendly control dock: right above floating dock on mobile, top-right on desktop */}
      {(onToggleMusic || onToggleSnow || onDisableAnimations) && (
        <div
          data-idle-control="true"
          className="fixed bottom-[78px] left-1/2 -translate-x-1/2 md:translate-x-0 md:left-auto md:bottom-auto md:top-[76px] md:right-5 z-30 pointer-events-auto flex items-center gap-1.5 px-2 py-1.5 rounded-full bg-[#102E1C]/94 dark:bg-[#132118]/94 backdrop-blur-md border border-[#6EC990]/25 shadow-lg"
        >
          {onToggleSnow && (
            <button
              type="button"
              data-idle-control="true"
              aria-pressed={snowEnabled}
              aria-label={snowEnabled ? 'Turn snow off' : 'Turn snow on'}
              onClick={(e) => {
                e.stopPropagation();
                onToggleSnow();
              }}
              className={`inline-flex items-center gap-1 px-2.5 h-8 rounded-full text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                snowEnabled
                  ? 'bg-white/15 text-[#8CE0AA]'
                  : 'text-[#C7D9CC] hover:text-white'
              }`}
            >
              <Snowflake className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Snow</span>
            </button>
          )}

          {onToggleMusic && (
            <button
              type="button"
              data-idle-control="true"
              aria-pressed={musicEnabled}
              aria-label={musicEnabled ? 'Turn sound off' : 'Turn sound on'}
              onClick={(e) => {
                e.stopPropagation();
                onToggleMusic();
              }}
              className={`inline-flex items-center gap-1 px-2.5 h-8 rounded-full text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                musicEnabled
                  ? 'bg-white/15 text-[#8CE0AA]'
                  : 'text-[#C7D9CC] hover:text-white'
              }`}
            >
              {musicEnabled ? (
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>Sound</span>
            </button>
          )}

          {onDisableAnimations && (
            <button
              type="button"
              data-idle-control="true"
              aria-label="Turn animations off"
              onClick={(e) => {
                e.stopPropagation();
                onDisableAnimations();
              }}
              className="inline-flex items-center gap-1 px-2.5 h-8 rounded-full text-[11px] font-semibold text-white/90 hover:bg-white/15 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Leaf className="w-3.5 h-3.5 text-[#8CE0AA]" aria-hidden="true" />
              <span>Off</span>
            </button>
          )}
        </div>
      )}

      {/* Brief auto-hiding friendly prompt */}
      <div
        className={`fixed bottom-[132px] md:bottom-20 left-1/2 -translate-x-1/2 px-3 max-w-[94vw] transition-all duration-300 ${
          showBanner
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 translate-y-2 pointer-events-none'
        }`}
      >
        <button
          type="button"
          onClick={onDismiss}
          className={`px-3.5 py-1.5 rounded-full bg-[#122619]/92 text-[#F1F6F2] border border-[#6EC990]/30 text-[11px] font-medium shadow-md whitespace-nowrap cursor-pointer ${
            showBanner ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          Morning Dew · Tap to continue shopping
        </button>
      </div>
    </div>
  );
}
