import { Leaf, Music2, Snowflake, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTheme } from '../context/ThemeContext.tsx';
import { getIdleTrackName } from '../lib/idleMusic.ts';

interface WinterSnowCanvasProps {
  enabled: boolean;
  intensify?: boolean;
}

/**
 * Zero-lag GPU-composited CSS snowfall overlay.
 * Renders crisp icy-white snow in dark mode and subtle black snow in light/calm modes.
 */
export function WinterSnowCanvas({ enabled, intensify = false }: WinterSnowCanvasProps) {
  const { theme } = useTheme();
  const isDark = theme === 'dark' || theme === 'calm';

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
        intensify ? (isDark ? 'opacity-55' : 'opacity-45') : isDark ? 'opacity-38' : 'opacity-42'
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
                isDark ? 'text-sky-100/85' : 'text-black/75'
              }`}
            >
              ❄
            </span>
          ) : (
            <span
              className={`block w-full h-full rounded-full ${
                isDark ? 'bg-sky-50/80' : 'bg-black/70'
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
  'Sunlit garden breeze',
  'Picked before sunrise',
  'Evening delivery 5–9 PM',
  'Direct from local Vizag farms',
  'Tap anywhere to search',
];

export function SearchBarIdleAnimation({ visible, sceneIndex }: SearchBarIdleAnimationProps) {
  const { theme } = useTheme();
  const isDark = theme === 'dark' || theme === 'calm';

  if (!visible) return null;

  const label = SEARCH_DEW_LABELS[sceneIndex % SEARCH_DEW_LABELS.length];

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 pl-11 pr-4 rounded-2xl overflow-hidden flex items-center transition-colors duration-500 ${
        isDark ? 'bg-[#17261C]/96' : 'bg-[#E3EFE4]/98'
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

interface LeafParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  depth: number;
  angle: number;
  spin: number;
  flutterPhase: number;
  flutterFreq: number;
  pitchPhase: number;
  pitchFreq: number;
  rollPhase: number;
  rollFreq: number;
  swayAmp: number;
  species: 0 | 1 | 2; // 0 = serrated mint/pudina, 1 = curved curry leaf, 2 = organic basil/tulsi
  hue: number;
  sat: number;
  light: number;
  tipHueShift: number;
  hasDew: boolean;
  dewOffsetX: number;
  dewOffsetY: number;
}

interface DappledLightPatch {
  xFrac: number;
  yFrac: number;
  rxFrac: number;
  ryFrac: number;
  phase: number;
  speed: number;
  driftX: number;
  driftY: number;
  strength: number;
}

interface PollenMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  phase: number;
  speed: number;
  depth: number;
}

// Broad, soft canopy light patches (replaces harsh narrow "torch light" cones!)
const CANOPY_PATCHES: DappledLightPatch[] = [
  { xFrac: 0.16, yFrac: 0.14, rxFrac: 0.34, ryFrac: 0.28, phase: 0.4, speed: 0.2, driftX: 0.04, driftY: 0.02, strength: 0.9 },
  { xFrac: 0.56, yFrac: 0.09, rxFrac: 0.36, ryFrac: 0.26, phase: 1.9, speed: 0.16, driftX: 0.05, driftY: 0.025, strength: 0.72 },
  { xFrac: 0.86, yFrac: 0.26, rxFrac: 0.28, ryFrac: 0.3, phase: 3.1, speed: 0.22, driftX: 0.035, driftY: 0.03, strength: 0.6 },
  { xFrac: 0.34, yFrac: 0.52, rxFrac: 0.32, ryFrac: 0.26, phase: 4.5, speed: 0.18, driftX: 0.045, driftY: 0.02, strength: 0.52 },
  { xFrac: 0.74, yFrac: 0.66, rxFrac: 0.3, ryFrac: 0.25, phase: 5.6, speed: 0.21, driftX: 0.03, driftY: 0.025, strength: 0.45 },
];

/**
 * Evaluates gentle ambient dappled sunlight [0..1] at (x, y) — soft natural outdoor glow,
 * never a sharp spotlight cone.
 */
function sampleDappledLight(x: number, y: number, w: number, h: number, t: number): number {
  let sum = 0;
  for (let i = 0; i < CANOPY_PATCHES.length; i++) {
    const p = CANOPY_PATCHES[i];
    const cx = (p.xFrac + Math.sin(t * p.speed + p.phase) * p.driftX) * w;
    const cy = (p.yFrac + Math.cos(t * p.speed * 0.85 + p.phase) * p.driftY) * h;
    const rx = p.rxFrac * w;
    const ry = p.ryFrac * h;
    const dx = (x - cx) / rx;
    const dy = (y - cy) / ry;
    const distSq = dx * dx + dy * dy;
    if (distSq < 1) {
      const f = 1 - distSq;
      sum += f * f * p.strength;
    }
  }
  return Math.min(1, sum * 0.85);
}

/**
 * Realistic botanical leaf contour paths (gentle serrated mint, slender curry leaf, organic basil).
 */
function traceRealisticLeaf(ctx: CanvasRenderingContext2D, s: number, species: 0 | 1 | 2) {
  ctx.beginPath();
  if (species === 0) {
    // Realistic mint/pudina leaf with soft scalloped serrations
    ctx.moveTo(0, s * 0.48);
    ctx.quadraticCurveTo(-s * 0.24, s * 0.42, -s * 0.3, s * 0.27);
    ctx.quadraticCurveTo(-s * 0.42, s * 0.2, -s * 0.38, s * 0.06);
    ctx.quadraticCurveTo(-s * 0.45, -s * 0.06, -s * 0.34, -s * 0.18);
    ctx.quadraticCurveTo(-s * 0.34, -s * 0.32, -s * 0.18, -s * 0.4);
    ctx.quadraticCurveTo(-s * 0.1, -s * 0.5, 0, -s * 0.56);
    ctx.quadraticCurveTo(s * 0.1, -s * 0.49, s * 0.19, -s * 0.38);
    ctx.quadraticCurveTo(s * 0.35, -s * 0.3, s * 0.34, -s * 0.15);
    ctx.quadraticCurveTo(s * 0.44, -s * 0.03, s * 0.37, s * 0.09);
    ctx.quadraticCurveTo(s * 0.41, s * 0.22, s * 0.28, s * 0.29);
    ctx.quadraticCurveTo(s * 0.22, s * 0.43, 0, s * 0.48);
  } else if (species === 1) {
    // Asymmetric natural curved curry / neem leaf
    ctx.moveTo(0, s * 0.54);
    ctx.bezierCurveTo(-s * 0.22, s * 0.34, -s * 0.3, s * 0.02, -s * 0.22, -s * 0.28);
    ctx.quadraticCurveTo(-s * 0.12, -s * 0.48, s * 0.06, -s * 0.6);
    ctx.quadraticCurveTo(s * 0.24, -s * 0.36, s * 0.29, -s * 0.08);
    ctx.bezierCurveTo(s * 0.33, s * 0.22, s * 0.18, s * 0.42, 0, s * 0.54);
  } else {
    // Gently cupped organic basil / garden leaf
    ctx.moveTo(0, s * 0.46);
    ctx.bezierCurveTo(-s * 0.38, s * 0.34, -s * 0.48, -s * 0.04, -s * 0.28, -s * 0.34);
    ctx.quadraticCurveTo(-s * 0.14, -s * 0.49, 0, -s * 0.54);
    ctx.quadraticCurveTo(s * 0.16, -s * 0.48, s * 0.3, -s * 0.3);
    ctx.bezierCurveTo(s * 0.48, -s * 0.02, s * 0.38, s * 0.32, 0, s * 0.46);
  }
  ctx.closePath();
}

/**
 * Renders one photorealistic botanical leaf with:
 * - Natural curved petiole stem
 * - Rich cupped chlorophyll gradient + warm sun-kissed tip
 * - Distinct upper glossy face vs cooler matte underside when flipping in 3D
 * - Slightly asymmetric organic midrib & alternate lateral veins
 * - Subtle edge translucency & optional crystal dew bead
 */
function drawRealisticLeaf(
  ctx: CanvasRenderingContext2D,
  leaf: LeafParticle,
  lightLevel: number,
  isDark: boolean,
) {
  const pitchCos = Math.cos(leaf.pitchPhase);
  const rollCos = Math.cos(leaf.rollPhase);
  const isUnderside = pitchCos < 0;

  const scaleX = Math.max(0.15, Math.abs(rollCos)) * (0.9 + 0.1 * Math.sin(leaf.flutterPhase));
  const scaleY = Math.max(0.2, Math.abs(pitchCos));

  const s = leaf.size;
  const alpha = Math.min(0.95, 0.5 + leaf.depth * 0.44);

  const lAdjust = (isUnderside ? -4 : 2) + lightLevel * (isDark ? 14 : 11);
  const sat = Math.max(22, leaf.sat + (isUnderside ? -18 : 4) + lightLevel * 6);
  const baseL = Math.max(15, Math.min(72, leaf.light + lAdjust));
  const darkL = Math.max(9, baseL - 13);
  const tipL = Math.min(82, baseL + 12 + lightLevel * 6);

  ctx.save();
  ctx.translate(leaf.x, leaf.y);

  // Soft natural drop shadow (offset downward-right as if lit gently from upper-left sky)
  if (leaf.depth > 0.55) {
    ctx.save();
    ctx.translate(4 + leaf.depth * 7, 8 + leaf.depth * 9);
    ctx.rotate(leaf.angle);
    ctx.scale(scaleX * 0.94, scaleY * 0.94);
    ctx.fillStyle = isDark ? 'rgba(0,0,0,0.24)' : 'rgba(18,44,24,0.11)';
    traceRealisticLeaf(ctx, s, leaf.species);
    ctx.fill();
    ctx.restore();
  }

  ctx.rotate(leaf.angle);
  ctx.scale(scaleX, scaleY);
  ctx.globalAlpha = alpha;

  // Curved natural petiole stem
  ctx.beginPath();
  ctx.moveTo(0, s * 0.46);
  ctx.quadraticCurveTo(s * 0.04, s * 0.63, s * 0.11, s * 0.74);
  ctx.strokeStyle = `hsl(${leaf.hue - 10}, ${Math.max(18, sat - 12)}%, ${Math.max(12, darkL - 4)}%)`;
  ctx.lineWidth = Math.max(0.85, s * 0.042);
  ctx.lineCap = 'round';
  ctx.stroke();

  // Clip interior for realistic multi-tone chlorophyll & cupping shading
  traceRealisticLeaf(ctx, s, leaf.species);
  ctx.save();
  ctx.clip();

  // Base longitudinal leaf gradient (darker base -> lush mid -> slightly sun-warmed tip)
  const mainGrad = ctx.createLinearGradient(0, s * 0.48, 0, -s * 0.56);
  mainGrad.addColorStop(0, `hsl(${leaf.hue - 5}, ${Math.max(20, sat - 4)}%, ${darkL}%)`);
  mainGrad.addColorStop(0.55, `hsl(${leaf.hue}, ${sat}%, ${baseL}%)`);
  mainGrad.addColorStop(1, `hsl(${leaf.hue + leaf.tipHueShift}, ${Math.min(72, sat + 4)}%, ${tipL}%)`);
  ctx.fillStyle = mainGrad;
  ctx.fillRect(-s, -s, s * 2, s * 2);

  // Realistic cupped half-blade shading (one side faces sky, opposite slightly shaded)
  const sideGrad = ctx.createLinearGradient(-s * 0.45, 0, s * 0.45, 0);
  if (isUnderside) {
    sideGrad.addColorStop(0, 'rgba(218, 232, 214, 0.24)');
    sideGrad.addColorStop(0.49, 'rgba(22, 48, 28, 0.08)');
    sideGrad.addColorStop(1, 'rgba(20, 44, 24, 0.2)');
  } else {
    sideGrad.addColorStop(0, `rgba(252, 250, 224, ${0.14 + lightLevel * 0.16})`);
    sideGrad.addColorStop(0.46, 'rgba(255, 255, 255, 0)');
    sideGrad.addColorStop(0.52, 'rgba(10, 34, 18, 0.14)');
    sideGrad.addColorStop(1, 'rgba(12, 38, 20, 0.24)');
  }
  ctx.fillStyle = sideGrad;
  ctx.fillRect(-s, -s, s * 2, s * 2);

  // Soft organic chlorophyll mottling patch for real botanical texture
  const mottleGrad = ctx.createRadialGradient(-s * 0.14, -s * 0.12, 1, -s * 0.14, -s * 0.12, s * 0.36);
  mottleGrad.addColorStop(0, `hsla(${leaf.hue - 12}, 52%, ${Math.min(84, tipL + 8)}%, ${0.14 + lightLevel * 0.14})`);
  mottleGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = mottleGrad;
  ctx.fillRect(-s, -s, s * 2, s * 2);

  // Asymmetric curved central midrib
  const tipX = leaf.species === 1 ? s * 0.06 : 0;
  ctx.beginPath();
  ctx.moveTo(0, s * 0.48);
  ctx.quadraticCurveTo(s * 0.035, 0, tipX, -s * 0.54);
  ctx.strokeStyle = isUnderside
    ? `hsla(${leaf.hue - 6}, ${Math.max(18, sat - 12)}%, ${Math.min(86, baseL + 22)}%, 0.62)`
    : `hsla(${leaf.hue - 10}, ${Math.max(24, sat - 4)}%, ${Math.min(86, baseL + 16)}%, 0.46)`;
  ctx.lineWidth = Math.max(0.7, s * 0.032);
  ctx.lineCap = 'round';
  ctx.stroke();

  // Alternate offset lateral veins (much more realistic than symmetrical robot lines)
  const veins = leaf.species === 1 ? 6 : 5;
  ctx.lineWidth = Math.max(0.45, s * 0.015);
  ctx.strokeStyle = isUnderside
    ? `hsla(${leaf.hue - 4}, ${Math.max(18, sat - 10)}%, ${Math.min(88, baseL + 20)}%, 0.42)`
    : `hsla(${leaf.hue - 6}, ${Math.max(22, sat - 2)}%, ${Math.min(88, baseL + 14)}%, 0.28)`;

  for (let v = 1; v <= veins; v++) {
    const f = v / (veins + 1);
    const vyL = s * (0.38 - f * 0.72);
    const vyR = vyL - s * 0.045; // staggered natural venation
    const midX = s * 0.025 * Math.sin(f * Math.PI);
    const reachL = s * (leaf.species === 1 ? 0.22 : 0.34) * Math.sin(f * Math.PI * 0.96);
    const reachR = s * (leaf.species === 1 ? 0.2 : 0.32) * Math.sin(f * Math.PI * 0.96);

    ctx.beginPath();
    ctx.moveTo(midX, vyL);
    ctx.quadraticCurveTo(midX - reachL * 0.55, vyL - s * 0.04, midX - reachL, vyL - s * 0.14);
    ctx.moveTo(midX, vyR);
    ctx.quadraticCurveTo(midX + reachR * 0.55, vyR - s * 0.05, midX + reachR, vyR - s * 0.15);
    ctx.stroke();
  }

  // Optional tiny crystal morning dew drop on upper leaf surface
  if (leaf.hasDew && !isUnderside && leaf.depth > 0.52) {
    const dx = leaf.dewOffsetX * s;
    const dy = leaf.dewOffsetY * s;
    const dr = Math.max(1.1, s * 0.062);

    ctx.beginPath();
    ctx.ellipse(dx + 0.6, dy + 0.8, dr * 1.05, dr * 0.92, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(12, 36, 20, 0.22)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(dx, dy, dr, 0, Math.PI * 2);
    const dg = ctx.createRadialGradient(dx - dr * 0.32, dy - dr * 0.32, dr * 0.08, dx, dy, dr);
    dg.addColorStop(0, 'rgba(255,255,255,0.96)');
    dg.addColorStop(0.55, 'rgba(220,248,230,0.42)');
    dg.addColorStop(1, 'rgba(26,72,40,0.22)');
    ctx.fillStyle = dg;
    ctx.fill();
  }

  ctx.restore(); // end clip

  // Subtle realistic translucent edge border catching daylight
  traceRealisticLeaf(ctx, s, leaf.species);
  ctx.strokeStyle = isDark
    ? `rgba(176, 238, 198, ${0.18 + lightLevel * 0.32})`
    : `rgba(25, 62, 34, ${0.16 + lightLevel * 0.06})`;
  ctx.lineWidth = Math.max(0.55, s * 0.02);
  ctx.stroke();

  ctx.restore();
}

function createLeaf(w: number, h: number, randomY: boolean): LeafParticle {
  const depth = 0.38 + Math.random() * 0.66;
  const isSmall = w < 640;
  const baseSize = isSmall ? 18 + Math.random() * 14 : 22 + Math.random() * 22;
  const species = Math.floor(Math.random() * 3) as 0 | 1 | 2;
  // Natural botanical greens with subtle olive/sage variation
  const hueOptions = [118, 128, 134, 140, 108, 98];
  const hue = hueOptions[Math.floor(Math.random() * hueOptions.length)] + (Math.random() * 8 - 4);
  return {
    x: Math.random() * (w + 160) - 80,
    y: randomY ? Math.random() * (h + 120) - 80 : -50 - Math.random() * 140,
    vx: 0,
    vy: 22 + depth * 22 + Math.random() * 14,
    size: baseSize * (0.68 + depth * 0.5),
    depth,
    angle: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 0.48,
    flutterPhase: Math.random() * Math.PI * 2,
    flutterFreq: 0.95 + Math.random() * 0.75,
    pitchPhase: Math.random() * Math.PI * 2,
    pitchFreq: 0.65 + Math.random() * 0.75,
    rollPhase: Math.random() * Math.PI * 2,
    rollFreq: 0.55 + Math.random() * 0.68,
    swayAmp: 20 + depth * 26 + Math.random() * 16,
    species,
    hue,
    sat: 34 + Math.random() * 22,
    light: 25 + Math.random() * 18,
    tipHueShift: Math.random() > 0.5 ? -8 : 6,
    hasDew: Math.random() > 0.45,
    dewOffsetX: -0.14 + Math.random() * 0.24,
    dewOffsetY: -0.18 + Math.random() * 0.28,
  };
}

function createMote(w: number, h: number): PollenMote {
  const depth = 0.25 + Math.random() * 0.75;
  return {
    x: Math.random() * w,
    y: Math.random() * h,
    vx: 4 + Math.random() * 10,
    vy: -3 - Math.random() * 8,
    r: (0.8 + Math.random() * 1.9) * (0.6 + depth * 0.6),
    phase: Math.random() * Math.PI * 2,
    speed: 0.7 + Math.random() * 1.2,
    depth,
  };
}

/**
 * Natural Dappled Canopy Sunlight & Realistic Aerodynamic Falling Leaves Overlay.
 * Soft outdoor daylight (zero harsh torch/flashlight cones!) directly over Light,
 * Calm Green, and Dark themes — buttery smooth 60fps on every phone.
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
  const isCalm = theme === 'calm';
  const isDarkSurface = isDark || isCalm;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [showBanner, setShowBanner] = useState(false);

  const trackName = getIdleTrackName(sceneIndex);

  useEffect(() => {
    if (!visible || !onSceneComplete) return;
    const timer = window.setInterval(() => {
      onSceneComplete();
    }, 16000);
    return () => window.clearInterval(timer);
  }, [visible, onSceneComplete]);

  useEffect(() => {
    if (!visible) {
      setShowBanner(false);
      return;
    }
    setShowBanner(true);
    const hideTimer = window.setTimeout(() => {
      setShowBanner(false);
    }, 3000);
    return () => window.clearTimeout(hideTimer);
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });

    const isMobile = width < 640;
    const leaves: LeafParticle[] = Array.from({ length: isMobile ? 15 : 24 }, () =>
      createLeaf(width, height, true),
    );
    leaves.sort((a, b) => a.depth - b.depth);

    const motes: PollenMote[] = Array.from({ length: isMobile ? 22 : 38 }, () =>
      createMote(width, height),
    );

    const renderFrame = (now: number) => {
      if (document.hidden) {
        lastTime = now;
        rafId = window.requestAnimationFrame(renderFrame);
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      if (!prefersReduced) elapsed += dt;

      ctx.clearRect(0, 0, width, height);

      // 1. Wide soft overhead ambient daylight glow radiating gently down from the top canopy (NO sun disc!)
      if (isCalm) {
        const topCanopyGlow = ctx.createLinearGradient(0, 0, 0, height * 0.88);
        topCanopyGlow.addColorStop(0, 'rgba(168, 240, 194, 0.2)');
        topCanopyGlow.addColorStop(0.32, 'rgba(110, 208, 152, 0.1)');
        topCanopyGlow.addColorStop(0.68, 'rgba(20, 74, 44, 0.04)');
        topCanopyGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = topCanopyGlow;
        ctx.fillRect(0, 0, width, height);
      } else if (isDark) {
        const topCanopyGlow = ctx.createLinearGradient(0, 0, 0, height * 0.88);
        topCanopyGlow.addColorStop(0, 'rgba(210, 246, 222, 0.16)');
        topCanopyGlow.addColorStop(0.34, 'rgba(130, 206, 158, 0.07)');
        topCanopyGlow.addColorStop(0.7, 'rgba(20, 62, 38, 0.02)');
        topCanopyGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = topCanopyGlow;
        ctx.fillRect(0, 0, width, height);
      } else {
        // Light mode: soft shaded leafy canopy band at the top edge so golden sun rays pop naturally
        const canopyShade = ctx.createLinearGradient(0, 0, 0, height * 0.56);
        canopyShade.addColorStop(0, 'rgba(20, 64, 36, 0.24)');
        canopyShade.addColorStop(0.3, 'rgba(34, 86, 48, 0.13)');
        canopyShade.addColorStop(0.68, 'rgba(62, 110, 68, 0.04)');
        canopyShade.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = canopyShade;
        ctx.fillRect(0, 0, width, height);

        const warmVeil = ctx.createLinearGradient(0, 0, 0, height * 0.72);
        warmVeil.addColorStop(0, 'rgba(252, 204, 96, 0.18)');
        warmVeil.addColorStop(0.42, 'rgba(250, 218, 128, 0.08)');
        warmVeil.addColorStop(1, 'rgba(255, 248, 224, 0)');
        ctx.fillStyle = warmVeil;
        ctx.fillRect(0, 0, width, height);
      }

      // 2. Soft feathered light rays streaming downward from the TOP side (organic canopy filtering, zero harsh edges)
      const rayConfigs = [
        { x: 0.08, topW: 0.14, botW: 0.28, skew: 0.11, phase: 0.2, speed: 0.18, strength: 0.9 },
        { x: 0.24, topW: 0.18, botW: 0.34, skew: 0.09, phase: 1.4, speed: 0.15, strength: 1.0 },
        { x: 0.42, topW: 0.16, botW: 0.31, skew: 0.08, phase: 2.6, speed: 0.21, strength: 0.85 },
        { x: 0.59, topW: 0.2, botW: 0.38, skew: 0.12, phase: 3.9, speed: 0.14, strength: 0.96 },
        { x: 0.77, topW: 0.15, botW: 0.3, skew: 0.07, phase: 5.1, speed: 0.19, strength: 0.78 },
        { x: 0.93, topW: 0.14, botW: 0.26, skew: 0.06, phase: 0.9, speed: 0.17, strength: 0.7 },
      ];

      ctx.save();
      if (isDarkSurface) {
        ctx.globalCompositeOperation = 'screen';
      }
      for (let i = 0; i < rayConfigs.length; i++) {
        const rc = rayConfigs[i];
        const sway = Math.sin(elapsed * rc.speed + rc.phase) * width * 0.032;
        const breathe = 0.76 + 0.24 * Math.sin(elapsed * (rc.speed * 1.4) + rc.phase);
        const topCx = rc.x * width + sway;
        const topHalf = rc.topW * width * 0.5;
        const botCx = (rc.x + rc.skew) * width + sway * 1.5;
        const botHalf = rc.botW * width * 0.5;
        const rayLen = height * (0.82 + 0.14 * Math.sin(elapsed * 0.12 + rc.phase));

        // 3 layered nested widths simulate natural soft atmospheric penumbra with zero harsh torch edge
        const layers = [
          { scale: 1.0, alphaMul: 0.38 },
          { scale: 0.62, alphaMul: 0.54 },
          { scale: 0.32, alphaMul: 0.48 },
        ];
        const baseAlpha = rc.strength * breathe * (isCalm ? 0.16 : isDark ? 0.13 : 0.44);

        for (let l = 0; l < layers.length; l++) {
          const lay = layers[l];
          const a = baseAlpha * lay.alphaMul;
          const rg = ctx.createLinearGradient(topCx, -20, botCx, rayLen);
          if (isCalm) {
            rg.addColorStop(0, `rgba(218, 255, 224, ${a})`);
            rg.addColorStop(0.28, `rgba(176, 245, 200, ${a * 0.72})`);
            rg.addColorStop(0.65, `rgba(116, 218, 158, ${a * 0.24})`);
            rg.addColorStop(1, 'rgba(116, 218, 158, 0)');
          } else if (isDark) {
            rg.addColorStop(0, `rgba(244, 252, 232, ${a})`);
            rg.addColorStop(0.32, `rgba(202, 240, 208, ${a * 0.66})`);
            rg.addColorStop(0.68, `rgba(128, 204, 154, ${a * 0.2})`);
            rg.addColorStop(1, 'rgba(128, 204, 154, 0)');
          } else {
            // Warm golden-honey sunlight shafts clearly visible over pale botanical backgrounds
            rg.addColorStop(0, `rgba(232, 168, 38, ${a})`);
            rg.addColorStop(0.28, `rgba(246, 198, 76, ${a * 0.76})`);
            rg.addColorStop(0.66, `rgba(255, 224, 126, ${a * 0.28})`);
            rg.addColorStop(1, 'rgba(255, 236, 170, 0)');
          }
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.moveTo(topCx - topHalf * lay.scale, -30);
          ctx.lineTo(topCx + topHalf * lay.scale, -30);
          ctx.lineTo(botCx + botHalf * lay.scale, rayLen);
          ctx.lineTo(botCx - botHalf * lay.scale, rayLen);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();

      // 3. Soft dappled canopy sunlight patches drifting slowly overhead
      for (let i = 0; i < CANOPY_PATCHES.length; i++) {
        const p = CANOPY_PATCHES[i];
        const cx = (p.xFrac + Math.sin(elapsed * p.speed + p.phase) * p.driftX) * width;
        const cy = (p.yFrac + Math.cos(elapsed * p.speed * 0.85 + p.phase) * p.driftY) * height;
        const r = Math.max(p.rxFrac * width, p.ryFrac * height);

        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        const alpha = p.strength * (isDarkSurface ? 0.08 : 0.22);
        g.addColorStop(
          0,
          isCalm
            ? `rgba(202, 250, 214, ${alpha})`
            : isDark
              ? `rgba(255, 246, 212, ${alpha})`
              : `rgba(238, 182, 54, ${alpha})`,
        );
        g.addColorStop(
          0.55,
          isCalm
            ? `rgba(128, 224, 166, ${alpha * 0.36})`
            : isDark
              ? `rgba(255, 232, 176, ${alpha * 0.36})`
              : `rgba(248, 210, 108, ${alpha * 0.38})`,
        );
        g.addColorStop(1, 'rgba(255, 232, 176, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, width, height);
      }

      // 3. Shared gentle breeze field
      const wind =
        Math.sin(elapsed * 0.31) * 15 +
        Math.sin(elapsed * 0.81 + 1.1) * 9 +
        Math.cos(elapsed * 0.17 + 2.2) * 6;

      // 4. Subtle sunlit floating dew & pollen specks
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        if (!prefersReduced) {
          m.phase += dt * m.speed;
          m.x += (m.vx * 0.35 + wind * 0.28 * m.depth + Math.sin(m.phase * 0.7) * 5) * dt;
          m.y += (m.vy * 0.55 + Math.cos(m.phase * 0.55) * 3.5) * dt;
          if (m.y < -14) {
            m.y = height + 12;
            m.x = Math.random() * width;
          }
          if (m.x > width + 16) m.x = -12;
          if (m.x < -16) m.x = width + 12;
        }
        const light = sampleDappledLight(m.x, m.y, width, height, elapsed);
        const twinkle = 0.45 + 0.55 * Math.sin(m.phase);
        const a = Math.min(0.72, (0.1 + light * 0.44) * twinkle * (0.55 + m.depth * 0.45));
        if (a < 0.03) continue;

        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fillStyle = isDarkSurface
          ? `rgba(255, 240, 200, ${a})`
          : `rgba(196, 134, 24, ${a * 0.78})`;
        ctx.fill();
      }

      // 5. Realistic botanical falling leaves with aerodynamic drag, lift & 3D flip
      for (let i = 0; i < leaves.length; i++) {
        const leaf = leaves[i];
        if (!prefersReduced) {
          leaf.flutterPhase += dt * leaf.flutterFreq;
          leaf.pitchPhase += dt * leaf.pitchFreq;
          leaf.rollPhase += dt * leaf.rollFreq;

          const flutter = Math.sin(leaf.flutterPhase) * leaf.swayAmp;
          const targetVx = flutter + wind * (0.5 + leaf.depth * 0.65);
          leaf.vx += (targetVx - leaf.vx) * Math.min(1, dt * 2.2);

          // Real air-cushion deceleration when broad leaf blade faces downward
          const flatArea = Math.abs(Math.cos(leaf.pitchPhase)) * Math.abs(Math.cos(leaf.rollPhase));
          const fallSpeed = leaf.vy * (0.68 + (1 - flatArea) * 0.52);

          leaf.x += leaf.vx * dt;
          leaf.y += fallSpeed * dt;
          leaf.angle += (leaf.spin * 0.32 + Math.sin(leaf.flutterPhase) * 0.46) * dt;

          if (leaf.y > height + leaf.size * 1.6) {
            leaf.y = -leaf.size * 1.5 - Math.random() * 80;
            leaf.x = Math.random() * (width + 160) - 80;
            leaf.vx = 0;
          }
          if (leaf.x > width + 110) leaf.x = -90;
          if (leaf.x < -110) leaf.x = width + 90;
        }

        const lightLevel = sampleDappledLight(leaf.x, leaf.y, width, height, elapsed);
        drawRealisticLeaf(ctx, leaf, lightLevel, isDarkSurface);
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [visible, isDark, isCalm, isDarkSurface]);

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none overflow-hidden">
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="fixed inset-0 w-full h-full pointer-events-none"
      />

      {/* Quiet music caption badge */}
      <div className="fixed top-[74px] left-1/2 -translate-x-1/2 md:translate-x-0 md:left-6 z-30 pointer-events-none">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#0C2114]/76 backdrop-blur-md border border-white/15 text-[#F2F8F3] shadow-lg max-w-[90vw]">
          <Music2 className="w-3.5 h-3.5 text-[#8CE0AA] shrink-0" aria-hidden="true" />
          <span className="text-[11px] font-medium truncate">
            Morning Light · {musicEnabled ? trackName : 'Muted'}
          </span>
        </div>
      </div>

      {/* Thumb-friendly control dock */}
      {(onToggleMusic || onToggleSnow || onDisableAnimations) && (
        <div
          data-idle-control="true"
          className="fixed bottom-[78px] left-1/2 -translate-x-1/2 md:translate-x-0 md:left-auto md:bottom-auto md:top-[74px] md:right-6 z-30 pointer-events-auto flex items-center gap-1.5 px-2 py-1.5 rounded-full bg-[#0C2114]/88 backdrop-blur-md border border-[#6EC990]/30 shadow-xl"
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
                snowEnabled ? 'bg-white/16 text-[#8CE0AA]' : 'text-[#C7D9CC] hover:text-white'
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
                musicEnabled ? 'bg-white/16 text-[#8CE0AA]' : 'text-[#C7D9CC] hover:text-white'
              }`}
            >
              {musicEnabled ? (
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>Music</span>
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
          className={`px-4 py-1.5 rounded-full bg-[#0C2114]/88 backdrop-blur-md text-[#F1F6F2] border border-[#6EC990]/35 text-[11px] font-medium shadow-lg whitespace-nowrap cursor-pointer ${
            showBanner ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          Morning Light · Tap to continue shopping
        </button>
      </div>
    </div>
  );
}
