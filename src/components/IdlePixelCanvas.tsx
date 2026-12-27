import { Snowflake, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTheme } from '../context/ThemeContext.tsx';
import { Idle3DStage } from './idle3d/Idle3DStage.tsx';

interface WinterSnowCanvasProps {
  enabled: boolean;
  intensify?: boolean;
}

/**
 * Zero-lag GPU-composited CSS snowfall overlay.
 * Renders crisp icy-white snow in dark mode and black snow in light mode.
 */
export function WinterSnowCanvas({ enabled, intensify = false }: WinterSnowCanvasProps) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const flakes = useMemo(() => {
    const isSmall = typeof window !== 'undefined' && window.innerWidth < 640;
    const count = isSmall ? 14 : 24;
    return Array.from({ length: count }, (_, i) => {
      const left = ((i * 37 + 11) % 98) + 1;
      const size = i % 5 === 0 ? 6 : i % 2 === 0 ? 4 : 3;
      const duration = 7 + (i % 6) * 1.6;
      const delay = -(i * 0.9);
      const drift = (i % 2 === 0 ? 1 : -1) * (10 + (i % 4) * 6);
      return { id: i, left, size, duration, delay, drift, crystal: i % 5 === 0 };
    });
  }, []);

  if (!enabled) return null;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[15] pointer-events-none overflow-hidden transition-opacity duration-500 ${
        intensify ? (isDark ? 'opacity-90' : 'opacity-85') : isDark ? 'opacity-50' : 'opacity-55'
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

const SEARCH_CHAPTER_LABELS = [
  'Magic Genie Cup',
  'Winter Skate Parade',
  'Harvest Hop Conga',
  'Starlight Picnic',
  'Trampoline Party',
  'Genie Rescue',
];

/**
 * Lightweight zero-WebGL ambient search-bar indicator when idle.
 * Keeps 100% of GPU budget dedicated to the single main 3D story stage (zero dual-context lag).
 */
export function SearchBarIdleAnimation({ visible, sceneIndex }: SearchBarIdleAnimationProps) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  if (!visible) return null;

  const label = SEARCH_CHAPTER_LABELS[sceneIndex % SEARCH_CHAPTER_LABELS.length];

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 pl-10 pr-24 rounded-full overflow-hidden flex items-center justify-center transition-colors duration-500 ${
        isDark ? 'bg-[#132018]/94' : 'bg-[#EFE9DC]/96'
      }`}
    >
      <span
        className={`flex items-center gap-1.5 text-xs font-medium tracking-wide truncate ${
          isDark ? 'text-[#E8C97E]' : 'text-[#1E4631]'
        }`}
      >
        <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">{label} — tap to search</span>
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

const SCENE_LABELS = [
  'Magic Genie Cup story',
  'Winter skate parade',
  'Harvest hop conga',
  'Starlight basket picnic',
  'Veggie trampoline party',
  'Monster vs Genie rescue',
];

/**
 * Single persistent photorealistic 3D WebGL idle stage playing all 6 story chapters seamlessly.
 * Uses ONE stable wrapper element so changing chapters NEVER unmounts or recreates the WebGL context.
 */
export function ScreenIdleOverlay({
  visible,
  sceneIndex,
  onDismiss,
  onSceneComplete,
  musicEnabled = true,
  onToggleMusic,
  snowEnabled = true,
  onToggleSnow,
  onDisableAnimations,
}: ScreenIdleOverlayProps) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [showBanner, setShowBanner] = useState(false);

  const mode = sceneIndex % 6;
  const isCenterStage = mode === 0 || mode === 3 || mode === 4 || mode === 5;

  // Show the notice strictly when idle mode first begins (not on every chapter advance)
  useEffect(() => {
    if (!visible) {
      setShowBanner(false);
      return;
    }
    setShowBanner(true);
    const hideTimer = window.setTimeout(() => {
      setShowBanner(false);
    }, 2400);
    return () => window.clearTimeout(hideTimer);
  }, [visible]);

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none">
      {/* Subtle theatrical radial vignette so hero text never fights with the 3D story */}
      <div
        aria-hidden="true"
        className={`fixed inset-0 pointer-events-none transition-opacity duration-500 ${
          isCenterStage ? 'opacity-100' : 'opacity-45'
        }`}
        style={{
          background: isDark
            ? 'radial-gradient(ellipse at center, rgba(10,16,12,0.72) 0%, rgba(10,16,12,0.34) 48%, rgba(10,16,12,0) 78%)'
            : 'radial-gradient(ellipse at center, rgba(246,242,233,0.78) 0%, rgba(246,242,233,0.38) 48%, rgba(246,242,233,0) 78%)',
        }}
      />

      {/* Stable single DOM path prevents WebGL context destruction between chapters */}
      <div
        aria-hidden="true"
        className={`fixed left-0 right-0 pointer-events-none flex justify-center transition-all duration-500 ${
          isCenterStage ? 'inset-y-0 items-center p-2' : 'bottom-0 items-end'
        }`}
      >
        <Idle3DStage
          visible={visible}
          sceneIndex={sceneIndex}
          isDark={isDark}
          onSceneComplete={onSceneComplete}
          className={
            isCenterStage
              ? 'w-[92vw] max-w-[520px] h-[255px] sm:h-[305px] pointer-events-none'
              : 'w-full max-w-[880px] h-[180px] pointer-events-none'
          }
        />
      </div>

      {/* Always-accessible floating controls while 3D idle animations play */}
      {(onToggleMusic || onToggleSnow || onDisableAnimations) && (
        <div
          data-idle-control="true"
          className="fixed top-[68px] right-3 sm:top-[76px] sm:right-5 z-30 pointer-events-auto flex items-center gap-1.5"
        >
          {onToggleSnow && (
            <button
              type="button"
              data-idle-control="true"
              aria-pressed={snowEnabled}
              aria-label={snowEnabled ? 'Turn background snow off' : 'Turn background snow on'}
              onClick={(e) => {
                e.stopPropagation();
                onToggleSnow();
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-semibold shadow-lg border transition-colors cursor-pointer ${
                snowEnabled
                  ? isDark
                    ? 'bg-[#121A14]/95 text-[#7DD3FC] border-[#7DD3FC]/40 hover:bg-[#1B271E]'
                    : 'bg-[#1E4631]/95 text-[#F6F2E9] border-[#E8C97E]/40 hover:bg-[#26573D]'
                  : 'bg-[#1A201C]/95 text-[#E5E7EB] border-white/20 hover:bg-[#28312B]'
              }`}
            >
              <Snowflake className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{snowEnabled ? 'Snow On' : 'Snow Off'}</span>
            </button>
          )}

          {onToggleMusic && (
            <button
              type="button"
              data-idle-control="true"
              aria-pressed={musicEnabled}
              aria-label={musicEnabled ? 'Turn animation sound off' : 'Turn animation sound on'}
              onClick={(e) => {
                e.stopPropagation();
                onToggleMusic();
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold shadow-lg border transition-colors cursor-pointer ${
                musicEnabled
                  ? 'bg-[#121A14]/95 text-[#74B88B] border-[#74B88B]/45 hover:bg-[#1B271E]'
                  : 'bg-[#1A201C]/95 text-[#E5E7EB] border-white/20 hover:bg-[#28312B]'
              }`}
            >
              {musicEnabled ? (
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{musicEnabled ? 'Sound On' : 'Sound Off'}</span>
            </button>
          )}

          {onDisableAnimations && (
            <button
              type="button"
              data-idle-control="true"
              aria-label="Turn 3D animations off"
              title="Turn off 3D animations"
              onClick={(e) => {
                e.stopPropagation();
                onDisableAnimations();
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-semibold shadow-lg border bg-[#1A201C]/95 text-[#E5E7EB] border-white/20 hover:bg-[#28312B] transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#E8C97E]" aria-hidden="true" />
              <span>Off</span>
            </button>
          )}
        </div>
      )}

      {/* Clean single-line idle notice, auto-hides after 2.4s */}
      <div
        className={`fixed bottom-24 sm:bottom-20 left-1/2 -translate-x-1/2 px-2 max-w-[96vw] transition-all duration-300 ${
          showBanner
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 translate-y-2 pointer-events-none'
        }`}
      >
        <button
          type="button"
          onClick={onDismiss}
          title={SCENE_LABELS[mode]}
          className={`px-3.5 py-1.5 rounded-full bg-[#121A14]/95 text-[#F6F2E9] border border-[#E8C97E]/35 text-[10.5px] sm:text-xs font-medium shadow-md whitespace-nowrap max-w-full cursor-pointer ${
            showBanner ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          Idle mode active - move or tap to continue shopping
        </button>
      </div>
    </div>
  );
}
