import { useEffect, useMemo, useRef, useState } from 'react';
import { useTheme } from '../context/ThemeContext.tsx';

type VeggieKind = 'tomato' | 'carrot' | 'brinjal' | 'leaf';

interface TrailPoint {
  x: number;
  y: number;
}

interface VeggieSkater {
  kind: VeggieKind;
  baseY: number;
  ampY: number;
  freq: number;
  phase: number;
  speed: number;
  dir: 1 | -1;
  x: number;
  y: number;
  scarfColor: string;
  trail: TrailPoint[];
}

function fillRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
  ctx.fill();
}

function drawCuteVeggie(
  ctx: CanvasRenderingContext2D,
  kind: VeggieKind,
  cx: number,
  cy: number,
  scale: number,
  facing: 1 | -1,
  time: number,
  scarfColor: string,
  isMoving: boolean,
) {
  ctx.save();
  ctx.translate(cx | 0, cy | 0);

  const bounce = isMoving
    ? Math.abs(Math.sin(time * 8)) * 3 * scale
    : Math.sin(time * 3.2) * 1 * scale;

  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(0, 1.5 * scale, 8.5 * scale, 2 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(0, -bounce);
  ctx.scale(facing * scale, scale);

  const legSwing = isMoving ? Math.sin(time * 10) * 3.2 : 0;
  ctx.lineCap = 'round';
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#3B2820';

  // Legs
  ctx.beginPath();
  ctx.moveTo(-2.8, -5.5);
  ctx.lineTo(-3.4 - legSwing, -0.5);
  ctx.moveTo(2.8, -5.5);
  ctx.lineTo(3.4 + legSwing, -0.5);
  ctx.stroke();

  // Shoes
  ctx.fillStyle = '#292524';
  ctx.beginPath();
  ctx.ellipse(-3.6 - legSwing, -0.2, 2.1, 1.1, 0, 0, Math.PI * 2);
  ctx.ellipse(3.6 + legSwing, -0.2, 2.1, 1.1, 0, 0, Math.PI * 2);
  ctx.fill();

  // Arms
  const armWave = Math.sin(time * 7.5) * 2.6;
  ctx.strokeStyle = '#3B2820';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-6.8, -11.5);
  ctx.lineTo(-10.2, -13.2 + armWave * 0.6);
  ctx.moveTo(6.8, -11.5);
  ctx.lineTo(10.5, -14.2 - armWave * 0.8);
  ctx.stroke();

  // Mittens
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(-10.4, -13.3 + armWave * 0.6, 1.6, 0, Math.PI * 2);
  ctx.arc(10.7, -14.3 - armWave * 0.8, 1.6, 0, Math.PI * 2);
  ctx.fill();

  // Flowing scarf tail
  const scarfWave = Math.sin(time * 9) * 2;
  ctx.strokeStyle = scarfColor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-5, -8.5);
  ctx.quadraticCurveTo(-11, -9 + scarfWave * 0.5, -14.5, -7 + scarfWave);
  ctx.stroke();

  let faceY = -12.5;
  if (kind === 'tomato') {
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.ellipse(0, -12, 8.5, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#16A34A';
    ctx.beginPath();
    ctx.moveTo(0, -18.5);
    ctx.lineTo(-4.6, -20.8);
    ctx.lineTo(-2.1, -18);
    ctx.lineTo(0, -22);
    ctx.lineTo(2.3, -18);
    ctx.lineTo(4.8, -20.6);
    ctx.closePath();
    ctx.fill();
    faceY = -12;
  } else if (kind === 'carrot') {
    ctx.fillStyle = '#22C55E';
    ctx.beginPath();
    ctx.ellipse(-2.4, -23.5, 2.2, 4.3, -0.35, 0, Math.PI * 2);
    ctx.ellipse(0, -24.2, 2.1, 4.8, 0, 0, Math.PI * 2);
    ctx.ellipse(2.5, -23.4, 2.2, 4.2, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.moveTo(-6.6, -19.5);
    ctx.quadraticCurveTo(0, -21.8, 6.6, -19.5);
    ctx.quadraticCurveTo(6.4, -10.5, 2.5, -5.2);
    ctx.quadraticCurveTo(0, -3.6, -2.5, -5.2);
    ctx.quadraticCurveTo(-6.4, -10.5, -6.6, -19.5);
    ctx.closePath();
    ctx.fill();
    faceY = -13.5;
  } else if (kind === 'brinjal') {
    ctx.fillStyle = '#7E22CE';
    ctx.beginPath();
    ctx.moveTo(-5, -19);
    ctx.bezierCurveTo(-8.5, -14, -9, -6.5, -4, -5);
    ctx.quadraticCurveTo(0, -3.8, 4, -5);
    ctx.bezierCurveTo(9, -6.5, 8.5, -14, 5, -19);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#15803D';
    ctx.beginPath();
    ctx.moveTo(-5.5, -17.8);
    ctx.quadraticCurveTo(0, -22, 5.5, -17.8);
    ctx.lineTo(0, -18.2);
    ctx.closePath();
    ctx.fill();
    faceY = -11.5;
  } else {
    ctx.fillStyle = '#16A34A';
    ctx.beginPath();
    ctx.moveTo(0, -23);
    ctx.bezierCurveTo(8, -20, 9.2, -11, 5.2, -6);
    ctx.quadraticCurveTo(0, -3.6, -5.2, -6);
    ctx.bezierCurveTo(-9.2, -11, -8, -20, 0, -23);
    ctx.closePath();
    ctx.fill();
    faceY = -12.6;
  }

  // Scarf wrap
  ctx.fillStyle = scarfColor;
  fillRoundedRect(ctx, -6.6, -8.8, 13.2, 2.7, 1.3);

  // Cute blinking eyes
  const isBlinking = Math.sin(time * 1.3 + (kind === 'carrot' ? 2 : 0)) > 0.96;
  if (isBlinking) {
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-3.6, faceY - 0.5);
    ctx.lineTo(-1.4, faceY - 0.5);
    ctx.moveTo(1.8, faceY - 0.5);
    ctx.lineTo(4, faceY - 0.5);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(-2.5, faceY - 0.8, 1.4, 0, Math.PI * 2);
    ctx.arc(2.9, faceY - 0.8, 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-2.9, faceY - 1.3, 0.5, 0, Math.PI * 2);
    ctx.arc(2.5, faceY - 1.3, 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Rosy cheeks
  ctx.fillStyle = 'rgba(255, 228, 230, 0.65)';
  ctx.beginPath();
  ctx.arc(-4.8, faceY + 1, 1.15, 0, Math.PI * 2);
  ctx.arc(5.1, faceY + 1, 1.15, 0, Math.PI * 2);
  ctx.fill();

  // Happy mouth
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0.2, faceY + 0.6, 2.1, 0.2, Math.PI - 0.2);
  ctx.stroke();

  ctx.restore();
}

function drawHarvestBasket(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number) {
  ctx.save();
  ctx.translate(x | 0, y | 0);
  ctx.scale(scale, scale);

  ctx.strokeStyle = '#92400E';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, -10, 9.5, Math.PI, 0);
  ctx.stroke();

  ctx.fillStyle = '#D97706';
  ctx.beginPath();
  ctx.moveTo(-12, -9);
  ctx.lineTo(12, -9);
  ctx.lineTo(9, 0);
  ctx.lineTo(-9, 0);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#B45309';
  fillRoundedRect(ctx, -13, -11, 26, 3.2, 1.6);
  ctx.restore();
}

function drawSingleTrail(ctx: CanvasRenderingContext2D, trail: TrailPoint[], color: string) {
  if (trail.length < 2) return;
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.moveTo(trail[0].x, trail[0].y);
  for (let i = 1; i < trail.length; i += 1) {
    ctx.lineTo(trail[i].x, trail[i].y);
  }
  ctx.stroke();
}

const VEGGIE_CREW: { kind: VeggieKind; scarf: string }[] = [
  { kind: 'tomato', scarf: '#FCD34D' },
  { kind: 'carrot', scarf: '#38BDF8' },
  { kind: 'brinjal', scarf: '#F472B6' },
  { kind: 'leaf', scarf: '#FB7185' },
];

interface WinterSnowCanvasProps {
  enabled: boolean;
  intensify?: boolean;
}

/**
 * Zero-lag GPU-composited CSS snowfall overlay.
 * Uses pure CSS transform3d animations — zero JS per frame and zero canvas redraw cost on phones/tablets.
 */
export function WinterSnowCanvas({ enabled, intensify = false }: WinterSnowCanvasProps) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const flakes = useMemo(() => {
    const isSmall = typeof window !== 'undefined' && window.innerWidth < 640;
    const count = isSmall ? 14 : 22;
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
        intensify ? 'opacity-90' : isDark ? 'opacity-50' : 'opacity-40'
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
                isDark ? 'text-sky-100/80' : 'text-sky-500/65'
              }`}
            >
              ❄
            </span>
          ) : (
            <span
              className={`block w-full h-full rounded-full ${
                isDark ? 'bg-sky-50/75' : 'bg-sky-400/55'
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
}

/**
 * Lightweight 30fps dpr=1 cute vegetable idle animation inside the search bar.
 * Completely unmounted when not idle (0 CPU / 0 memory while shopping).
 */
export function SearchBarIdleAnimation({ visible }: SearchBarIdleAnimationProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { theme } = useTheme();

  useEffect(() => {
    if (!visible) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;
    let skaters: VeggieSkater[] = [];

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      width = Math.round(rect.width);
      height = Math.round(rect.height);
      // Use dpr=1 for ultra-fast rendering on mobile/tablet GPUs
      canvas.width = width;
      canvas.height = height;

      skaters = VEGGIE_CREW.slice(0, 3).map((v, i) => ({
        kind: v.kind,
        baseY: height * (0.85 - (i % 2) * 0.06),
        ampY: 2.2,
        freq: 2 + i * 0.3,
        phase: i * 1.8,
        speed: 44 + i * 10,
        dir: i % 2 === 0 ? 1 : -1,
        x: (width / 3) * i + 26,
        y: height * 0.84,
        scarfColor: v.scarf,
        trail: [],
      }));
    };

    resize();
    let lastTs = performance.now();
    let elapsed = 0;
    const FRAME_MS = 33; // Smooth ~30fps cap for cool battery & zero lag

    const frame = (ts: number) => {
      rafId = requestAnimationFrame(frame);
      if (document.hidden) return;
      const diff = ts - lastTs;
      if (diff < FRAME_MS) return;
      const dt = Math.min(0.06, diff / 1000);
      lastTs = ts;
      elapsed += dt;

      if (!width || !height) return;
      const isDark = theme === 'dark';

      ctx.clearRect(0, 0, width, height);

      // Flat fast frosted tint (no expensive per-frame gradients)
      ctx.fillStyle = isDark ? 'rgba(13, 40, 52, 0.88)' : 'rgba(224, 244, 252, 0.90)';
      ctx.fillRect(0, 0, width, height);

      ctx.fillStyle = isDark ? 'rgba(224, 242, 254, 0.22)' : 'rgba(255, 255, 255, 0.9)';
      ctx.fillRect(0, height - 5, width, 5);

      const loopT = elapsed % 12;
      if (loopT < 4.5) {
        const basketX = Math.max(52, Math.min(82, width * 0.18));
        const groundY = height - 4;
        drawCuteVeggie(ctx, 'tomato', basketX + 26, groundY, 0.9, 1, elapsed, '#FCD34D', false);
        drawCuteVeggie(ctx, 'carrot', basketX - 24, groundY, 0.86, 1, elapsed + 1, '#38BDF8', false);
        drawHarvestBasket(ctx, basketX, groundY, 0.92);
      } else {
        ctx.lineWidth = 1.4;
        const trailColor = isDark ? 'rgba(224, 242, 254, 0.48)' : 'rgba(12, 131, 31, 0.28)';
        for (const sk of skaters) {
          sk.x += sk.dir * sk.speed * dt;
          if (sk.dir === 1 && sk.x > width + 24) {
            sk.x = -24;
            sk.trail = [];
          } else if (sk.dir === -1 && sk.x < -24) {
            sk.x = width + 24;
            sk.trail = [];
          }
          sk.y = sk.baseY + Math.sin(elapsed * sk.freq + sk.phase) * sk.ampY;
          sk.trail.push({ x: sk.x, y: sk.y });
          if (sk.trail.length > 18) sk.trail.shift();

          drawSingleTrail(ctx, sk.trail, trailColor);
          drawCuteVeggie(ctx, sk.kind, sk.x, sk.y, 0.92, sk.dir, elapsed + sk.phase, sk.scarfColor, true);
        }
      }
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [visible, theme]);

  if (!visible) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full rounded-lg"
    />
  );
}

interface ScreenIdleOverlayProps {
  visible: boolean;
  onDismiss: () => void;
}

/**
 * Lightweight 30fps dpr=1 full-screen idle cute vegetable parade overlay.
 * Completely unmounted when not idle so phones/tablets stay 100% lag-free.
 * Notice pill automatically hides after 2.4 seconds.
 */
export function ScreenIdleOverlay({ visible, onDismiss }: ScreenIdleOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { theme } = useTheme();
  const [showBanner, setShowBanner] = useState(false);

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

  useEffect(() => {
    if (!visible) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;
    let skaters: VeggieSkater[] = [];

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      // Only allocate a compact bottom strip canvas height (140px) instead of full 2400px screen!
      // Saves >90% GPU memory and fill rate on phones & tablets!
      canvas.width = width;
      canvas.height = 140;

      const count = width < 640 ? 3 : 4;
      skaters = VEGGIE_CREW.slice(0, count).map((v, i) => ({
        kind: v.kind,
        baseY: 112 + (i % 2 === 0 ? -6 : 10),
        ampY: 5,
        freq: 1.5 + i * 0.3,
        phase: i * 1.9,
        speed: 58 + i * 12,
        dir: i % 2 === 0 ? 1 : -1,
        x: (width / count) * i + 40,
        y: 112,
        scarfColor: v.scarf,
        trail: [],
      }));
    };

    resize();
    window.addEventListener('resize', resize);

    let lastTs = performance.now();
    let elapsed = 0;
    const FRAME_MS = 33; // ~30fps cap for silky zero-lag performance

    const frame = (ts: number) => {
      rafId = requestAnimationFrame(frame);
      if (document.hidden) return;
      const diff = ts - lastTs;
      if (diff < FRAME_MS) return;
      const dt = Math.min(0.06, diff / 1000);
      lastTs = ts;
      elapsed += dt;

      const isDark = theme === 'dark';
      ctx.clearRect(0, 0, width, 140);

      // Gentle basket on bottom-left
      drawHarvestBasket(ctx, 48, 122, 1.05);

      ctx.lineWidth = 2;
      const trailColor = isDark ? 'rgba(224, 242, 254, 0.45)' : 'rgba(14, 116, 144, 0.28)';

      for (const sk of skaters) {
        sk.x += sk.dir * sk.speed * dt;
        if (sk.dir === 1 && sk.x > width + 40) {
          sk.x = -40;
          sk.trail = [];
        } else if (sk.dir === -1 && sk.x < -40) {
          sk.x = width + 40;
          sk.trail = [];
        }
        sk.y = sk.baseY + Math.sin(elapsed * sk.freq + sk.phase) * sk.ampY;
        sk.trail.push({ x: sk.x, y: sk.y });
        if (sk.trail.length > 26) sk.trail.shift();

        drawSingleTrail(ctx, sk.trail, trailColor);
        drawCuteVeggie(
          ctx,
          sk.kind,
          sk.x,
          sk.y,
          width < 640 ? 1.15 : 1.38,
          sk.dir,
          elapsed + sk.phase,
          sk.scarfColor,
          true,
        );
      }
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [visible, theme]);

  if (!visible) return null;

  return (
    <div aria-hidden="true" className="fixed inset-0 z-20 pointer-events-none">
      {/* Compact bottom-edge canvas only (140px tall) — 90% less GPU work than full-screen canvas */}
      <canvas
        ref={canvasRef}
        className="fixed bottom-0 left-0 right-0 w-full h-[140px] pointer-events-none"
      />

      {/* Clean solid notice pill (no expensive backdrop-blur), auto-hides after 2.4s */}
      <div
        className={`fixed bottom-32 sm:bottom-28 left-1/2 -translate-x-1/2 px-2 max-w-[96vw] transition-all duration-300 ${
          showBanner
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 translate-y-2 pointer-events-none'
        }`}
      >
        <button
          type="button"
          onClick={onDismiss}
          className={`px-3.5 py-1.5 rounded-full bg-[#0F2736]/95 text-[#F0F9FF] border border-[#7DD3FC]/35 text-[10.5px] sm:text-xs font-medium shadow-md whitespace-nowrap max-w-full cursor-pointer ${
            showBanner ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          Idle mode active - move or tap to continue shopping
        </button>
      </div>
    </div>
  );
}
