import { Snowflake, Sparkles, Volume2, VolumeX } from 'lucide-react';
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

function getCrispDpr(): number {
  if (typeof window === 'undefined') return 1;
  // Cap at 2 for razor-sharp Retina rendering on mobile without exceeding GPU fill budgets
  return Math.min(window.devicePixelRatio || 1, 2);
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

function drawSparkleStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  alpha: number,
) {
  if (alpha <= 0.02 || r <= 0.5) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r * 0.28, y - r * 0.28);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x + r * 0.28, y + r * 0.28);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r * 0.28, y + r * 0.28);
  ctx.lineTo(x - r, y);
  ctx.lineTo(x - r * 0.28, y - r * 0.28);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawMusicNote(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  color: string,
  alpha: number,
) {
  if (alpha <= 0.05) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.2, 1.4 * scale);
  ctx.beginPath();
  ctx.ellipse(x, y, 2.8 * scale, 2.1 * scale, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + 2.3 * scale, y);
  ctx.lineTo(x + 2.3 * scale, y - 9 * scale);
  ctx.lineTo(x + 6.5 * scale, y - 7 * scale);
  ctx.stroke();
  ctx.restore();
}

/**
 * Shiny golden Genie Cup / Lamp pedestal in the center stage.
 */
function drawGenieCup(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  wobble = 0,
  glow = false,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(wobble);
  ctx.scale(scale, scale);

  if (glow) {
    ctx.fillStyle = 'rgba(253, 224, 71, 0.26)';
    ctx.beginPath();
    ctx.ellipse(0, -13, 24, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft shadow on snow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 14, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Golden chalice base
  ctx.fillStyle = '#B45309';
  fillRoundedRect(ctx, -9, -4, 18, 4.2, 1.8);
  ctx.fillStyle = '#D97706';
  fillRoundedRect(ctx, -4, -9, 8, 5.5, 1.5);

  // Cup / lamp bowl
  ctx.fillStyle = '#F59E0B';
  ctx.beginPath();
  ctx.moveTo(-13, -21);
  ctx.quadraticCurveTo(-15, -8, -4, -8);
  ctx.lineTo(4, -8);
  ctx.quadraticCurveTo(15, -8, 13, -21);
  ctx.closePath();
  ctx.fill();

  // Ornate cup rim & dark interior opening
  ctx.fillStyle = '#FDE047';
  ctx.beginPath();
  ctx.ellipse(0, -21, 13.5, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0F766E';
  ctx.beginPath();
  ctx.ellipse(0, -21, 10.2, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Side handles
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(-13, -15.5, 4, Math.PI * 0.45, Math.PI * 1.55);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(13, -15.5, 4, -Math.PI * 0.55, Math.PI * 0.55);
  ctx.stroke();

  // Highlight stripe
  ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.beginPath();
  ctx.ellipse(-5.5, -14, 2.2, 4.6, 0.15, 0, Math.PI * 2);
  ctx.fill();

  // Emerald jewel center
  ctx.fillStyle = '#10B981';
  ctx.beginPath();
  ctx.ellipse(0, -14.5, 2.3, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Swirling turquoise smoke cloud rising from the Genie Cup before morphing into the Genie.
 */
function drawGenieSmoke(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  progress: number,
  time: number,
) {
  if (progress <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, progress * 1.2);
  const puffs = 5;
  for (let i = 0; i < puffs; i += 1) {
    const t = i / (puffs - 1);
    const py = y - t * 68 * progress;
    const px = x + Math.sin(time * 7 + i * 1.4) * (6 + t * 8);
    const r = (6 + t * 14) * progress;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(45, 212, 191, 0.72)' : 'rgba(153, 246, 228, 0.65)';
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  drawSparkleStar(ctx, x + 16, y - 40 * progress, 7, '#FDE047', 0.9);
  drawSparkleStar(ctx, x - 18, y - 54 * progress, 5.5, '#FFFFFF', 0.85);
  ctx.restore();
}

/**
 * Crisp big friendly turquoise Genie character.
 */
function drawBigGenie(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  facing: 1 | -1,
  time: number,
  castingMagic: boolean,
  holdingArmUp = false,
) {
  if (scale <= 0.03) return;
  ctx.save();
  ctx.translate(cx, cy);
  const floatY = Math.sin(time * 3.1) * 3.5 * scale;
  ctx.translate(0, floatY);
  ctx.scale(facing * scale, scale);

  // Swirling smoke tail
  const tailWave = Math.sin(time * 4.5) * 4;
  ctx.fillStyle = '#0D9488';
  ctx.beginPath();
  ctx.moveTo(-10, -6);
  ctx.quadraticCurveTo(-15 + tailWave * 0.4, 10, -3 + tailWave, 24);
  ctx.quadraticCurveTo(7 + tailWave * 0.5, 11, 9, -6);
  ctx.closePath();
  ctx.fill();

  // Soft aura
  ctx.fillStyle = 'rgba(45, 212, 191, 0.16)';
  ctx.beginPath();
  ctx.arc(0, -24, 24, 0, Math.PI * 2);
  ctx.fill();

  // Torso
  ctx.fillStyle = '#14B8A6';
  ctx.beginPath();
  ctx.moveTo(-9, -6);
  ctx.quadraticCurveTo(-17, -18, -14, -27);
  ctx.quadraticCurveTo(0, -32, 14, -27);
  ctx.quadraticCurveTo(17, -18, 9, -6);
  ctx.closePath();
  ctx.fill();

  // Golden sash
  ctx.fillStyle = '#F59E0B';
  fillRoundedRect(ctx, -10.5, -8.5, 21, 5, 2.2);
  ctx.fillStyle = '#EF4444';
  ctx.beginPath();
  ctx.arc(0, -6, 2.1, 0, Math.PI * 2);
  ctx.fill();

  // Back arm (optionally lifted to hold/inspect the bumped vegetable!)
  ctx.strokeStyle = '#0F766E';
  ctx.lineWidth = 5.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (holdingArmUp) {
    ctx.moveTo(-13, -24);
    ctx.quadraticCurveTo(-24, -28, -28, -32);
  } else {
    const bw = Math.sin(time * 5) * 2.5;
    ctx.moveTo(-13, -24);
    ctx.quadraticCurveTo(-20, -20 + bw, -22, -13);
  }
  ctx.stroke();

  // Casting front arm
  const castRaise = castingMagic ? Math.sin(time * 9) * 3.5 : Math.sin(time * 3.5) * 2;
  ctx.strokeStyle = '#14B8A6';
  ctx.lineWidth = 5.8;
  ctx.beginPath();
  ctx.moveTo(13, -24);
  ctx.quadraticCurveTo(21, -26 - castRaise * 0.6, 26, -30 - castRaise);
  ctx.stroke();
  ctx.fillStyle = '#FACC15';
  fillRoundedRect(ctx, 21.5, -29 - castRaise * 0.7, 5.5, 3, 1.3);
  ctx.fillStyle = '#2DD4BF';
  ctx.beginPath();
  ctx.arc(27, -30.5 - castRaise, 3.2, 0, Math.PI * 2);
  ctx.fill();

  if (castingMagic) {
    drawSparkleStar(ctx, 32, -32 - castRaise, 6.5, '#FDE047', 0.95);
    drawSparkleStar(ctx, 38, -24 - castRaise * 0.5, 4.2, '#7DD3FC', 0.85);
    drawSparkleStar(ctx, 28, -40 - castRaise * 0.4, 3.8, '#FFFFFF', 0.9);
  }

  // Head
  ctx.fillStyle = '#2DD4BF';
  ctx.beginPath();
  ctx.ellipse(0, -36, 9.5, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Golden turban + emerald jewel
  ctx.fillStyle = '#FDE68A';
  ctx.beginPath();
  ctx.ellipse(0, -45, 11.2, 6.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#F59E0B';
  fillRoundedRect(ctx, -10.5, -43.5, 21, 3.2, 1.5);
  ctx.fillStyle = '#10B981';
  ctx.beginPath();
  ctx.ellipse(0, -45.5, 2.4, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.ellipse(2, -52.5, 2.1, 5.2, 0.35, 0, Math.PI * 2);
  ctx.fill();

  // Crisp expressive eyes
  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.arc(-3.5, -36.5, 1.7, 0, Math.PI * 2);
  ctx.arc(3.8, -36.5, 1.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(-4, -37.1, 0.65, 0, Math.PI * 2);
  ctx.arc(3.3, -37.1, 0.65, 0, Math.PI * 2);
  ctx.fill();

  // Goatee + cheerful grin
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.moveTo(-4, -30);
  ctx.quadraticCurveTo(0, -24, 4, -30);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0.2, -32.2, 3.6, 0.15, Math.PI - 0.15);
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws a cute vegetable character.
 * Supports: sleeping (`isAlive=false`), vibrating anticipation (`vibrateAmount`),
 * spinning tumble (`rotation`), and full living bouncing joy (`isAlive=true`).
 */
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
  isAlive = true,
  vibrateAmount = 0,
  rotation = 0,
) {
  ctx.save();
  const vx = vibrateAmount > 0 ? Math.sin(time * 68) * vibrateAmount : 0;
  const vy = vibrateAmount > 0 ? Math.cos(time * 54) * (vibrateAmount * 0.55) : 0;
  ctx.translate(cx + vx, cy + vy);

  const bounce = !isAlive
    ? 0
    : isMoving
      ? Math.abs(Math.sin(time * 8)) * 3 * scale
      : Math.sin(time * 4.2) * 2 * scale;

  if (rotation === 0) {
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(0, 1.5 * scale, 8.5 * scale, 2 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.translate(0, -bounce + (isAlive ? 0 : 4.2 * scale));
  if (rotation !== 0) {
    ctx.translate(0, -11 * scale);
    ctx.rotate(rotation);
    ctx.translate(0, 11 * scale);
  }
  ctx.scale(facing * scale, scale);

  if (isAlive) {
    const legSwing = isMoving ? Math.sin(time * 10) * 3.2 : Math.sin(time * 5.2) * 1.4;
    ctx.lineCap = 'round';
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#3B2820';

    ctx.beginPath();
    ctx.moveTo(-2.8, -5.5);
    ctx.lineTo(-3.4 - legSwing, -0.5);
    ctx.moveTo(2.8, -5.5);
    ctx.lineTo(3.4 + legSwing, -0.5);
    ctx.stroke();

    ctx.fillStyle = '#292524';
    ctx.beginPath();
    ctx.ellipse(-3.6 - legSwing, -0.2, 2.1, 1.1, 0, 0, Math.PI * 2);
    ctx.ellipse(3.6 + legSwing, -0.2, 2.1, 1.1, 0, 0, Math.PI * 2);
    ctx.fill();

    const armWave = Math.sin(time * 8) * 3;
    ctx.strokeStyle = '#3B2820';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-6.8, -11.5);
    ctx.lineTo(-10.2, -13.2 + armWave * 0.6);
    ctx.moveTo(6.8, -11.5);
    ctx.lineTo(10.5, -14.2 - armWave * 0.8);
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-10.4, -13.3 + armWave * 0.6, 1.6, 0, Math.PI * 2);
    ctx.arc(10.7, -14.3 - armWave * 0.8, 1.6, 0, Math.PI * 2);
    ctx.fill();

    const scarfWave = Math.sin(time * 9) * 2;
    ctx.strokeStyle = scarfColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-5, -8.5);
    ctx.quadraticCurveTo(-11, -9 + scarfWave * 0.5, -14.5, -7 + scarfWave);
    ctx.stroke();
  }

  let faceY = -12.5;
  if (kind === 'tomato') {
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.ellipse(0, -12, 8.6, 7.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    ctx.beginPath();
    ctx.ellipse(-3.2, -15, 2.2, 1.2, -0.4, 0, Math.PI * 2);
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
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.ellipse(-2.8, -16.5, 1.3, 2.6, -0.2, 0, Math.PI * 2);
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
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.ellipse(-3.4, -12, 1.4, 3, 0.2, 0, Math.PI * 2);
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
    ctx.fillStyle = 'rgba(134,239,172,0.32)';
    ctx.beginPath();
    ctx.ellipse(-2.5, -14.5, 1.8, 3.6, 0.25, 0, Math.PI * 2);
    ctx.fill();
    faceY = -12.6;
  }

  if (isAlive) {
    ctx.fillStyle = scarfColor;
    fillRoundedRect(ctx, -6.6, -8.8, 13.2, 2.7, 1.3);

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
      ctx.arc(-2.5, faceY - 0.8, 1.45, 0, Math.PI * 2);
      ctx.arc(2.9, faceY - 0.8, 1.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-2.9, faceY - 1.3, 0.55, 0, Math.PI * 2);
      ctx.arc(2.5, faceY - 1.3, 0.55, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(255, 228, 230, 0.68)';
    ctx.beginPath();
    ctx.arc(-4.8, faceY + 1, 1.2, 0, Math.PI * 2);
    ctx.arc(5.1, faceY + 1, 1.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(0.2, faceY + 0.6, 2.2, 0.2, Math.PI - 0.2);
    ctx.stroke();
  } else {
    ctx.strokeStyle = 'rgba(17,24,39,0.58)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(-2.4, faceY - 0.4, 1.4, 0.2, Math.PI - 0.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(2.8, faceY - 0.4, 1.4, 0.2, Math.PI - 0.2);
    ctx.stroke();
  }

  ctx.restore();
}

function drawHarvestBasket(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  tilt = 0,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.scale(scale, scale);

  ctx.strokeStyle = '#92400E';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, -10, 10.5, Math.PI, 0);
  ctx.stroke();

  ctx.fillStyle = '#D97706';
  ctx.beginPath();
  ctx.moveTo(-13, -9);
  ctx.lineTo(13, -9);
  ctx.lineTo(9.5, 0);
  ctx.lineTo(-9.5, 0);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(120,53,15,0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-11.2, -5);
  ctx.lineTo(11.2, -5);
  ctx.moveTo(-4, -8.5);
  ctx.lineTo(-3, 0);
  ctx.moveTo(4, -8.5);
  ctx.lineTo(3, 0);
  ctx.stroke();

  ctx.fillStyle = '#B45309';
  fillRoundedRect(ctx, -14, -11.5, 28, 3.4, 1.6);
  ctx.restore();
}

function drawMagicBeam(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  time: number,
) {
  ctx.save();
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.78)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([5, 5]);
  ctx.lineDashOffset = -time * 40;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.setLineDash([]);

  for (let i = 0; i < 4; i += 1) {
    const t = ((time * 1.8 + i * 0.25) % 1);
    const sx = x1 + (x2 - x1) * t;
    const sy = y1 + (y2 - y1) * t + Math.sin(time * 12 + i * 2) * 5;
    drawSparkleStar(ctx, sx, sy, 4.5, i % 2 === 0 ? '#FDE047' : '#7DD3FC', 0.95);
  }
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

function drawCryingTears(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  time: number,
) {
  ctx.save();
  const drop1 = (time * 30) % 14;
  const drop2 = ((time * 30) + 7) % 14;
  ctx.fillStyle = '#38BDF8';
  ctx.beginPath();
  ctx.ellipse(x - 4.2 * scale, y + drop1 * scale, 1.5 * scale, 2.2 * scale, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 4.2 * scale, y + drop2 * scale, 1.5 * scale, 2.2 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#E0F2FE';
  ctx.beginPath();
  ctx.arc(x - 4.6 * scale, y + (drop1 - 0.6) * scale, 0.55 * scale, 0, Math.PI * 2);
  ctx.arc(x + 3.8 * scale, y + (drop2 - 0.6) * scale, 0.55 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHeart(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color = '#FB7185',
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.45);
  ctx.bezierCurveTo(-size, -size * 0.15, -size * 0.6, -size, 0, -size * 0.35);
  ctx.bezierCurveTo(size * 0.6, -size, size, -size * 0.15, 0, size * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Goofy-scary Shadow Chomp Monster for Scene 5 rescue story.
 */
function drawMonster(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  facing: 1 | -1,
  time: number,
  holdingVeggie = false,
  hurt = false,
  rotation = 0,
) {
  ctx.save();
  ctx.translate(cx, cy);
  if (rotation === 0) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 2, 18 * scale, 4 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const stomp = hurt ? Math.sin(time * 36) * 2.5 : Math.abs(Math.sin(time * 5.2)) * 3;
  ctx.translate(0, -stomp * scale);
  if (rotation !== 0) {
    ctx.translate(0, -24 * scale);
    ctx.rotate(rotation);
    ctx.translate(0, 24 * scale);
  }
  ctx.scale(facing * scale, scale);

  // Stomping legs
  const legSwing = Math.sin(time * 7) * 4;
  ctx.strokeStyle = '#3B0764';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-7, -10);
  ctx.lineTo(-9 - legSwing, -1);
  ctx.moveTo(7, -10);
  ctx.lineTo(9 + legSwing, -1);
  ctx.stroke();

  // Horns
  ctx.fillStyle = '#FACC15';
  ctx.beginPath();
  ctx.moveTo(-12, -39);
  ctx.lineTo(-19, -52);
  ctx.lineTo(-6, -42);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(12, -39);
  ctx.lineTo(19, -52);
  ctx.lineTo(6, -42);
  ctx.closePath();
  ctx.fill();

  // Spiky purple-charcoal fuzzy monster body
  ctx.fillStyle = hurt ? '#7E22CE' : '#4C1D95';
  ctx.beginPath();
  ctx.ellipse(0, -25, 19, 19.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2E1065';
  ctx.beginPath();
  ctx.moveTo(-18, -28);
  ctx.lineTo(-24, -22);
  ctx.lineTo(-17, -17);
  ctx.lineTo(-23, -11);
  ctx.lineTo(-12, -10);
  ctx.lineTo(12, -10);
  ctx.lineTo(23, -11);
  ctx.lineTo(17, -17);
  ctx.lineTo(24, -22);
  ctx.lineTo(18, -28);
  ctx.closePath();
  ctx.fill();

  // Inner lighter belly patch
  ctx.fillStyle = '#5B21B6';
  ctx.beginPath();
  ctx.ellipse(0, -20, 11.5, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Reaching claw arm (holds Tomato up!)
  ctx.strokeStyle = '#3B0764';
  ctx.lineWidth = 5.4;
  ctx.beginPath();
  if (holdingVeggie) {
    ctx.moveTo(14, -26);
    ctx.quadraticCurveTo(26, -34, 30, -40);
  } else {
    const wave = Math.sin(time * 9) * 5;
    ctx.moveTo(14, -24);
    ctx.quadraticCurveTo(24, -24 + wave, 28, -32 + wave);
  }
  ctx.stroke();

  // Sharp claws
  ctx.fillStyle = '#FEF08A';
  const clawX = holdingVeggie ? 30 : 28;
  const clawY = holdingVeggie ? -40 : -32 + Math.sin(time * 9) * 5;
  ctx.beginPath();
  ctx.arc(clawX - 1.5, clawY - 2, 2.1, 0, Math.PI * 2);
  ctx.arc(clawX + 2, clawY, 2.1, 0, Math.PI * 2);
  ctx.fill();

  // Back arm
  ctx.strokeStyle = '#2E1065';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-14, -24);
  ctx.quadraticCurveTo(-22, -20 - Math.sin(time * 8) * 3, -25, -14);
  ctx.stroke();

  // Eyes
  if (hurt) {
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(-9, -33);
    ctx.lineTo(-3, -27);
    ctx.moveTo(-3, -33);
    ctx.lineTo(-9, -27);
    ctx.moveTo(3, -33);
    ctx.lineTo(9, -27);
    ctx.moveTo(9, -33);
    ctx.lineTo(3, -27);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(-6.2, -30.5, 4.1, 0, Math.PI * 2);
    ctx.arc(6.2, -30.5, 4.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(-5.4, -30.2, 1.9, 0, Math.PI * 2);
    ctx.arc(7.0, -30.2, 1.9, 0, Math.PI * 2);
    ctx.fill();

    // Angry brows
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-11, -35.5);
    ctx.lineTo(-2.5, -32.8);
    ctx.moveTo(11, -35.5);
    ctx.lineTo(2.5, -32.8);
    ctx.stroke();
  }

  // Wide toothy grin
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(0, -18.5, 9.2, 0, Math.PI);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(-7, -18.5);
  ctx.lineTo(-4.5, -14.5);
  ctx.lineTo(-2, -18.5);
  ctx.lineTo(0.5, -14.5);
  ctx.lineTo(3, -18.5);
  ctx.lineTo(5.5, -14.5);
  ctx.lineTo(7, -18.5);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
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
  sceneIndex: number;
}

/**
 * Razor-sharp Retina-scaled (`dpr <= 2`) search bar idle animation.
 */
export function SearchBarIdleAnimation({ visible, sceneIndex }: SearchBarIdleAnimationProps) {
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
    let dpr = 1;
    let skaters: VeggieSkater[] = [];

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      width = rect.width;
      height = rect.height;
      dpr = getCrispDpr();
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      skaters = VEGGIE_CREW.slice(0, 3).map((v, i) => ({
        kind: v.kind,
        baseY: height * (0.85 - (i % 2) * 0.06),
        ampY: 2.2,
        freq: 2 + i * 0.3,
        phase: i * 1.8,
        speed: 44 + i * 10,
        dir: sceneIndex === 2 ? 1 : i % 2 === 0 ? 1 : -1,
        x: (width / 3) * i + 26,
        y: height * 0.84,
        scarfColor: v.scarf,
        trail: [],
      }));
    };

    resize();
    let lastTs = performance.now();
    let elapsed = 0;
    const FRAME_MS = 33;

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

      const sceneBg = isDark
        ? [
            'rgba(12, 42, 48, 0.90)',
            'rgba(13, 36, 56, 0.90)',
            'rgba(22, 44, 30, 0.90)',
            'rgba(19, 28, 52, 0.92)',
            'rgba(28, 36, 22, 0.92)',
            'rgba(40, 20, 56, 0.92)',
          ][sceneIndex % 6]
        : [
            'rgba(224, 247, 250, 0.92)',
            'rgba(224, 242, 254, 0.92)',
            'rgba(220, 252, 231, 0.92)',
            'rgba(238, 242, 255, 0.92)',
            'rgba(240, 253, 244, 0.92)',
            'rgba(245, 243, 255, 0.94)',
          ][sceneIndex % 6];

      ctx.fillStyle = sceneBg;
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = isDark ? 'rgba(224, 242, 254, 0.22)' : 'rgba(255, 255, 255, 0.9)';
      ctx.fillRect(0, height - 5, width, 5);

      const groundY = height - 4;
      const mode = sceneIndex % 6;

      if (mode === 0) {
        // Mini Search Bar preview of Genie Cup story (plays once, holds joyful finale until next chapter)
        const loopT = Math.min(elapsed, 13.5);
        const cupX = Math.max(40, Math.min(72, width * 0.2));
        drawGenieCup(ctx, cupX, groundY, 0.72, loopT > 1 && loopT < 1.6 ? Math.sin(elapsed * 30) * 0.14 : 0, loopT > 1.2);
        const genieScale = loopT < 1.5 ? 0 : Math.min(0.56, ((loopT - 1.5) / 1.1) * 0.56);
        if (genieScale > 0) {
          drawBigGenie(ctx, cupX, groundY - 6, genieScale, 1, elapsed, loopT > 2.6 && loopT < 6);
        }
        VEGGIE_CREW.slice(0, 3).forEach((v, idx) => {
          const vx = cupX + 44 + idx * 30;
          if (vx > width - 36) return;
          const alive = loopT > 4.2 + idx * 0.35;
          drawCuteVeggie(ctx, v.kind, vx, groundY, 0.85, -1, elapsed + idx, v.scarf, false, alive, !alive && loopT > 3.2 ? 1.8 : 0);
        });
      } else if (mode === 1) {
        ctx.lineWidth = 1.4;
        const trailColor = isDark ? 'rgba(224, 242, 254, 0.5)' : 'rgba(12, 131, 31, 0.3)';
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
          drawCuteVeggie(ctx, sk.kind, sk.x, sk.y, 0.88, sk.dir, elapsed + sk.phase, sk.scarfColor, true, true);
        }
      } else if (mode === 2) {
        const progress = Math.min(1, elapsed / SCENE_DURATIONS_SEC[2]);
        const leadX = -90 + progress * (width + 200);
        drawBigGenie(ctx, leadX + 54, groundY + 4, 0.52, 1, elapsed, true);
        VEGGIE_CREW.slice(0, 3).forEach((v, idx) => {
          const vx = leadX - idx * 28;
          drawCuteVeggie(ctx, v.kind, vx, groundY, 0.86, 1, elapsed + idx * 0.7, v.scarf, true, true);
        });
      } else if (mode === 3) {
        const midX = Math.max(76, width * 0.34);
        drawHarvestBasket(ctx, midX, groundY, 0.88);
        drawCuteVeggie(ctx, 'tomato', midX - 24, groundY, 0.86, 1, elapsed, '#FCD34D', false, true);
        drawCuteVeggie(ctx, 'carrot', midX + 24, groundY, 0.85, -1, elapsed + 0.8, '#38BDF8', false, true);
        drawBigGenie(ctx, midX + 64, groundY + 4, 0.52, -1, elapsed, true);
      } else if (mode === 4) {
        // Scene 4: Mini Trampoline Bounce inside search bar
        const midX = Math.max(96, width * 0.42);
        VEGGIE_CREW.slice(0, 3).forEach((v, idx) => {
          const bounce = Math.abs(Math.sin(elapsed * 4.5 + idx * 1.1)) * 12;
          drawCuteVeggie(ctx, v.kind, midX - 36 + idx * 36, groundY - bounce, 0.82, 1, elapsed + idx, v.scarf, false, true);
        });
      } else {
        // Scene 5: Mini Genie vs Monster showdown inside search bar
        const t = Math.min(elapsed, 15.5);
        const mx = Math.min(width - 42, Math.max(110, width * 0.52));
        drawCuteVeggie(ctx, 'carrot', 48, groundY, 0.8, 1, elapsed, '#38BDF8', false, true);
        drawCuteVeggie(ctx, 'brinjal', 74, groundY, 0.8, 1, elapsed + 0.5, '#F472B6', false, true);
        if (t > 5) {
          drawBigGenie(ctx, mx - 46, groundY + 4, 0.52, 1, elapsed, t < 10);
        }
        if (t < 10) {
          drawMonster(ctx, mx + 12, groundY, 0.58, -1, elapsed, t > 1.8 && t < 9.2, t > 6.8);
        }
      }
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [visible, theme, sceneIndex]);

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

// Each chapter plays once for its full story duration, then smoothly continues to the next
const SCENE_DURATIONS_SEC = [14.0, 10.5, 10.5, 10.0, 10.0, 15.5];

/**
 * Full-clarity mobile-HD idle stage (`dpr <= 2`, 30fps cap, compact canvas only!).
 * Plays all 6 chapters sequentially like a continuous story when idle—never repeats a finished scene.
 * Scene 0: Center-screen Genie Cup Story.
 * Scene 5: Monster attacks & grabs a veggie -> others cry & pray -> Genie arrives, fights monster & rescues everyone!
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
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onSceneCompleteRef = useRef(onSceneComplete);
  const { theme } = useTheme();
  const [showBanner, setShowBanner] = useState(false);

  useEffect(() => {
    onSceneCompleteRef.current = onSceneComplete;
  }, [onSceneComplete]);

  const mode = sceneIndex % 6;
  const isCenterStage = mode === 0 || mode === 3 || mode === 4 || mode === 5;

  // Show the notice pill strictly when idle mode first begins (not on every chapter advance)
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
    let dpr = 1;
    let skaters: VeggieSkater[] = [];

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(280, Math.round(rect.width || window.innerWidth));
      height = Math.round(rect.height || (isCenterStage ? 270 : 160));
      dpr = getCrispDpr();
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = width < 520 ? 3 : 4;
      skaters = VEGGIE_CREW.slice(0, count).map((v, i) => ({
        kind: v.kind,
        baseY: height - 28 + (i % 2 === 0 ? -5 : 9),
        ampY: 5,
        freq: 1.5 + i * 0.3,
        phase: i * 1.9,
        speed: 58 + i * 12,
        dir: i % 2 === 0 ? 1 : -1,
        x: (width / count) * i + 40,
        y: height - 28,
        scarfColor: v.scarf,
        trail: [],
      }));
    };

    resize();
    window.addEventListener('resize', resize);

    let lastTs = performance.now();
    let elapsed = 0;
    let completed = false;
    const duration = SCENE_DURATIONS_SEC[mode];
    const FADE_SEC = 0.5;
    const FRAME_MS = 33;

    canvas.style.opacity = '0';

    const frame = (ts: number) => {
      rafId = requestAnimationFrame(frame);
      if (document.hidden) return;
      const diff = ts - lastTs;
      if (diff < FRAME_MS) return;
      const dt = Math.min(0.06, diff / 1000);
      lastTs = ts;
      elapsed += dt;

      // Smooth fade-in and fade-out at chapter boundaries (GPU-composited, zero React re-renders)
      const fadeIn = Math.min(1, elapsed / FADE_SEC);
      const fadeOut = Math.min(1, Math.max(0, (duration - elapsed) / FADE_SEC));
      canvas.style.opacity = String(Math.min(fadeIn, fadeOut));

      if (elapsed >= duration) {
        if (!completed) {
          completed = true;
          onSceneCompleteRef.current?.();
        }
        return;
      }

      const isDark = theme === 'dark';
      ctx.clearRect(0, 0, width, height);

      const cx = width / 2;
      const groundY = height - 22;
      const isCompact = width < 420;

      if (mode === 0) {
        // ============================================================
        // SCENE 0: THE CENTER-SCREEN GENIE CUP MAGIC STORY (plays once, then advances)
        // ============================================================
        const t = Math.min(elapsed, duration);

        // Soft glowing snow stage ground disc under the center story
        ctx.fillStyle = isDark ? 'rgba(15, 39, 54, 0.72)' : 'rgba(255, 255, 255, 0.84)';
        ctx.beginPath();
        ctx.ellipse(cx, groundY + 4, Math.min(cx - 12, 195), 20, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = isDark ? 'rgba(125, 211, 252, 0.32)' : 'rgba(14, 165, 233, 0.25)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        const cupX = cx;
        const cupY = groundY;
        const basketBaseX = cx - (isCompact ? 98 : 126);
        const basketBaseY = 66;

        // 1. Basket tilting when magic strikes it (5.9s - 7.3s)
        let basketTilt = 0;
        let basketShake = 0;
        if (t >= 5.9 && t < 7.2) {
          const p = (t - 5.9) / 1.3;
          basketTilt = Math.sin(p * Math.PI) * 0.95;
          basketShake = Math.sin(elapsed * 45) * 2.5;
        }
        drawHarvestBasket(ctx, basketBaseX + basketShake, basketBaseY, isCompact ? 1.05 : 1.2, basketTilt);

        // 2. Genie Cup wobbles right when tomato hits it (1.65s - 2.3s)
        const cupWobble = t >= 1.65 && t < 2.3 ? Math.sin((t - 1.65) * 38) * 0.18 : 0;
        const cupGlow = t >= 1.65 && t < 9;
        drawGenieCup(ctx, cupX, cupY, isCompact ? 1.25 : 1.45, cupWobble, cupGlow);

        // 3. First Tomato falls from basket, hits the Genie Cup, then Genie lifts it!
        const tomatoStart = { x: basketBaseX + 10, y: basketBaseY - 12 };
        const cupHit = { x: cupX - 6, y: cupY - 26 };
        const tomatoRest = { x: cupX - (isCompact ? 54 : 68), y: groundY };
        const liftedPos = { x: cupX - (isCompact ? 42 : 52), y: groundY - 90 };

        let tomX = tomatoStart.x;
        let tomY = tomatoStart.y;
        let tomRot = 0;
        let tomAlive = false;
        let tomVib = 0;

        if (t < 0.7) {
          // Sitting inside basket edge
          tomX = tomatoStart.x;
          tomY = tomatoStart.y;
        } else if (t < 1.65) {
          // Tumbling downward toward Genie Cup
          const p = (t - 0.7) / 0.95;
          tomX = tomatoStart.x + (cupHit.x - tomatoStart.x) * p;
          tomY = tomatoStart.y + (cupHit.y - tomatoStart.y) * (p * p);
          tomRot = p * Math.PI * 1.4;
        } else if (t < 2.3) {
          // Bounce off the Genie Cup to the ground beside it
          const p = (t - 1.65) / 0.65;
          tomX = cupHit.x + (tomatoRest.x - cupHit.x) * p;
          tomY = cupHit.y + (tomatoRest.y - cupHit.y) * p - Math.sin(p * Math.PI) * 34;
          tomRot = (1 - p) * 0.8;
          drawSparkleStar(ctx, cupHit.x, cupHit.y, 12 * (1 - p * 0.6), '#FDE047', 1 - p * 0.5);
        } else if (t < 4.1) {
          // Resting on snow while Genie rises
          tomX = tomatoRest.x;
          tomY = tomatoRest.y;
        } else if (t < 5.0) {
          // Genie magically lifts the tomato up to look at it!
          const p = (t - 4.1) / 0.9;
          const ease = 1 - Math.pow(1 - p, 3);
          tomX = tomatoRest.x + (liftedPos.x - tomatoRest.x) * ease;
          tomY = tomatoRest.y + (liftedPos.y - tomatoRest.y) * ease;
          drawSparkleStar(ctx, tomX, tomY - 14, 7, '#FDE047', 0.9);
        } else if (t < 6.4) {
          // Held floating beside the Genie while he aims at basket
          tomX = liftedPos.x;
          tomY = liftedPos.y + Math.sin(elapsed * 4) * 4;
        } else if (t < 7.2) {
          // Gently floats back down beside the other fallen veggies
          const p = (t - 6.4) / 0.8;
          tomX = liftedPos.x + (tomatoRest.x - liftedPos.x) * p;
          tomY = liftedPos.y + (tomatoRest.y - liftedPos.y) * p;
        } else if (t < 8.9) {
          // Vibrates eagerly with the rest!
          tomX = tomatoRest.x;
          tomY = tomatoRest.y;
          tomVib = 3.2;
        } else {
          // POP! Living happy dancing Tomato!
          tomX = tomatoRest.x;
          tomY = tomatoRest.y;
          tomAlive = true;
        }

        // 4. Smoke pours out of Genie Cup -> morphs into Big Friendly Genie!
        if (t >= 2.15 && t < 3.5) {
          const sp = Math.min(1, (t - 2.15) / 0.9);
          drawGenieSmoke(ctx, cupX, cupY - 22, sp, elapsed);
        }

        if (t >= 2.75) {
          const growP = Math.min(1, (t - 2.75) / 1.15);
          // Smooth overshoot pop so Genie genuinely feels like he grows BIGGER!
          const overshoot = growP < 1 ? 1 + Math.sin(growP * Math.PI) * 0.16 : 1;
          const baseGenieScale = isCompact ? 1.18 : 1.38;
          const genieScale = baseGenieScale * growP * overshoot;
          const facing: 1 | -1 = t >= 4.0 && t < 7.2 ? -1 : 1;
          const isCasting = (t >= 5.3 && t < 7.0) || (t >= 8.7 && t < 10.2);
          const holdingUp = t >= 4.1 && t < 6.4;

          drawBigGenie(ctx, cupX, cupY - 28, genieScale, facing, elapsed, isCasting, holdingUp);

          // Magic beam shoots straight from Genie's palm into the vegetable basket!
          if (t >= 5.45 && t < 6.85) {
            drawMagicBeam(ctx, cupX - 30, cupY - 68, basketBaseX + 4, basketBaseY - 4, elapsed);
          }
        }

        // 5. Other vegetables spill out of the basket when hit by Genie's magic!
        const fallenCrew = [
          { kind: 'carrot' as VeggieKind, scarf: '#38BDF8', restX: cx + (isCompact ? 56 : 74) },
          { kind: 'brinjal' as VeggieKind, scarf: '#F472B6', restX: cx + (isCompact ? 98 : 128) },
          { kind: 'leaf' as VeggieKind, scarf: '#FB7185', restX: cx - (isCompact ? 98 : 124) },
        ];

        fallenCrew.forEach((veg, idx) => {
          const dropStart = 6.1 + idx * 0.22;
          const dropDur = 0.85;
          if (t < dropStart) return;

          let vx = veg.restX;
          let vy = groundY;
          let vRot = 0;
          let vVib = 0;
          let vAlive = false;

          if (t < dropStart + dropDur) {
            const p = (t - dropStart) / dropDur;
            vx = basketBaseX + (veg.restX - basketBaseX) * p;
            vy = basketBaseY + (groundY - basketBaseY) * (p * p) - Math.sin(p * Math.PI) * 28;
            vRot = (1 - p) * Math.PI * 1.6;
          } else if (t < 8.9) {
            // Vibrating!
            vVib = 3.2;
            drawSparkleStar(
              ctx,
              vx,
              vy - 24,
              4 + Math.sin(elapsed * 20 + idx) * 2,
              '#FDE047',
              0.8,
            );
          } else {
            // Living dancing vegetables!
            vAlive = true;
            if (t < 9.7) {
              const popP = (t - 8.9) / 0.8;
              drawSparkleStar(ctx, vx, vy - 22, 13 * (1 - popP * 0.4), '#FDE047', 1 - popP);
              drawSparkleStar(ctx, vx + 12, vy - 36, 8 * (1 - popP * 0.4), '#7DD3FC', 1 - popP);
            }
          }

          drawCuteVeggie(
            ctx,
            veg.kind,
            vx,
            vy,
            isCompact ? 1.08 : 1.25,
            vx < cx ? 1 : -1,
            elapsed + idx * 0.8,
            veg.scarf,
            vAlive,
            vAlive,
            vVib,
            vRot,
          );
        });

        // Draw Tomato on top layer when lifted or dancing
        if (t >= 8.9 && t < 9.7) {
          const popP = (t - 8.9) / 0.8;
          drawSparkleStar(ctx, tomX, tomY - 22, 13 * (1 - popP * 0.4), '#FDE047', 1 - popP);
        }
        drawCuteVeggie(
          ctx,
          'tomato',
          tomX,
          tomY,
          isCompact ? 1.12 : 1.3,
          1,
          elapsed,
          '#FCD34D',
          tomAlive,
          tomAlive,
          tomVib,
          tomRot,
        );
      } else if (mode === 1) {
        // Scene 1: Crisp Winter Skate Parade along bottom edge
        drawHarvestBasket(ctx, 48, groundY, 1.05);
        ctx.lineWidth = 2;
        const trailColor = isDark ? 'rgba(224, 242, 254, 0.45)' : 'rgba(14, 116, 144, 0.3)';
        const vScale = isCompact ? 1.1 : 1.35;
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
          drawCuteVeggie(ctx, sk.kind, sk.x, sk.y, vScale, sk.dir, elapsed + sk.phase, sk.scarfColor, true, true);
        }
        drawBigGenie(ctx, width - (isCompact ? 50 : 82), groundY - 20, isCompact ? 0.85 : 1.1, -1, elapsed, true);
      } else if (mode === 2) {
        // Scene 2: Joyful Harvest Hop Conga marching completely across once
        const progress = Math.min(1, elapsed / duration);
        const leadX = -100 + progress * (width + (isCompact ? 260 : 340));
        const vScale = isCompact ? 1.1 : 1.35;
        drawBigGenie(ctx, leadX + 74, groundY - 24, isCompact ? 0.88 : 1.12, 1, elapsed, true);
        VEGGIE_CREW.forEach((v, idx) => {
          const vx = leadX - idx * (isCompact ? 42 : 56);
          drawCuteVeggie(ctx, v.kind, vx, groundY, vScale, 1, elapsed + idx * 0.65, v.scarf, true, true);
          drawMusicNote(
            ctx,
            vx + 6,
            groundY - 40 - ((elapsed * 22 + idx * 12) % 24),
            1,
            isDark ? '#FDE047' : '#0C831F',
            0.88,
          );
        });
      } else if (mode === 3) {
        // Scene 3: Center Starlight Basket Picnic
        ctx.fillStyle = isDark ? 'rgba(15, 23, 42, 0.72)' : 'rgba(255, 255, 255, 0.84)';
        ctx.beginPath();
        ctx.ellipse(cx, groundY + 4, Math.min(cx - 12, 185), 18, 0, 0, Math.PI * 2);
        ctx.fill();

        drawGenieCup(ctx, cx - (isCompact ? 68 : 98), groundY, 1.15, 0, true);
        drawHarvestBasket(ctx, cx, groundY, 1.25);
        drawBigGenie(ctx, cx + (isCompact ? 76 : 112), groundY - 28, isCompact ? 1.05 : 1.25, -1, elapsed, true);

        const offsets = isCompact ? [-106, -42, 42] : [-152, -56, 56, 148];
        VEGGIE_CREW.slice(0, offsets.length).forEach((v, idx) => {
          const vx = cx + offsets[idx];
          drawCuteVeggie(
            ctx,
            v.kind,
            vx,
            groundY,
            isCompact ? 1.05 : 1.22,
            offsets[idx] < 0 ? 1 : -1,
            elapsed + idx * 0.9,
            v.scarf,
            false,
            true,
          );
          drawMusicNote(
            ctx,
            vx + 4,
            groundY - 48 - ((elapsed * 18 + idx * 10) % 22),
            0.9,
            isDark ? '#7DD3FC' : '#0284C7',
            0.82,
          );
        });

        drawSparkleStar(ctx, cx - 50, 48 + Math.sin(elapsed * 2) * 5, 7, '#FDE047', 0.9);
        drawSparkleStar(ctx, cx + 45, 36 + Math.cos(elapsed * 2.3) * 5, 6, '#7DD3FC', 0.9);
      } else if (mode === 4) {
        // Scene 4: Veggie Trampoline Party in center!
        ctx.fillStyle = isDark ? 'rgba(14, 42, 26, 0.76)' : 'rgba(240, 253, 244, 0.9)';
        ctx.beginPath();
        ctx.ellipse(cx, groundY + 4, Math.min(cx - 12, 180), 18, 0, 0, Math.PI * 2);
        ctx.fill();

        // Cozy leafy trampoline pad
        const padBounce = Math.sin(elapsed * 8) * 3;
        ctx.fillStyle = '#15803D';
        fillRoundedRect(ctx, cx - 96, groundY - 12 + padBounce * 0.3, 192, 10, 5);
        ctx.fillStyle = '#4ADE80';
        fillRoundedRect(ctx, cx - 88, groundY - 10 + padBounce * 0.3, 176, 4, 2);

        // Genie cheering & juggling sparkles above
        drawBigGenie(ctx, cx, groundY - 98, isCompact ? 0.96 : 1.12, 1, elapsed, true);
        drawSparkleStar(ctx, cx - 64, 52 + Math.sin(elapsed * 4) * 12, 6, '#FDE047', 0.9);
        drawSparkleStar(ctx, cx + 64, 52 + Math.cos(elapsed * 4) * 12, 6, '#7DD3FC', 0.9);

        VEGGIE_CREW.forEach((v, idx) => {
          const phase = elapsed * 4.6 + idx * 1.1;
          const jump = Math.abs(Math.sin(phase)) * (isCompact ? 56 : 74);
          const vx = cx - (isCompact ? 66 : 78) + idx * (isCompact ? 44 : 52);
          drawCuteVeggie(
            ctx,
            v.kind,
            vx,
            groundY - 12 - jump,
            isCompact ? 1.0 : 1.18,
            idx < 2 ? 1 : -1,
            elapsed + idx,
            v.scarf,
            false,
            true,
            0,
            Math.sin(phase) * 0.25,
          );
          drawMusicNote(ctx, vx + 8, groundY - 54 - jump * 0.6, 0.85, isDark ? '#FDE047' : '#0C831F', 0.82);
        });
      } else {
        // ============================================================
        // SCENE 5: MONSTER ATTACKS -> GRABS TOMATO -> OTHERS CRY & PRAY ->
        // GENIE ARRIVES, FIGHTS MONSTER & SAVES ALL VEGETABLES! (15.5s)
        // ============================================================
        const t = Math.min(elapsed, duration);

        // Center snow stage disc
        ctx.fillStyle = isDark ? 'rgba(30, 18, 44, 0.78)' : 'rgba(255, 255, 255, 0.9)';
        ctx.beginPath();
        ctx.ellipse(cx, groundY + 4, Math.min(cx - 10, 198), 20, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle =
          t >= 6.8 && t < 9.8
            ? 'rgba(253, 224, 71, 0.55)'
            : isDark
              ? 'rgba(192, 132, 252, 0.36)'
              : 'rgba(126, 34, 206, 0.22)';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        const mScale = isCompact ? 1.02 : 1.22;
        const vScale = isCompact ? 1.0 : 1.16;

        // Monster position timeline
        const monsterHomeX = cx + (isCompact ? 82 : 108);
        let monsterX = width + 70;
        let monsterY = groundY;
        let monsterRot = 0;
        let monsterHolding = false;
        let monsterHurt = false;

        if (t < 1.8) {
          // Monster stomps in from right side
          const p = t / 1.8;
          const ease = 1 - Math.pow(1 - p, 2);
          monsterX = width + 70 + (monsterHomeX - (width + 70)) * ease;
        } else if (t < 6.8) {
          // Holding Tomato!
          monsterX = monsterHomeX;
          monsterHolding = true;
        } else if (t < 9.1) {
          // Battle shake & knockback!
          monsterHolding = true;
          monsterHurt = Math.sin(elapsed * 22) > 0;
          monsterX = monsterHomeX + Math.sin(elapsed * 28) * 6;
        } else if (t < 10.6) {
          // Genie mega-blast sends Monster flying off to the right!
          const p = (t - 9.1) / 1.5;
          monsterHurt = true;
          monsterX = monsterHomeX + p * (width * 0.72 + 120);
          monsterY = groundY - Math.sin(p * Math.PI) * 58;
          monsterRot = p * Math.PI * 3.4;
        }

        // Remaining 3 veggies huddle left, cry, pray, then celebrate!
        const isScared = t >= 1.6 && t < 9.8;
        const isCrying = t >= 2.0 && t < 9.4;
        const isPraying = t >= 3.4 && t < 5.8;
        const isCheering = t >= 10.8;

        const leftBaseX = cx - (isCompact ? 108 : 138);
        const crewOffsets = isCompact ? [0, 34, 68] : [0, 44, 88];
        const threeCrew: { kind: VeggieKind; scarf: string }[] = [
          { kind: 'carrot', scarf: '#38BDF8' },
          { kind: 'brinjal', scarf: '#F472B6' },
          { kind: 'leaf', scarf: '#FB7185' },
        ];

        // Golden prayer light rays rising upward to call the Genie!
        if (isPraying) {
          const prayP = Math.sin(((t - 3.4) / 2.4) * Math.PI);
          ctx.save();
          ctx.globalAlpha = 0.25 + prayP * 0.35;
          ctx.fillStyle = '#FDE047';
          ctx.beginPath();
          ctx.moveTo(leftBaseX - 18, groundY);
          ctx.lineTo(leftBaseX + crewOffsets[2] + 18, groundY);
          ctx.lineTo(leftBaseX + crewOffsets[2] + 44, 18);
          ctx.lineTo(leftBaseX - 42, 18);
          ctx.closePath();
          ctx.fill();
          ctx.restore();

          // Tiny glowing Genie Cup beacon calling him from above!
          drawGenieCup(ctx, leftBaseX + crewOffsets[1], 48 + Math.sin(elapsed * 5) * 4, 0.72, Math.sin(elapsed * 10) * 0.1, true);
          drawSparkleStar(ctx, leftBaseX + 10, groundY - 52 - ((elapsed * 32) % 36), 5.5, '#FDE047', 0.9);
          drawSparkleStar(ctx, leftBaseX + crewOffsets[2] - 8, groundY - 48 - ((elapsed * 38 + 14) % 36), 5, '#7DD3FC', 0.9);
        }

        // Draw the 3 friends (Carrot, Brinjal, Leaf)
        threeCrew.forEach((v, idx) => {
          const spreadShift = isScared ? -6 : isCheering ? 8 : 0;
          const vx = leftBaseX + crewOffsets[idx] + spreadShift;
          const cheerJump = isCheering ? Math.abs(Math.sin(elapsed * 7.5 + idx * 1.1)) * 18 : 0;
          drawCuteVeggie(
            ctx,
            v.kind,
            vx,
            groundY - cheerJump,
            vScale,
            1,
            elapsed + idx * 0.7,
            v.scarf,
            isCheering,
            true,
            isCrying ? 1.5 : 0,
          );
          if (isCrying) {
            drawCryingTears(ctx, vx, groundY - 12 * vScale, vScale, elapsed + idx * 0.4);
          }
          if (isCheering) {
            drawHeart(ctx, vx + (idx % 2 === 0 ? -8 : 8), groundY - 44 - cheerJump * 0.7, 5, '#FB7185');
          }
        });

        // Genie swoops in (5.2s+), fights Monster (6.8-9.8s), celebrates (10.8s+)
        if (t >= 5.2) {
          const genieHeroX = cx - (isCompact ? 4 : 6);
          const genieTargetY = groundY - (isCompact ? 34 : 42);
          let gx = genieHeroX;
          let gy = genieTargetY;
          let gScale = isCompact ? 1.05 : 1.28;
          const isFighting = t >= 6.6 && t < 9.9;

          if (t < 6.4) {
            const p = (t - 5.2) / 1.2;
            const ease = 1 - Math.pow(1 - p, 3);
            gx = leftBaseX + (genieHeroX - leftBaseX) * ease;
            gy = 24 + (genieTargetY - 24) * ease;
            gScale = (isCompact ? 1.05 : 1.28) * (0.35 + ease * 0.65);
            drawGenieSmoke(ctx, gx, gy + 10, 1 - p * 0.5, elapsed);
          } else if (isFighting) {
            gx = genieHeroX + Math.sin(elapsed * 20) * 4;
          }

          drawBigGenie(ctx, gx, gy, gScale, 1, elapsed, isFighting || isCheering, isFighting);

          // EPIC magic clash beams between Genie & Monster!
          if (isFighting && t < 9.6) {
            drawMagicBeam(ctx, gx + 28, gy - 32, monsterX - 18, groundY - 38, elapsed);
            // Comic starburst impact spark in the middle
            const midX = (gx + monsterX) / 2 + Math.sin(elapsed * 24) * 5;
            const midY = groundY - 38 + Math.cos(elapsed * 26) * 4;
            const flashSize = t >= 8.9 ? 20 : 12 + Math.sin(elapsed * 30) * 4;
            drawSparkleStar(ctx, midX, midY, flashSize, '#FDE047', 0.98);
            drawSparkleStar(ctx, midX, midY, flashSize * 0.62, '#FFFFFF', 0.95);
            if (t < 8.9) {
              drawSparkleStar(ctx, monsterX - 24, groundY - 26, 7, '#C084FC', 0.85);
            }
          }
        }

        // Monster drawn during entry, grab, fight, and flying defeat
        if (t < 10.6) {
          drawMonster(ctx, monsterX, monsterY, mScale, -1, elapsed, monsterHolding, monsterHurt, monsterRot);
          if (monsterHurt && t >= 9.0) {
            drawSparkleStar(ctx, monsterX - 10, monsterY - 58 * mScale, 6, '#FDE047', 0.9);
            drawSparkleStar(ctx, monsterX + 14, monsterY - 52 * mScale, 5, '#FFFFFF', 0.9);
          }
        }

        // Captured Tomato -> floats down safely when Monster is defeated -> cheers!
        const tomatoSafeX = cx + (isCompact ? 62 : 82);
        let tomX = cx - 4;
        let tomY = groundY;
        let tomRot = 0;
        let tomCry = false;
        let tomCheer = false;

        if (t < 1.8) {
          tomX = cx + (isCompact ? 18 : 26);
          tomY = groundY;
        } else if (t < 9.1) {
          // Held high in Monster's waving claw!
          tomX = monsterX - 26 * mScale;
          tomY = monsterY - 40 * mScale + Math.sin(elapsed * 12) * 3;
          tomRot = Math.sin(elapsed * 14) * 0.28;
          tomCry = true;
        } else if (t < 10.8) {
          // Rescued! Gently floats down on golden sparkle trail!
          const p = (t - 9.1) / 1.7;
          const ease = 1 - Math.pow(1 - p, 2);
          const startX = monsterHomeX - 26 * mScale;
          const startY = groundY - 40 * mScale;
          tomX = startX + (tomatoSafeX - startX) * ease;
          tomY = startY + (groundY - startY) * ease - Math.sin(p * Math.PI) * 26;
          tomRot = (1 - p) * 0.5;
          drawSparkleStar(ctx, tomX, tomY - 12, 8, '#FDE047', 0.9);
        } else {
          // Happy safe Tomato celebrating!
          tomX = tomatoSafeX;
          const hop = Math.abs(Math.sin(elapsed * 7.5)) * 18;
          tomY = groundY - hop;
          tomCheer = true;
          drawHeart(ctx, tomX, tomY - 38, 6, '#FB7185');
        }

        drawCuteVeggie(ctx, 'tomato', tomX, tomY, vScale * 1.05, tomCheer ? -1 : 1, elapsed, '#FCD34D', tomCheer, true, tomCry ? 1.8 : 0, tomRot);
        if (tomCry) {
          drawCryingTears(ctx, tomX, tomY - 12 * vScale, vScale, elapsed);
        }
        if (isCheering) {
          drawMusicNote(ctx, cx - 22, 46 + Math.sin(elapsed * 3.5) * 6, 1, isDark ? '#FDE047' : '#0C831F', 0.9);
          drawMusicNote(ctx, cx + 44, 52 + Math.cos(elapsed * 3.5) * 6, 0.95, isDark ? '#7DD3FC' : '#0284C7', 0.9);
        }
      }
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [visible, theme, mode, isCenterStage]);

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none">
      {isCenterStage ? (
        <div aria-hidden="true" className="fixed inset-0 flex items-center justify-center p-3 pointer-events-none">
          <canvas
            ref={canvasRef}
            className="w-[94vw] max-w-[440px] h-[270px] rounded-2xl pointer-events-none"
          />
        </div>
      ) : (
        <canvas
          aria-hidden="true"
          ref={canvasRef}
          className="fixed bottom-0 left-0 right-0 w-full h-[160px] pointer-events-none"
        />
      )}

      {/* Always-accessible floating controls while idle animations play */}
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
                  ? 'bg-[#0F2736]/95 text-[#7DD3FC] border-[#7DD3FC]/45 hover:bg-[#143347]'
                  : 'bg-[#1F2937]/95 text-[#E5E7EB] border-white/20 hover:bg-[#374151]'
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
                  ? 'bg-[#0F2736]/95 text-[#4ADE80] border-[#4ADE80]/45 hover:bg-[#143347]'
                  : 'bg-[#1F2937]/95 text-[#E5E7EB] border-white/20 hover:bg-[#374151]'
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
              aria-label="Turn cartoon animations off"
              title="Turn off cartoon animations"
              onClick={(e) => {
                e.stopPropagation();
                onDisableAnimations();
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-semibold shadow-lg border bg-[#1F2937]/95 text-[#E5E7EB] border-white/20 hover:bg-[#374151] transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#FDE047]" aria-hidden="true" />
              <span>Off</span>
            </button>
          )}
        </div>
      )}

      {/* Clean single-line idle notice pill, auto-hides after 2.4s */}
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
