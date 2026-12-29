import { useEffect, useRef } from 'react';
import { useTheme } from '../context/ThemeContext.tsx';

interface Firefly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  phase: number;
  pulseSpeed: number;
  hue: number;
  depth: number;
}

interface EmeraldLeaf {
  x: number;
  y: number;
  vy: number;
  vx: number;
  size: number;
  depth: number;
  angle: number;
  spin: number;
  swayPhase: number;
  swayFreq: number;
  flipPhase: number;
  flipFreq: number;
  hue: number;
}

interface LightRibbon {
  xFrac: number;
  widthFrac: number;
  skewFrac: number;
  phase: number;
  speed: number;
  strength: number;
}

const CANOPY_RIBBONS: LightRibbon[] = [
  { xFrac: 0.12, widthFrac: 0.16, skewFrac: 0.12, phase: 0.3, speed: 0.22, strength: 0.9 },
  { xFrac: 0.34, widthFrac: 0.2, skewFrac: 0.1, phase: 1.7, speed: 0.18, strength: 1.0 },
  { xFrac: 0.56, widthFrac: 0.18, skewFrac: 0.14, phase: 3.1, speed: 0.2, strength: 0.88 },
  { xFrac: 0.78, widthFrac: 0.17, skewFrac: 0.08, phase: 4.6, speed: 0.16, strength: 0.8 },
];

function drawSilhouetteLeaf(ctx: CanvasRenderingContext2D, leaf: EmeraldLeaf) {
  const s = leaf.size;
  const scaleX = Math.max(0.24, Math.abs(Math.cos(leaf.flipPhase)));
  ctx.save();
  ctx.translate(leaf.x, leaf.y);
  ctx.rotate(leaf.angle);
  ctx.scale(scaleX, 1);

  const g = ctx.createLinearGradient(0, -s * 0.55, 0, s * 0.55);
  g.addColorStop(0, `hsla(${leaf.hue + 10}, 68%, 62%, ${0.22 + leaf.depth * 0.2})`);
  g.addColorStop(0.55, `hsla(${leaf.hue}, 58%, 38%, ${0.2 + leaf.depth * 0.18})`);
  g.addColorStop(1, `hsla(${leaf.hue - 8}, 52%, 22%, ${0.14 + leaf.depth * 0.14})`);

  ctx.beginPath();
  ctx.moveTo(0, s * 0.5);
  ctx.bezierCurveTo(-s * 0.36, s * 0.26, -s * 0.38, -s * 0.18, 0, -s * 0.56);
  ctx.bezierCurveTo(s * 0.38, -s * 0.18, s * 0.36, s * 0.26, 0, s * 0.5);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();

  // Luminous emerald midrib glint
  ctx.beginPath();
  ctx.moveTo(0, s * 0.45);
  ctx.lineTo(0, -s * 0.48);
  ctx.strokeStyle = `hsla(${leaf.hue + 16}, 85%, 78%, ${0.16 + leaf.depth * 0.18})`;
  ctx.lineWidth = Math.max(0.6, s * 0.03);
  ctx.stroke();

  ctx.restore();
}

/**
 * Epic full-page living ambient background exclusive to Dark Green mode (`theme === 'calm'`).
 * Combines GPU-composited emerald aurora waves with a lightweight DPR-capped Canvas2D
 * sanctuary featuring overhead swaying emerald light rays, flowing silk ribbons,
 * drifting glowing emerald leaves, and warm bioluminescent dew fireflies.
 */
export function ForestAmbientBackground() {
  const { isCalm } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!isCalm) return;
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
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });

    const isMobile = width < 640;

    const fireflies: Firefly[] = Array.from({ length: isMobile ? 28 : 48 }, () => {
      const depth = 0.25 + Math.random() * 0.75;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 14,
        vy: -(8 + Math.random() * 14) * (0.6 + depth * 0.6),
        r: (1.2 + Math.random() * 2.2) * (0.7 + depth * 0.65),
        phase: Math.random() * Math.PI * 2,
        pulseSpeed: 0.9 + Math.random() * 1.4,
        hue: Math.random() > 0.25 ? 142 + Math.random() * 24 : 98 + Math.random() * 18,
        depth,
      };
    });

    const leaves: EmeraldLeaf[] = Array.from({ length: isMobile ? 10 : 18 }, () => {
      const depth = 0.3 + Math.random() * 0.7;
      const base = isMobile ? 16 : 22;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        vy: 14 + depth * 18 + Math.random() * 8,
        vx: 0,
        size: base + Math.random() * 14 * depth,
        depth,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.42,
        swayPhase: Math.random() * Math.PI * 2,
        swayFreq: 0.6 + Math.random() * 0.7,
        flipPhase: Math.random() * Math.PI * 2,
        flipFreq: 0.45 + Math.random() * 0.6,
        hue: 132 + Math.random() * 26,
      };
    });
    leaves.sort((a, b) => a.depth - b.depth);

    const drawFrame = (now: number) => {
      if (document.hidden) {
        lastTime = now;
        rafId = window.requestAnimationFrame(drawFrame);
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      if (!prefersReduced) elapsed += dt;

      ctx.clearRect(0, 0, width, height);

      // 1. Living emerald aurora silk waves sweeping gently across the deep canopy
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let w = 0; w < 3; w++) {
        const yBase = height * (0.28 + w * 0.24);
        const amp = height * (0.08 + w * 0.025);
        const waveGrad = ctx.createLinearGradient(0, yBase - amp * 2, 0, yBase + amp * 2.2);
        const alpha = w === 0 ? 0.16 : w === 1 ? 0.12 : 0.1;
        waveGrad.addColorStop(0, 'rgba(20, 148, 92, 0)');
        waveGrad.addColorStop(0.45, w === 1 ? `rgba(54, 214, 152, ${alpha})` : `rgba(38, 196, 118, ${alpha})`);
        waveGrad.addColorStop(0.7, `rgba(18, 132, 92, ${alpha * 0.55})`);
        waveGrad.addColorStop(1, 'rgba(6, 40, 24, 0)');

        ctx.beginPath();
        ctx.moveTo(0, yBase + amp * 2.6);
        const steps = 10;
        for (let s = 0; s <= steps; s++) {
          const px = (s / steps) * width;
          const py =
            yBase +
            Math.sin(s * 0.65 + elapsed * (0.28 + w * 0.07) + w * 2.1) * amp +
            Math.cos(s * 0.35 - elapsed * 0.19 + w) * amp * 0.45;
          ctx.lineTo(px, py);
        }
        ctx.lineTo(width, yBase + amp * 2.6);
        ctx.closePath();
        ctx.fillStyle = waveGrad;
        ctx.fill();
      }

      // 2. Soft volumetric overhead emerald light rays descending from the upper side
      for (let i = 0; i < CANOPY_RIBBONS.length; i++) {
        const r = CANOPY_RIBBONS[i];
        const sway = Math.sin(elapsed * r.speed + r.phase) * width * 0.04;
        const pulse = 0.72 + 0.28 * Math.sin(elapsed * r.speed * 1.5 + r.phase);
        const topCx = r.xFrac * width + sway;
        const topHalf = r.widthFrac * width * 0.5;
        const botCx = (r.xFrac + r.skewFrac) * width + sway * 1.4;
        const botHalf = r.widthFrac * width * 0.92;
        const len = height * 0.86;
        const a = 0.11 * r.strength * pulse;

        const rg = ctx.createLinearGradient(topCx, -20, botCx, len);
        rg.addColorStop(0, `rgba(176, 250, 206, ${a})`);
        rg.addColorStop(0.32, `rgba(74, 212, 138, ${a * 0.62})`);
        rg.addColorStop(0.7, `rgba(28, 138, 86, ${a * 0.18})`);
        rg.addColorStop(1, 'rgba(28, 138, 86, 0)');

        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.moveTo(topCx - topHalf, -30);
        ctx.lineTo(topCx + topHalf, -30);
        ctx.lineTo(botCx + botHalf, len);
        ctx.lineTo(botCx - botHalf, len);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // 3. Drifting translucent emerald leaves catching the overhead light
      const breeze = Math.sin(elapsed * 0.34) * 14 + Math.cos(elapsed * 0.19) * 8;
      for (let i = 0; i < leaves.length; i++) {
        const leaf = leaves[i];
        if (!prefersReduced) {
          leaf.swayPhase += dt * leaf.swayFreq;
          leaf.flipPhase += dt * leaf.flipFreq;
          leaf.vx = Math.sin(leaf.swayPhase) * (16 + leaf.depth * 18) + breeze * leaf.depth;
          leaf.x += leaf.vx * dt;
          leaf.y += leaf.vy * dt;
          leaf.angle += (leaf.spin + Math.sin(leaf.swayPhase) * 0.3) * dt;

          if (leaf.y > height + leaf.size * 1.4) {
            leaf.y = -leaf.size * 1.4;
            leaf.x = Math.random() * width;
          }
          if (leaf.x > width + leaf.size) leaf.x = -leaf.size;
          if (leaf.x < -leaf.size) leaf.x = width + leaf.size;
        }
        drawSilhouetteLeaf(ctx, leaf);
      }

      // 4. Luminous bioluminescent emerald-mint fireflies & dew sparks
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < fireflies.length; i++) {
        const f = fireflies[i];
        if (!prefersReduced) {
          f.phase += dt * f.pulseSpeed;
          f.x += (f.vx + Math.sin(f.phase * 0.65) * 9 + breeze * 0.25 * f.depth) * dt;
          f.y += f.vy * dt;
          if (f.y < -20) {
            f.y = height + 18;
            f.x = Math.random() * width;
          }
          if (f.x < -20) f.x = width + 18;
          if (f.x > width + 20) f.x = -18;
        }
        const glow = 0.22 + 0.78 * Math.pow(0.5 + 0.5 * Math.sin(f.phase), 1.6);
        const haloR = f.r * (4.2 + f.depth * 2.2);
        const fg = ctx.createRadialGradient(f.x, f.y, 0.2, f.x, f.y, haloR);
        fg.addColorStop(0, `hsla(${f.hue}, 92%, 88%, ${glow * 0.85})`);
        fg.addColorStop(0.28, `hsla(${f.hue}, 82%, 62%, ${glow * 0.36})`);
        fg.addColorStop(1, `hsla(${f.hue}, 70%, 40%, 0)`);
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(f.x, f.y, haloR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      rafId = window.requestAnimationFrame(drawFrame);
    };

    rafId = window.requestAnimationFrame(drawFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [isCalm]);

  if (!isCalm) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none"
      style={{
        background:
          'radial-gradient(ellipse 125% 90% at 50% -10%, #10492B 0%, #072616 42%, #03120A 82%, #020C06 100%)',
      }}
    >
      {/* Slow-breathing multi-layered emerald aurora orbs behind the live canvas */}
      <div
        className="animate-calm-aurora-a absolute -top-[20%] -left-[10%] w-[85vw] h-[75vw] max-w-[1000px] max-h-[860px] rounded-full opacity-70"
        style={{
          background:
            'radial-gradient(circle at 44% 44%, rgba(56, 198, 122, 0.38) 0%, rgba(22, 114, 66, 0.18) 46%, rgba(4, 20, 12, 0) 72%)',
          filter: 'blur(46px)',
        }}
      />
      <div
        className="animate-calm-aurora-b absolute top-[18%] -right-[16%] w-[78vw] h-[78vw] max-w-[920px] max-h-[920px] rounded-full opacity-65"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, rgba(20, 168, 124, 0.32) 0%, rgba(12, 86, 62, 0.18) 48%, rgba(4, 20, 12, 0) 74%)',
          filter: 'blur(52px)',
        }}
      />
      <div
        className="animate-calm-aurora-c absolute -bottom-[24%] left-[10%] w-[88vw] h-[62vw] max-w-[1080px] max-h-[720px] rounded-full opacity-55"
        style={{
          background:
            'radial-gradient(circle at 50% 55%, rgba(118, 224, 156, 0.24) 0%, rgba(20, 96, 56, 0.15) 50%, rgba(3, 16, 10, 0) 75%)',
          filter: 'blur(48px)',
        }}
      />

      {/* Live DPR-capped Canvas2D: emerald aurora silk waves, top-down light rays, drifting leaves & fireflies */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none"
      />

      {/* Crisp deep emerald vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 92% 84% at 50% 42%, rgba(0,0,0,0) 48%, rgba(1,8,4,0.58) 100%)',
        }}
      />
    </div>
  );
}
