import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type VeggieKind3D = 'tomato' | 'carrot' | 'brinjal' | 'leaf';
export type PerformanceTier = 'low' | 'mid' | 'high';

let cachedSoftwareGl: boolean | null = null;
let cachedTier: PerformanceTier | null = null;

/** Cached software WebGL check (runs once per session). */
export function detectSoftwareWebGL(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  if (typeof document === 'undefined') {
    cachedSoftwareGl = true;
    return true;
  }
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    cachedSoftwareGl = true;
  }
  return cachedSoftwareGl;
}

/** Adaptive device tier so cinema-grade 3D stays silky on phones and desktops. */
export function getPerformanceTier(): PerformanceTier {
  if (cachedTier) return cachedTier;
  if (detectSoftwareWebGL()) {
    cachedTier = 'low';
    return cachedTier;
  }
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
  const mem =
    typeof navigator !== 'undefined' && 'deviceMemory' in navigator
      ? Number((navigator as Navigator & { deviceMemory?: number }).deviceMemory || 4)
      : 4;
  const isMobile =
    typeof window !== 'undefined' &&
    (window.innerWidth < 768 || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || ''));

  if (cores <= 2 || mem <= 2) {
    cachedTier = 'low';
  } else if (isMobile || cores <= 4 || mem <= 4) {
    cachedTier = 'mid';
  } else {
    cachedTier = 'high';
  }
  return cachedTier;
}

/** Studio PBR renderer with ACES Filmic tone mapping & PCFShadowMap. */
export function createStudioRenderer(
  width: number,
  height: number,
  tier: PerformanceTier,
  alpha = true,
): THREE.WebGLRenderer {
  const isLow = tier === 'low';
  const renderer = new THREE.WebGLRenderer({
    antialias: !isLow,
    alpha,
    powerPreference: tier === 'high' ? 'high-performance' : 'default',
    stencil: false,
    depth: true,
    preserveDrawingBuffer: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.16;
  const maxDpr = tier === 'high' ? 1.75 : tier === 'mid' ? 1.35 : 1;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
  renderer.setSize(width, height, false);
  renderer.shadowMap.enabled = tier === 'high';
  if (tier === 'high') {
    renderer.shadowMap.type = THREE.PCFShadowMap;
  }
  renderer.setClearColor(0x000000, alpha ? 0 : 1);
  return renderer;
}

/** Procedural RoomEnvironment reflection map for lifelike studio highlights. */
export function buildStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.035).texture;
  pmrem.dispose();
  return envTex;
}

// --- Singleton Procedural PBR Texture Cache (generated once per session) ---
interface SharedTextures {
  tomatoMap: THREE.CanvasTexture;
  tomatoBump: THREE.CanvasTexture;
  tomatoRough: THREE.CanvasTexture;
  carrotMap: THREE.CanvasTexture;
  carrotBump: THREE.CanvasTexture;
  brinjalMap: THREE.CanvasTexture;
  brinjalRough: THREE.CanvasTexture;
  cabbageMap: THREE.CanvasTexture;
  cabbageBump: THREE.CanvasTexture;
  wickerMap: THREE.CanvasTexture;
  wickerBump: THREE.CanvasTexture;
  brassMap: THREE.CanvasTexture;
  brassRough: THREE.CanvasTexture;
  furMap: THREE.CanvasTexture;
  furBump: THREE.CanvasTexture;
  turbanBump: THREE.CanvasTexture;
  smokeWispsTex: THREE.CanvasTexture;
  star4Tex: THREE.CanvasTexture;
  contactShadowTex: THREE.CanvasTexture;
  glowFlareTex: THREE.CanvasTexture;
}

let cachedTextures: SharedTextures | null = null;

function makeCanvasTexture(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  isColor: boolean,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(4, Math.max(1, maxAniso));
  tex.needsUpdate = true;
  return tex;
}

function getSharedTextures(maxAniso: number, isLow: boolean): SharedTextures {
  if (cachedTextures) return cachedTextures;
  const S = isLow ? 256 : 512;
  const B = isLow ? 128 : 256;

  const hash = (n: number) => {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };

  // Heirloom glossy red tomato skin matching reference image
  const tomatoMap = makeCanvasTexture(
    S,
    (ctx, s) => {
      const g = ctx.createLinearGradient(0, 0, 0, s);
      g.addColorStop(0, '#a81911');
      g.addColorStop(0.18, '#df291c');
      g.addColorStop(0.55, '#eb3a24');
      g.addColorStop(0.88, '#c21e14');
      g.addColorStop(1, '#8c140c');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
      // Soft organic lobes & micro ripening specks
      for (let i = 0; i < 6; i += 1) {
        const x = (i / 6) * s;
        const lg = ctx.createLinearGradient(x, 0, x + s / 6, 0);
        lg.addColorStop(0, 'rgba(65,6,4,0.18)');
        lg.addColorStop(0.5, 'rgba(255,195,150,0.09)');
        lg.addColorStop(1, 'rgba(65,6,4,0.18)');
        ctx.fillStyle = lg;
        ctx.fillRect(x, 0, s / 6, s);
      }
      for (let i = 0; i < 360; i += 1) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,165,105,0.06)' : 'rgba(90,10,8,0.06)';
        ctx.beginPath();
        ctx.arc(hash(i) * s, hash(i + 500) * s, 2 + hash(i + 900) * (s * 0.025), 0, Math.PI * 2);
        ctx.fill();
      }
    },
    true,
    maxAniso,
  );

  const tomatoBump = makeCanvasTexture(
    B,
    (ctx, s) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 75; i += 1) {
        const x = hash(i + 300) * s;
        const y = hash(i + 700) * s;
        const r = 1.6 + hash(i + 1100) * 3.2;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, '#f5f5f5');
        g.addColorStop(1, '#808080');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    false,
    maxAniso,
  );

  const tomatoRough = makeCanvasTexture(
    B,
    (ctx, s) => {
      ctx.fillStyle = '#424242';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 75; i += 1) {
        ctx.fillStyle = '#0c0c0c';
        ctx.beginPath();
        ctx.arc(hash(i + 300) * s, hash(i + 700) * s, 1.8 + hash(i + 1100) * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    false,
    maxAniso,
  );

  // Vivid orange organic carrot skin with horizontal root striations
  const carrotMap = makeCanvasTexture(
    S,
    (ctx, s) => {
      const g = ctx.createLinearGradient(0, 0, 0, s);
      g.addColorStop(0, '#b94812');
      g.addColorStop(0.18, '#ef6d1f');
      g.addColorStop(0.6, '#f67f28');
      g.addColorStop(1, '#c94c10');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 5) {
        const a = 0.08 + hash(y) * 0.14;
        ctx.fillStyle = y % 10 === 0 ? `rgba(105,34,6,${a})` : `rgba(255,215,155,${a * 0.5})`;
        ctx.fillRect(0, y, s, 2);
      }
      for (let i = 0; i < 95; i += 1) {
        ctx.fillStyle = 'rgba(85,26,6,0.26)';
        ctx.fillRect(hash(i + 100) * s, hash(i + 600) * s, 12 + hash(i + 1200) * 26, 2);
      }
    },
    true,
    maxAniso,
  );

  const carrotBump = makeCanvasTexture(
    B,
    (ctx, s) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 5) {
        ctx.fillStyle = y % 10 === 0 ? '#4e4e4e' : '#b2b2b2';
        ctx.fillRect(0, y, s, 2);
      }
    },
    false,
    maxAniso,
  );

  // Satin deep eggplant / brinjal purple
  const brinjalMap = makeCanvasTexture(
    S,
    (ctx, s) => {
      const g = ctx.createLinearGradient(0, 0, 0, s);
      g.addColorStop(0, '#2a0d3b');
      g.addColorStop(0.32, '#4d1968');
      g.addColorStop(0.7, '#3f1258');
      g.addColorStop(1, '#1b0626');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 200; i += 1) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(205,155,255,0.05)' : 'rgba(15,2,24,0.09)';
        ctx.beginPath();
        ctx.arc(hash(i + 40) * s, hash(i + 440) * s, 5 + hash(i) * 12, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    true,
    maxAniso,
  );

  const brinjalRough = makeCanvasTexture(
    B,
    (ctx, s) => {
      ctx.fillStyle = '#2c2c2c';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 60; i += 1) {
        ctx.fillStyle = '#101010';
        ctx.beginPath();
        ctx.arc(hash(i + 800) * s, hash(i + 900) * s, 2 + hash(i) * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    false,
    maxAniso,
  );

  // Fresh green layered cabbage texture (matching reference image!)
  const cabbageMap = makeCanvasTexture(
    S,
    (ctx, s) => {
      const g = ctx.createRadialGradient(s * 0.5, s * 0.5, s * 0.08, s * 0.5, s * 0.5, s * 0.6);
      g.addColorStop(0, '#a3d96b');
      g.addColorStop(0.45, '#68b03b');
      g.addColorStop(0.85, '#468627');
      g.addColorStop(1, '#2f5f19');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
      // Crinkled pale-lime cabbage ribs/veins
      ctx.strokeStyle = 'rgba(218, 245, 175, 0.55)';
      for (let i = 0; i < 12; i += 1) {
        const y = (i / 12) * s;
        ctx.lineWidth = s * 0.012;
        ctx.beginPath();
        ctx.moveTo(s * 0.5, s);
        ctx.quadraticCurveTo(s * (0.15 + hash(i) * 0.7), y, s * hash(i + 20), y - s * 0.08);
        ctx.stroke();
      }
      // Subtle crinkled leaf mottling
      for (let i = 0; i < 240; i += 1) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(220,250,180,0.08)' : 'rgba(30,75,18,0.12)';
        ctx.beginPath();
        ctx.arc(hash(i + 77) * s, hash(i + 777) * s, 4 + hash(i) * 14, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    true,
    maxAniso,
  );

  const cabbageBump = makeCanvasTexture(
    B,
    (ctx, s) => {
      ctx.fillStyle = '#787878';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#ececec';
      for (let i = 0; i < 12; i += 1) {
        ctx.lineWidth = s * 0.02;
        ctx.beginPath();
        ctx.moveTo(s * 0.5, s);
        ctx.quadraticCurveTo(s * (0.15 + hash(i) * 0.7), (i / 12) * s, s * hash(i + 20), 0);
        ctx.stroke();
      }
      for (let i = 0; i < 180; i += 1) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(220,220,220,0.16)' : 'rgba(40,40,40,0.16)';
        ctx.beginPath();
        ctx.arc(hash(i + 9) * s, hash(i + 99) * s, 3 + hash(i) * 8, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    false,
    maxAniso,
  );

  // Raw natural rattan wicker weave (warm honey-to-umber, matching reference basket!)
  const wickerMap = makeCanvasTexture(
    S,
    (ctx, s) => {
      ctx.fillStyle = '#4e3116';
      ctx.fillRect(0, 0, s, s);
      const step = Math.round(s / 18);
      for (let y = 0; y < s; y += step) {
        for (let x = 0; x < s; x += step) {
          const alt = ((x + y) / step) % 2 === 0;
          const g = ctx.createLinearGradient(x, y, x + (alt ? 0 : step), y + (alt ? step : 0));
          g.addColorStop(0, '#5a3a1c');
          g.addColorStop(0.45, alt ? '#cfa067' : '#b8864c');
          g.addColorStop(1, '#442a12');
          ctx.fillStyle = g;
          ctx.fillRect(x + 1, y + 1, step - 2, step - 2);
        }
      }
    },
    true,
    maxAniso,
    3,
    1.5,
  );

  const wickerBump = makeCanvasTexture(
    B,
    (ctx, s) => {
      ctx.fillStyle = '#303030';
      ctx.fillRect(0, 0, s, s);
      const step = Math.round(s / 18);
      for (let y = 0; y < s; y += step) {
        for (let x = 0; x < s; x += step) {
          const g = ctx.createLinearGradient(x, y, x, y + step);
          g.addColorStop(0, '#202020');
          g.addColorStop(0.5, '#f2f2f2');
          g.addColorStop(1, '#202020');
          ctx.fillStyle = g;
          ctx.fillRect(x + 1, y + 1, step - 2, step - 2);
        }
      }
    },
    false,
    maxAniso,
    3,
    1.5,
  );

  // Antique tarnished olive-brass mortar goblet texture (matching reference image!)
  const brassMap = makeCanvasTexture(
    B,
    (ctx, s) => {
      const g = ctx.createLinearGradient(0, 0, 0, s);
      g.addColorStop(0, '#9e7d3c');
      g.addColorStop(0.35, '#8c6f33');
      g.addColorStop(0.7, '#6b5324');
      g.addColorStop(1, '#4e3c18');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 320; i += 1) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(218,186,108,0.12)' : 'rgba(32,22,8,0.18)';
        ctx.beginPath();
        ctx.arc(hash(i + 5) * s, hash(i + 55) * s, 2 + hash(i) * 9, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    true,
    maxAniso,
  );

  const brassRough = makeCanvasTexture(
    B,
    (ctx, s) => {
      ctx.fillStyle = '#5c5c5c';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 200; i += 1) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(165,165,165,0.45)' : 'rgba(48,48,48,0.45)';
        ctx.beginPath();
        ctx.arc(hash(i + 150) * s, hash(i + 350) * s, 3 + hash(i) * 10, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    false,
    maxAniso,
  );

  const furMap = makeCanvasTexture(
    S,
    (ctx, s) => {
      ctx.fillStyle = '#2d1250';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 1400; i += 1) {
        const x = hash(i) * s;
        const y = hash(i + 900) * s;
        ctx.strokeStyle = i % 3 === 0 ? '#5b21b6' : i % 3 === 1 ? '#3b0764' : '#1e1038';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (hash(i + 40) - 0.5) * 8, y + 10 + hash(i + 80) * 14);
        ctx.stroke();
      }
    },
    true,
    maxAniso,
  );

  const furBump = makeCanvasTexture(
    B,
    (ctx, s) => {
      ctx.fillStyle = '#606060';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 1000; i += 1) {
        const x = hash(i) * s;
        const y = hash(i + 900) * s;
        ctx.strokeStyle = i % 2 === 0 ? '#dcdcdc' : '#2a2a2a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (hash(i + 40) - 0.5) * 6, y + 8 + hash(i + 80) * 10);
        ctx.stroke();
      }
    },
    false,
    maxAniso,
  );

  // Subtle pleated white silk turban weave bump
  const turbanBump = makeCanvasTexture(
    B,
    (ctx, s) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 10) {
        const g = ctx.createLinearGradient(0, y, 0, y + 10);
        g.addColorStop(0, '#444444');
        g.addColorStop(0.5, '#efefef');
        g.addColorStop(1, '#444444');
        ctx.fillStyle = g;
        ctx.fillRect(0, y, s, 10);
      }
    },
    false,
    maxAniso,
  );

  // Soft swirling cyan-white smoke wisp texture for Genie's magical tail
  const smokeWispsTex = makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.clearRect(0, 0, s, s);
      const g = ctx.createRadialGradient(s * 0.5, s * 0.5, 4, s * 0.5, s * 0.5, s * 0.48);
      g.addColorStop(0, 'rgba(215, 248, 255, 0.92)');
      g.addColorStop(0.4, 'rgba(92, 200, 245, 0.55)');
      g.addColorStop(0.75, 'rgba(56, 178, 232, 0.16)');
      g.addColorStop(1, 'rgba(56, 178, 232, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
    },
    true,
    maxAniso,
  );

  // Crisp 4-point golden diamond star sparkle (matches reference image exactly!)
  const star4Tex = makeCanvasTexture(
    128,
    (ctx, s) => {
      ctx.clearRect(0, 0, s, s);
      const cx = s / 2;
      const cy = s / 2;
      const outer = s * 0.46;
      const inner = s * 0.1;
      const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, outer);
      grad.addColorStop(0, 'rgba(255, 255, 240, 1)');
      grad.addColorStop(0.4, 'rgba(255, 232, 138, 0.95)');
      grad.addColorStop(1, 'rgba(255, 210, 90, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(cx, cy - outer);
      ctx.quadraticCurveTo(cx + inner * 0.4, cy - inner * 0.4, cx + outer, cy);
      ctx.quadraticCurveTo(cx + inner * 0.4, cy + inner * 0.4, cx, cy + outer);
      ctx.quadraticCurveTo(cx - inner * 0.4, cy + inner * 0.4, cx - outer, cy);
      ctx.quadraticCurveTo(cx - inner * 0.4, cy - inner * 0.4, cx, cy - outer);
      ctx.closePath();
      ctx.fill();
    },
    true,
    maxAniso,
  );

  const contactShadowTex = makeCanvasTexture(
    128,
    (ctx, s) => {
      const g = ctx.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
      g.addColorStop(0, 'rgba(0,0,0,0.58)');
      g.addColorStop(0.48, 'rgba(0,0,0,0.24)');
      g.addColorStop(0.78, 'rgba(0,0,0,0.06)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
    },
    true,
    maxAniso,
  );

  const glowFlareTex = makeCanvasTexture(
    128,
    (ctx, s) => {
      const g = ctx.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
      g.addColorStop(0, 'rgba(255,255,245,1)');
      g.addColorStop(0.28, 'rgba(255,232,128,0.85)');
      g.addColorStop(0.62, 'rgba(72,198,248,0.28)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
    },
    true,
    maxAniso,
  );

  cachedTextures = {
    tomatoMap,
    tomatoBump,
    tomatoRough,
    carrotMap,
    carrotBump,
    brinjalMap,
    brinjalRough,
    cabbageMap,
    cabbageBump,
    wickerMap,
    wickerBump,
    brassMap,
    brassRough,
    furMap,
    furBump,
    turbanBump,
    smokeWispsTex,
    star4Tex,
    contactShadowTex,
    glowFlareTex,
  };
  return cachedTextures;
}

export interface StudioAssetLibrary {
  textures: SharedTextures;
  goldMat: THREE.Material;
  antiqueBrassMat: THREE.Material;
  emeraldJewelMat: THREE.Material;
  darkEyeMat: THREE.Material;
  irisBrownMat: THREE.Material;
  scleraMat: THREE.Material;
  whiteGlintMat: THREE.Material;
  mouthInteriorMat: THREE.Material;
  tongueMat: THREE.Material;
  stemMat: THREE.Material;
  brightStemMat: THREE.Material;
  wickerMat: THREE.Material;
  dewDropMat: THREE.Material;
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
  dispose: () => void;
}

export function createAssetLibrary(maxAniso: number, tier: PerformanceTier): StudioAssetLibrary {
  const isLow = tier === 'low';
  const textures = getSharedTextures(maxAniso, isLow);
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const goldMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xdfb24e,
      metalness: 0.94,
      roughness: 0.24,
      roughnessMap: textures.brassRough,
      clearcoat: isLow ? 0 : 0.35,
    }),
  );

  // Authentic aged antique brass for the Genie mortar-chalice
  const antiqueBrassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: textures.brassMap,
      roughnessMap: textures.brassRough,
      metalness: 0.88,
      roughness: 0.82,
      bumpMap: textures.brassRough,
      bumpScale: 0.015,
    }),
  );

  const emeraldJewelMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x10b981,
      metalness: 0.12,
      roughness: 0.04,
      clearcoat: 1.0,
      emissive: 0x047857,
      emissiveIntensity: 0.6,
    }),
  );

  const darkEyeMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0b0a0a,
      roughness: 0.03,
      metalness: 0.02,
      clearcoat: 1.0,
    }),
  );

  // Warm hazel-brown iris ring around big glossy pupils (matches reference eyes!)
  const irisBrownMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c341a,
      roughness: 0.16,
      metalness: 0.05,
    }),
  );

  const scleraMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xfbfaf6,
      roughness: 0.08,
      clearcoat: 1.0,
    }),
  );

  const whiteGlintMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const mouthInteriorMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x3b0f14 }));
  const tongueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe26d75, roughness: 0.6 }));

  const stemMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x265924, roughness: 0.56, metalness: 0.0 }),
  );
  const brightStemMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4b8d32, roughness: 0.52, metalness: 0.0 }),
  );

  const wickerMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.wickerMap,
      bumpMap: textures.wickerBump,
      bumpScale: 0.045,
      roughness: 0.88,
      metalness: 0.0,
    }),
  );

  const dewDropMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.02,
      transparent: true,
      opacity: 0.72,
      clearcoat: 1.0,
    }),
  );

  return {
    textures,
    goldMat,
    antiqueBrassMat,
    emeraldJewelMat,
    darkEyeMat,
    irisBrownMat,
    scleraMat,
    whiteGlintMat,
    mouthInteriorMat,
    tongueMat,
    stemMat,
    brightStemMat,
    wickerMat,
    dewDropMat,
    trackGeo,
    trackMat,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

export type AssetLib = StudioAssetLibrary;

export function makeContactShadow(lib: AssetLib, radius: number): THREE.Mesh {
  const geo = lib.trackGeo(new THREE.PlaneGeometry(radius * 2, radius * 2));
  const mat = lib.trackMat(
    new THREE.MeshBasicMaterial({
      map: lib.textures.contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.68,
    }),
  );
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.01;
  return mesh;
}

/** Vertex-displaced organic heirloom tomato geometry. */
function buildHeirloomTomatoGeo(lib: AssetLib): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.43, 34, 28);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const rXZ = Math.hypot(x, z);
    const ang = Math.atan2(z, x);
    const lobe = 1 + 0.068 * Math.cos(ang * 6) * Math.min(1, rXZ / 0.3);
    x *= lobe;
    z *= lobe;
    y *= 0.8;
    if (y > 0.17 && rXZ < 0.19) y -= (1 - rXZ / 0.19) * 0.11;
    if (y < -0.24 && rXZ < 0.16) y += (1 - rXZ / 0.16) * 0.04;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return lib.trackGeo(geo);
}

/** Organic tapered carrot root matching reference image. */
function buildCarrotGeo(lib: AssetLib): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.001, -0.44),
    new THREE.Vector2(0.055, -0.35),
    new THREE.Vector2(0.13, -0.18),
    new THREE.Vector2(0.21, 0.06),
    new THREE.Vector2(0.26, 0.25),
    new THREE.Vector2(0.26, 0.37),
    new THREE.Vector2(0.2, 0.43),
    new THREE.Vector2(0.001, 0.44),
  ];
  const geo = new THREE.LatheGeometry(pts, 28);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ridge = 1 + Math.sin(y * 30) * 0.022;
    pos.setXYZ(i, x * ridge, y, z * ridge);
  }
  geo.computeVertexNormals();
  return lib.trackGeo(geo);
}

/** Smooth plump pear-shaped royal purple brinjal matching reference image. */
function buildBrinjalGeo(lib: AssetLib): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.001, -0.39),
    new THREE.Vector2(0.22, -0.36),
    new THREE.Vector2(0.35, -0.2),
    new THREE.Vector2(0.34, 0.0),
    new THREE.Vector2(0.25, 0.2),
    new THREE.Vector2(0.18, 0.34),
    new THREE.Vector2(0.11, 0.42),
    new THREE.Vector2(0.001, 0.44),
  ];
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.computeVertexNormals();
  return lib.trackGeo(geo);
}

export interface VeggieRig3D {
  root: THREE.Group;
  body: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  face: THREE.Group;
  leftEye: THREE.Group;
  rightEye: THREE.Group;
  leftLid: THREE.Mesh;
  rightLid: THREE.Mesh;
  leftBrow: THREE.Mesh;
  rightBrow: THREE.Mesh;
  mouthGroup: THREE.Group;
  tongue: THREE.Mesh;
  tears: THREE.Mesh[];
  shadow: THREE.Mesh;
  squash: number;
  squashVel: number;
  blinkTimer: number;
  blinkPhase: number;
}

/**
 * Photorealistic Pixar-style vegetable character matching the reference image exactly:
 * NO scarves, NO clunky brown boots, NO white mittens! Matching organic vine limbs with
 * cute 5-finger open hands, dainty toes, big hazel-ringed eyes, and open joyful smile with tongue.
 */
export function createVeggieRig(
  lib: AssetLib,
  kind: VeggieKind3D,
  _unusedScarfHex = 0,
  seedOffset = 0,
): VeggieRig3D {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.47;
  root.add(body);

  const shadow = makeContactShadow(lib, 0.48);
  root.add(shadow);

  let faceZ = 0.4;
  let faceY = 0.01;
  let lidColor = 0xb51c12;
  let armX = 0.39;
  let limbHex = 0xa8381d;

  if (kind === 'tomato') {
    lidColor = 0xb91d14;
    limbHex = 0xa33118;
    const mat = lib.trackMat(
      new THREE.MeshPhysicalMaterial({
        map: lib.textures.tomatoMap,
        bumpMap: lib.textures.tomatoBump,
        bumpScale: 0.014,
        roughnessMap: lib.textures.tomatoRough,
        roughness: 0.85,
        metalness: 0.0,
        clearcoat: 0.88,
        clearcoatRoughness: 0.11,
      }),
    );
    const mesh = new THREE.Mesh(buildHeirloomTomatoGeo(lib), mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    body.add(mesh);

    // Subtle dewdrops
    const dropGeo = lib.trackGeo(new THREE.SphereGeometry(0.018, 7, 7));
    [[0.25, 0.15, 0.33], [-0.27, 0.1, 0.3]].forEach(([dx, dy, dz]) => {
      const d = new THREE.Mesh(dropGeo, lib.dewDropMat);
      d.position.set(dx, dy, dz);
      d.scale.set(0.95, 1.25, 0.65);
      body.add(d);
    });

    // Bright spiky 5-point calyx + slender curved stem (reference tomato!)
    const calyxGroup = new THREE.Group();
    calyxGroup.position.y = 0.27;
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const sepalCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(Math.cos(a) * 0.13, 0.06, Math.sin(a) * 0.13),
        new THREE.Vector3(Math.cos(a) * 0.25, 0.01, Math.sin(a) * 0.25),
      ]);
      calyxGroup.add(
        new THREE.Mesh(
          lib.trackGeo(new THREE.TubeGeometry(sepalCurve, 8, 0.022, 6, false)),
          lib.brightStemMat,
        ),
      );
    }
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.02, 0),
      new THREE.Vector3(0.02, 0.11, 0.01),
      new THREE.Vector3(0.08, 0.21, -0.03),
    ]);
    calyxGroup.add(
      new THREE.Mesh(
        lib.trackGeo(new THREE.TubeGeometry(stemCurve, 8, 0.024, 6, false)),
        lib.stemMat,
      ),
    );
    body.add(calyxGroup);
    faceZ = 0.43;
    faceY = 0.01;
    armX = 0.41;
  } else if (kind === 'carrot') {
    lidColor = 0xc95216;
    limbHex = 0xd96b27;
    const mat = lib.trackMat(
      new THREE.MeshStandardMaterial({
        map: lib.textures.carrotMap,
        bumpMap: lib.textures.carrotBump,
        bumpScale: 0.022,
        roughness: 0.65,
        metalness: 0.0,
      }),
    );
    const mesh = new THREE.Mesh(buildCarrotGeo(lib), mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    body.add(mesh);

    // Tall wild feathery carrot greens bouquet (14 slender arched fronds + mini leaflets!)
    const leafletGeo = lib.trackGeo(new THREE.ConeGeometry(0.026, 0.085, 5));
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      const spread = 0.12 + (i % 3) * 0.08;
      const height = 0.66 + (i % 3) * 0.12;
      const frondCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a) * 0.03, 0.39, Math.sin(a) * 0.03),
        new THREE.Vector3(Math.cos(a) * spread * 0.7, height * 0.78, Math.sin(a) * spread * 0.7),
        new THREE.Vector3(Math.cos(a) * spread * 1.4, height, Math.sin(a) * spread * 1.4),
      ]);
      body.add(
        new THREE.Mesh(
          lib.trackGeo(new THREE.TubeGeometry(frondCurve, 7, 0.014, 5, false)),
          lib.brightStemMat,
        ),
      );
      const tip = new THREE.Mesh(leafletGeo, lib.brightStemMat);
      tip.position.set(Math.cos(a) * spread * 1.35, height - 0.02, Math.sin(a) * spread * 1.35);
      tip.rotation.z = -Math.cos(a) * 0.65;
      tip.rotation.x = Math.sin(a) * 0.65;
      body.add(tip);
    }
    body.position.y = 0.56;
    faceZ = 0.27;
    faceY = 0.12;
    armX = 0.25;
  } else if (kind === 'brinjal') {
    lidColor = 0x3b1152;
    limbHex = 0x456e28;
    const mat = lib.trackMat(
      new THREE.MeshPhysicalMaterial({
        map: lib.textures.brinjalMap,
        roughnessMap: lib.textures.brinjalRough,
        roughness: 0.88,
        metalness: 0.02,
        clearcoat: 0.85,
        clearcoatRoughness: 0.11,
      }),
    );
    const mesh = new THREE.Mesh(buildBrinjalGeo(lib), mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    body.add(mesh);

    // Smooth fitted green calyx crown + thick woody stem
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const lobeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.42, 0),
        new THREE.Vector3(Math.cos(a) * 0.14, 0.34, Math.sin(a) * 0.14),
        new THREE.Vector3(Math.cos(a) * 0.22, 0.18, Math.sin(a) * 0.22),
      ]);
      body.add(
        new THREE.Mesh(
          lib.trackGeo(new THREE.TubeGeometry(lobeCurve, 7, 0.036, 6, false)),
          lib.stemMat,
        ),
      );
    }
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.41, 0),
      new THREE.Vector3(-0.02, 0.54, 0.02),
      new THREE.Vector3(-0.07, 0.65, -0.02),
    ]);
    body.add(
      new THREE.Mesh(
        lib.trackGeo(new THREE.TubeGeometry(stemCurve, 8, 0.032, 7, false)),
        lib.stemMat,
      ),
    );
    body.position.y = 0.52;
    faceZ = 0.35;
    faceY = -0.1;
    armX = 0.32;
  } else {
    // Crisp layered green Cabbage (`leaf` upgraded to exact cabbage character from reference image!)
    lidColor = 0x458526;
    limbHex = 0x4c8a2c;
    const mat = lib.trackMat(
      new THREE.MeshPhysicalMaterial({
        map: lib.textures.cabbageMap,
        bumpMap: lib.textures.cabbageBump,
        bumpScale: 0.028,
        roughness: 0.48,
        metalness: 0.0,
        clearcoat: 0.32,
        clearcoatRoughness: 0.34,
      }),
    );
    const core = new THREE.Mesh(lib.trackGeo(new THREE.SphereGeometry(0.36, 28, 24)), mat);
    core.scale.set(1.04, 0.96, 1.0);
    core.castShadow = true;
    core.receiveShadow = true;
    body.add(core);

    // Sculpted overlapping cupped outer cabbage leaves around shoulders & crown
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const cup = new THREE.Mesh(
        lib.trackGeo(
          new THREE.SphereGeometry(0.38, 16, 14, 0, Math.PI * 0.68, 0.25, Math.PI * 0.62),
        ),
        mat,
      );
      cup.rotation.y = a;
      cup.rotation.x = 0.14;
      cup.position.set(Math.sin(a) * 0.02, -0.02, Math.cos(a) * 0.02);
      body.add(cup);
    }
    body.position.y = 0.47;
    faceZ = 0.36;
    faceY = 0.02;
    armX = 0.36;
  }

  // --- Expressive Pixar Eyes (white sclera + warm brown iris + dark pupil + double catchlights) ---
  const face = new THREE.Group();
  face.position.set(0, faceY, faceZ);

  const scleraGeo = lib.trackGeo(new THREE.SphereGeometry(0.072, 12, 12));
  const irisGeo = lib.trackGeo(new THREE.SphereGeometry(0.056, 10, 10));
  const pupilGeo = lib.trackGeo(new THREE.SphereGeometry(0.044, 10, 10));
  const glintGeo = lib.trackGeo(new THREE.SphereGeometry(0.017, 8, 8));
  const subGlintGeo = lib.trackGeo(new THREE.SphereGeometry(0.0085, 6, 6));
  const lidGeo = lib.trackGeo(
    new THREE.SphereGeometry(0.076, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
  );
  const lidMat = lib.trackMat(new THREE.MeshStandardMaterial({ color: lidColor, roughness: 0.42 }));
  const browGeo = lib.trackGeo(new THREE.CapsuleGeometry(0.012, 0.058, 4, 6));
  const browMat = lib.trackMat(new THREE.MeshStandardMaterial({ color: 0x3b2216, roughness: 0.6 }));

  const makeEye = (ex: number) => {
    const eg = new THREE.Group();
    eg.position.set(ex, 0.06, 0);
    const white = new THREE.Mesh(scleraGeo, lib.scleraMat);
    white.scale.set(0.92, 1.08, 0.55);
    eg.add(white);
    const iris = new THREE.Mesh(irisGeo, lib.irisBrownMat);
    iris.scale.set(0.95, 1.06, 0.52);
    iris.position.set(0, 0, 0.018);
    eg.add(iris);
    const pupil = new THREE.Mesh(pupilGeo, lib.darkEyeMat);
    pupil.scale.set(0.95, 1.06, 0.5);
    pupil.position.set(0, 0, 0.028);
    eg.add(pupil);
    const glint = new THREE.Mesh(glintGeo, lib.whiteGlintMat);
    glint.position.set(-0.015, 0.022, 0.054);
    eg.add(glint);
    const subGlint = new THREE.Mesh(subGlintGeo, lib.whiteGlintMat);
    subGlint.position.set(0.016, -0.017, 0.054);
    eg.add(subGlint);

    const lid = new THREE.Mesh(lidGeo, lidMat);
    lid.rotation.x = -Math.PI * 0.56;
    lid.scale.set(0.98, 1.08, 0.65);
    eg.add(lid);

    face.add(eg);
    return { eg, lid };
  };

  const leftE = makeEye(-0.105);
  const rightE = makeEye(0.105);

  const leftBrow = new THREE.Mesh(browGeo, browMat);
  leftBrow.rotation.z = Math.PI / 2;
  leftBrow.position.set(-0.105, 0.16, 0.015);
  face.add(leftBrow);

  const rightBrow = new THREE.Mesh(browGeo, browMat);
  rightBrow.rotation.z = Math.PI / 2;
  rightBrow.position.set(0.105, 0.16, 0.015);
  face.add(rightBrow);

  // Open happy D-shaped mouth with soft pink tongue inside (matches reference image!)
  const mouthGroup = new THREE.Group();
  mouthGroup.position.set(0, -0.045, 0.012);
  const cavity = new THREE.Mesh(
    lib.trackGeo(new THREE.CircleGeometry(0.068, 16, Math.PI, Math.PI)),
    lib.mouthInteriorMat,
  );
  mouthGroup.add(cavity);
  const tongue = new THREE.Mesh(
    lib.trackGeo(new THREE.CircleGeometry(0.036, 12, 0, Math.PI)),
    lib.tongueMat,
  );
  tongue.position.set(0, -0.042, 0.004);
  mouthGroup.add(tongue);
  face.add(mouthGroup);

  const tearMat = lib.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      roughness: 0.03,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.92,
      emissive: 0x0284c7,
      emissiveIntensity: 0.4,
    }),
  );
  const tearGeo = lib.trackGeo(new THREE.SphereGeometry(0.032, 8, 8));
  const tears = [-0.115, 0.115].map((tx) => {
    const t = new THREE.Mesh(tearGeo, tearMat);
    t.scale.set(0.75, 1.38, 0.75);
    t.position.set(tx, -0.01, 0.038);
    t.visible = false;
    face.add(t);
    return t;
  });

  body.add(face);

  // Matching organic vine/stem arms with cute open 4-finger tiny hands (NO clunky gloves!)
  const limbMat = lib.trackMat(
    new THREE.MeshStandardMaterial({ color: limbHex, roughness: 0.58, metalness: 0.02 }),
  );

  const makeArm = (side: 1 | -1) => {
    const arm = new THREE.Group();
    arm.position.set(side * armX, -0.01, 0.02);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * 0.11, -0.01, 0.03),
      new THREE.Vector3(side * 0.21, 0.04, 0.06),
    ]);
    arm.add(
      new THREE.Mesh(lib.trackGeo(new THREE.TubeGeometry(curve, 8, 0.022, 6, false)), limbMat),
    );
    const palm = new THREE.Mesh(lib.trackGeo(new THREE.SphereGeometry(0.036, 8, 8)), limbMat);
    palm.position.set(side * 0.22, 0.045, 0.06);
    arm.add(palm);
    // Tiny cute open fingers
    [-0.45, 0, 0.45].forEach((fa) => {
      const f = new THREE.Mesh(lib.trackGeo(new THREE.CapsuleGeometry(0.01, 0.036, 3, 5)), limbMat);
      f.position.set(side * 0.255, 0.06 + fa * 0.042, 0.06);
      f.rotation.z = -side * (1.2 + fa * 0.5);
      arm.add(f);
    });
    return arm;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  body.add(leftArm, rightArm);

  // Slender matching legs with delicate organic bare feet (NO heavy brown boots!)
  const makeLeg = (side: 1 | -1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.12, -0.26, 0);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -0.1, 0.01),
      new THREE.Vector3(0, -0.19, 0),
    ]);
    leg.add(
      new THREE.Mesh(lib.trackGeo(new THREE.TubeGeometry(curve, 6, 0.022, 6, false)), limbMat),
    );
    const foot = new THREE.Mesh(lib.trackGeo(new THREE.SphereGeometry(0.042, 8, 7)), limbMat);
    foot.scale.set(0.9, 0.48, 1.55);
    foot.position.set(0, -0.21, 0.032);
    leg.add(foot);
    return leg;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  body.add(leftLeg, rightLeg);

  return {
    root,
    body,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    face,
    leftEye: leftE.eg,
    rightEye: rightE.eg,
    leftLid: leftE.lid,
    rightLid: rightE.lid,
    leftBrow,
    rightBrow,
    mouthGroup,
    tongue,
    tears,
    shadow,
    squash: 0,
    squashVel: 0,
    blinkTimer: 1.8 + seedOffset * 0.9,
    blinkPhase: 0,
  };
}

/** Antique tarnished olive-brass Genie mortar-goblet matching reference image! */
export function createGenieCup(lib: AssetLib): THREE.Group {
  const g = new THREE.Group();
  const pts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.32, 0.0),
    new THREE.Vector2(0.34, 0.06),
    new THREE.Vector2(0.24, 0.1),
    new THREE.Vector2(0.16, 0.18),
    new THREE.Vector2(0.24, 0.28),
    new THREE.Vector2(0.35, 0.56),
    new THREE.Vector2(0.42, 0.68),
    new THREE.Vector2(0.41, 0.72),
    new THREE.Vector2(0.34, 0.64),
    new THREE.Vector2(0.25, 0.36),
    new THREE.Vector2(0.001, 0.32),
  ];
  const cupMesh = new THREE.Mesh(
    lib.trackGeo(new THREE.LatheGeometry(pts, 36)),
    lib.antiqueBrassMat,
  );
  cupMesh.castShadow = true;
  cupMesh.receiveShadow = true;
  g.add(cupMesh);

  // Subtle decorative turned brass bands
  [0.2, 0.66].forEach((ry, idx) => {
    const collar = new THREE.Mesh(
      lib.trackGeo(new THREE.TorusGeometry(idx === 0 ? 0.19 : 0.4, 0.018, 8, 28)),
      lib.antiqueBrassMat,
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.y = ry;
    g.add(collar);
  });

  // Side curved antique handle
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.34, 0.63, 0),
    new THREE.Vector3(-0.54, 0.6, 0),
    new THREE.Vector3(-0.5, 0.39, 0),
    new THREE.Vector3(-0.26, 0.35, 0),
  ]);
  g.add(
    new THREE.Mesh(
      lib.trackGeo(new THREE.TubeGeometry(curve, 14, 0.032, 8, false)),
      lib.antiqueBrassMat,
    ),
  );

  g.add(makeContactShadow(lib, 0.52));
  return g;
}

/** Natural raw woven rattan harvest basket (clean — no red cloth liner!). */
export function createHarvestBasket(lib: AssetLib): THREE.Group {
  const g = new THREE.Group();
  const pts = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(0.36, 0.0),
    new THREE.Vector2(0.45, 0.14),
    new THREE.Vector2(0.55, 0.34),
    new THREE.Vector2(0.6, 0.48),
    new THREE.Vector2(0.54, 0.49),
    new THREE.Vector2(0.48, 0.32),
    new THREE.Vector2(0.33, 0.05),
    new THREE.Vector2(0.001, 0.04),
  ];
  const bowl = new THREE.Mesh(lib.trackGeo(new THREE.LatheGeometry(pts, 32)), lib.wickerMat);
  bowl.castShadow = true;
  bowl.receiveShadow = true;
  g.add(bowl);

  const rim = new THREE.Mesh(
    lib.trackGeo(new THREE.TorusGeometry(0.58, 0.048, 10, 32)),
    lib.wickerMat,
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.48;
  rim.castShadow = true;
  g.add(rim);

  const handle = new THREE.Mesh(
    lib.trackGeo(new THREE.TorusGeometry(0.56, 0.038, 8, 28, Math.PI)),
    lib.wickerMat,
  );
  handle.position.y = 0.48;
  handle.castShadow = true;
  g.add(handle);

  g.add(makeContactShadow(lib, 0.65));
  return g;
}

export interface GenieRig3D {
  root: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftBrow: THREE.Mesh;
  rightBrow: THREE.Mesh;
  aura: THREE.Sprite;
  smokeRibbon: THREE.Group;
}

/**
 * Sky-blue luminous Genie closely matching the user's reference image:
 * translucent swirling cyan-white smoke tail, crimson sash with round gold buckle,
 * curled moustache + pointed goatee, white pleated silk turban with emerald brooch & feather plume.
 */
export function createGenieRig(lib: AssetLib): GenieRig3D {
  const root = new THREE.Group();

  const skinMat = lib.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x3eb9e8,
      roughness: 0.28,
      metalness: 0.05,
      clearcoat: 0.48,
      emissive: 0x0b6fa4,
      emissiveIntensity: 0.26,
    }),
  );

  // Ethereal translucent swirling smoke tail made of stacked glowing sprites + wispy ribbon
  const smokeRibbon = new THREE.Group();
  for (let i = 0; i < 6; i += 1) {
    const frac = i / 5;
    const sp = new THREE.Sprite(
      lib.trackMat(
        new THREE.SpriteMaterial({
          map: lib.textures.smokeWispsTex,
          color: i % 2 === 0 ? 0x7dd3fc : 0xe0f2fe,
          transparent: true,
          opacity: 0.34 + frac * 0.46,
          depthWrite: false,
        }),
      ),
    );
    sp.position.set(Math.sin(i * 1.4) * (0.14 * (1 - frac)), 0.14 + frac * 0.78, Math.cos(i) * 0.06);
    const sz = 0.38 + frac * 0.48;
    sp.scale.set(sz, sz * 1.15, 1);
    smokeRibbon.add(sp);
  }
  root.add(smokeRibbon);

  // Muscular heroic cerulean torso
  const torsoPts = [
    new THREE.Vector2(0.18, 0.92),
    new THREE.Vector2(0.28, 1.15),
    new THREE.Vector2(0.46, 1.44),
    new THREE.Vector2(0.43, 1.56),
    new THREE.Vector2(0.22, 1.66),
    new THREE.Vector2(0.001, 1.68),
  ];
  const torso = new THREE.Mesh(lib.trackGeo(new THREE.LatheGeometry(torsoPts, 28)), skinMat);
  torso.scale.set(1.06, 1, 0.76);
  torso.castShadow = true;
  root.add(torso);

  // Deep crimson wrapped waist sash + round gold medallion buckle (reference!)
  const sashMat = lib.trackMat(
    new THREE.MeshStandardMaterial({ color: 0xaa2429, roughness: 0.72, metalness: 0.08 }),
  );
  const sash = new THREE.Mesh(
    lib.trackGeo(new THREE.CylinderGeometry(0.27, 0.22, 0.22, 22)),
    sashMat,
  );
  sash.position.y = 0.95;
  sash.scale.set(1.06, 1, 0.78);
  root.add(sash);
  const buckle = new THREE.Mesh(
    lib.trackGeo(new THREE.CylinderGeometry(0.09, 0.09, 0.036, 18)),
    lib.goldMat,
  );
  buckle.rotation.x = Math.PI / 2;
  buckle.position.set(0, 0.95, 0.215);
  root.add(buckle);

  // Sculpted expressive friendly head
  const head = new THREE.Group();
  head.position.y = 1.94;
  const skull = new THREE.Mesh(lib.trackGeo(new THREE.SphereGeometry(0.265, 24, 24)), skinMat);
  skull.scale.set(0.95, 1.07, 0.94);
  skull.castShadow = true;
  head.add(skull);

  const nose = new THREE.Mesh(lib.trackGeo(new THREE.SphereGeometry(0.044, 8, 8)), skinMat);
  nose.scale.set(0.88, 1.0, 1.25);
  nose.position.set(0, -0.02, 0.245);
  head.add(nose);

  [-1, 1].forEach((side) => {
    const ear = new THREE.Mesh(lib.trackGeo(new THREE.ConeGeometry(0.048, 0.13, 7)), skinMat);
    ear.position.set(side * 0.25, 0.02, 0);
    ear.rotation.z = -side * 1.15;
    head.add(ear);
    const hoop = new THREE.Mesh(
      lib.trackGeo(new THREE.TorusGeometry(0.042, 0.009, 6, 14)),
      lib.goldMat,
    );
    hoop.position.set(side * 0.265, -0.075, 0.02);
    head.add(hoop);
  });

  // Curled dark moustache + pointed goatee beard (matches reference Genie!)
  [-1, 1].forEach((side) => {
    const stacheCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.085, 0.235),
      new THREE.Vector3(side * 0.09, -0.095, 0.235),
      new THREE.Vector3(side * 0.15, -0.055, 0.2),
    ]);
    head.add(
      new THREE.Mesh(
        lib.trackGeo(new THREE.TubeGeometry(stacheCurve, 7, 0.017, 6, false)),
        lib.darkEyeMat,
      ),
    );
  });
  const goatee = new THREE.Mesh(
    lib.trackGeo(new THREE.ConeGeometry(0.055, 0.15, 8)),
    lib.darkEyeMat,
  );
  goatee.rotation.x = Math.PI;
  goatee.position.set(0, -0.225, 0.185);
  head.add(goatee);

  // Crisp ivory pleated silk turban + oval emerald jewel + feathered white plume
  const turbanMat = lib.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4eee0,
      bumpMap: lib.textures.turbanBump,
      bumpScale: 0.032,
      roughness: 0.74,
    }),
  );
  const turban = new THREE.Mesh(lib.trackGeo(new THREE.SphereGeometry(0.32, 22, 16)), turbanMat);
  turban.scale.set(1.08, 0.72, 1.05);
  turban.position.y = 0.24;
  turban.castShadow = true;
  head.add(turban);
  const bezel = new THREE.Mesh(
    lib.trackGeo(new THREE.TorusGeometry(0.072, 0.016, 8, 18)),
    lib.goldMat,
  );
  bezel.position.set(0, 0.22, 0.305);
  bezel.scale.set(0.85, 1.25, 1);
  head.add(bezel);
  const brooch = new THREE.Mesh(
    lib.trackGeo(new THREE.OctahedronGeometry(0.068, 1)),
    lib.emeraldJewelMat,
  );
  brooch.position.set(0, 0.22, 0.312);
  brooch.scale.set(0.8, 1.18, 0.55);
  head.add(brooch);

  const plumeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.28, 0.26),
    new THREE.Vector3(0.04, 0.48, 0.22),
    new THREE.Vector3(0.11, 0.61, 0.1),
  ]);
  head.add(
    new THREE.Mesh(
      lib.trackGeo(new THREE.TubeGeometry(plumeCurve, 10, 0.04, 6, false)),
      lib.scleraMat,
    ),
  );

  // Expressive warm brows + crisp sparkling eyes
  const browGeo = lib.trackGeo(new THREE.CapsuleGeometry(0.018, 0.085, 4, 6));
  const leftBrow = new THREE.Mesh(browGeo, lib.darkEyeMat);
  leftBrow.rotation.z = Math.PI / 2;
  leftBrow.position.set(-0.095, 0.11, 0.24);
  head.add(leftBrow);
  const rightBrow = new THREE.Mesh(browGeo, lib.darkEyeMat);
  rightBrow.rotation.z = Math.PI / 2;
  rightBrow.position.set(0.095, 0.11, 0.24);
  head.add(rightBrow);

  [-0.095, 0.095].forEach((ex) => {
    const white = new THREE.Mesh(lib.trackGeo(new THREE.SphereGeometry(0.052, 10, 10)), lib.scleraMat);
    white.scale.set(0.95, 0.85, 0.52);
    white.position.set(ex, 0.03, 0.23);
    head.add(white);
    const pupil = new THREE.Mesh(lib.trackGeo(new THREE.SphereGeometry(0.032, 8, 8)), lib.darkEyeMat);
    pupil.position.set(ex, 0.03, 0.252);
    head.add(pupil);
    const gl = new THREE.Mesh(lib.trackGeo(new THREE.SphereGeometry(0.013, 6, 6)), lib.whiteGlintMat);
    gl.position.set(ex - 0.01, 0.044, 0.28);
    head.add(gl);
  });

  const grin = new THREE.Mesh(
    lib.trackGeo(new THREE.TorusGeometry(0.075, 0.015, 7, 14, Math.PI)),
    lib.whiteGlintMat,
  );
  grin.rotation.z = Math.PI;
  grin.position.set(0, -0.115, 0.23);
  head.add(grin);
  root.add(head);

  // Welcoming open Genie arms with ornate gold wrist cuffs
  const makeGenieArm = (side: 1 | -1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.44, 1.48, 0);
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * 0.28, -0.05, 0.08),
      new THREE.Vector3(side * 0.55, -0.04, 0.18),
    ]);
    const limb = new THREE.Mesh(
      lib.trackGeo(new THREE.TubeGeometry(armCurve, 12, 0.08, 10, false)),
      skinMat,
    );
    limb.castShadow = true;
    arm.add(limb);

    const bracer = new THREE.Mesh(
      lib.trackGeo(new THREE.CylinderGeometry(0.105, 0.098, 0.12, 14)),
      lib.goldMat,
    );
    bracer.position.set(side * 0.46, -0.05, 0.16);
    bracer.rotation.z = side * 1.42;
    arm.add(bracer);

    const hand = new THREE.Mesh(lib.trackGeo(new THREE.SphereGeometry(0.086, 10, 10)), skinMat);
    hand.position.set(side * 0.58, -0.04, 0.2);
    arm.add(hand);
    return arm;
  };
  const leftArm = makeGenieArm(-1);
  const rightArm = makeGenieArm(1);
  root.add(leftArm, rightArm);

  // Soft glowing sky-blue spirit aura behind torso
  const aura = new THREE.Sprite(
    lib.trackMat(
      new THREE.SpriteMaterial({
        map: lib.textures.smokeWispsTex,
        color: 0xbae6fd,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      }),
    ),
  );
  aura.position.y = 1.45;
  aura.scale.set(2.35, 2.35, 1);
  root.add(aura);

  return { root, head, leftArm, rightArm, leftBrow, rightBrow, aura, smokeRibbon };
}

export interface MonsterRig3D {
  root: THREE.Group;
  rightArm: THREE.Group;
  leftArm: THREE.Group;
  leftBrow: THREE.Mesh;
  rightBrow: THREE.Mesh;
  jaw: THREE.Group;
  shadow: THREE.Mesh;
}

/** Movie-grade furry hulking Shadow Beast with curled ram horns, claws & roaring jaw. */
export function createMonsterRig(lib: AssetLib): MonsterRig3D {
  const root = new THREE.Group();
  const shadow = makeContactShadow(lib, 0.85);
  root.add(shadow);

  const furMat = lib.trackMat(
    new THREE.MeshStandardMaterial({
      map: lib.textures.furMap,
      bumpMap: lib.textures.furBump,
      bumpScale: 0.055,
      roughness: 0.92,
    }),
  );
  const bellyMat = lib.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5b21b6,
      bumpMap: lib.textures.furBump,
      bumpScale: 0.04,
      roughness: 0.95,
    }),
  );
  const hornMat = lib.trackMat(
    new THREE.MeshStandardMaterial({ color: 0xede0b8, roughness: 0.36 }),
  );
  const glowEyeMat = lib.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.2,
      roughness: 0.14,
    }),
  );

  const body = new THREE.Mesh(lib.trackGeo(new THREE.SphereGeometry(0.66, 22, 20)), furMat);
  body.scale.set(1.06, 1.04, 0.92);
  body.position.y = 0.88;
  body.castShadow = true;
  root.add(body);

  for (let i = -2; i <= 2; i += 1) {
    const tuft = new THREE.Mesh(lib.trackGeo(new THREE.ConeGeometry(0.11, 0.28, 7)), furMat);
    tuft.position.set(i * 0.22, 1.48 - Math.abs(i) * 0.08, -0.18);
    tuft.rotation.x = -0.35;
    root.add(tuft);
  }

  const belly = new THREE.Mesh(lib.trackGeo(new THREE.SphereGeometry(0.42, 14, 14)), bellyMat);
  belly.position.set(0, 0.72, 0.38);
  belly.scale.set(1, 0.95, 0.55);
  root.add(belly);

  [-1, 1].forEach((side) => {
    const hornCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.36, 1.38, 0.04),
      new THREE.Vector3(side * 0.62, 1.62, 0.12),
      new THREE.Vector3(side * 0.56, 1.88, 0.26),
    ]);
    root.add(
      new THREE.Mesh(
        lib.trackGeo(new THREE.TubeGeometry(hornCurve, 12, 0.085, 8, false)),
        hornMat,
      ),
    );

    const leg = new THREE.Mesh(lib.trackGeo(new THREE.CapsuleGeometry(0.14, 0.28, 5, 9)), furMat);
    leg.position.set(side * 0.3, 0.25, 0);
    root.add(leg);
    const foot = new THREE.Mesh(lib.trackGeo(new THREE.SphereGeometry(0.16, 10, 8)), furMat);
    foot.scale.set(1.05, 0.55, 1.35);
    foot.position.set(side * 0.3, 0.08, 0.08);
    root.add(foot);

    const eye = new THREE.Mesh(lib.trackGeo(new THREE.SphereGeometry(0.115, 10, 10)), glowEyeMat);
    eye.position.set(side * 0.23, 1.08, 0.54);
    root.add(eye);
    const slit = new THREE.Mesh(lib.trackGeo(new THREE.SphereGeometry(0.055, 8, 8)), lib.darkEyeMat);
    slit.scale.set(0.55, 1.05, 0.55);
    slit.position.set(side * 0.23, 1.08, 0.635);
    root.add(slit);
  });

  const browGeo = lib.trackGeo(new THREE.CapsuleGeometry(0.05, 0.24, 5, 7));
  const leftBrow = new THREE.Mesh(browGeo, furMat);
  leftBrow.position.set(-0.23, 1.24, 0.54);
  leftBrow.rotation.z = 1.22;
  root.add(leftBrow);
  const rightBrow = new THREE.Mesh(browGeo, furMat);
  rightBrow.position.set(0.23, 1.24, 0.54);
  rightBrow.rotation.z = -1.22;
  root.add(rightBrow);

  const jaw = new THREE.Group();
  jaw.position.set(0, 0.78, 0.58);
  const cavity = new THREE.Mesh(
    lib.trackGeo(new THREE.SphereGeometry(0.26, 10, 10)),
    lib.trackMat(new THREE.MeshBasicMaterial({ color: 0x1a061e })),
  );
  cavity.scale.set(1.25, 0.52, 0.45);
  jaw.add(cavity);
  for (let i = -2; i <= 2; i += 1) {
    const tooth = new THREE.Mesh(lib.trackGeo(new THREE.ConeGeometry(0.052, 0.14, 6)), hornMat);
    tooth.rotation.x = Math.PI;
    tooth.position.set(i * 0.105, 0.04, 0.07);
    jaw.add(tooth);
  }
  root.add(jaw);

  const makeClawArm = (side: 1 | -1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.62, 0.94, 0.08);
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * 0.3, 0.04, 0.12),
      new THREE.Vector3(side * 0.54, 0.16, 0.24),
    ]);
    arm.add(
      new THREE.Mesh(
        lib.trackGeo(new THREE.TubeGeometry(armCurve, 10, 0.115, 9, false)),
        furMat,
      ),
    );
    const paw = new THREE.Mesh(lib.trackGeo(new THREE.SphereGeometry(0.14, 10, 10)), furMat);
    paw.position.set(side * 0.56, 0.18, 0.25);
    arm.add(paw);
    [-0.08, 0, 0.08].forEach((offset) => {
      const claw = new THREE.Mesh(lib.trackGeo(new THREE.ConeGeometry(0.028, 0.13, 6)), hornMat);
      claw.position.set(side * 0.62, 0.14, 0.36 + offset * 0.5);
      claw.rotation.x = Math.PI * 0.45;
      arm.add(claw);
    });
    return arm;
  };
  const leftArm = makeClawArm(-1);
  const rightArm = makeClawArm(1);
  root.add(leftArm, rightArm);

  return { root, leftArm, rightArm, leftBrow, rightBrow, jaw, shadow };
}

/** Realistic garden trampoline with dark bronze frame & elastic bounce mat. */
export function createTrampoline(lib: AssetLib): { group: THREE.Group; mat: THREE.Mesh } {
  const group = new THREE.Group();
  const metalMat = lib.trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2f3532, metalness: 0.78, roughness: 0.32 }),
  );
  const bounceMat = lib.trackMat(
    new THREE.MeshStandardMaterial({ color: 0x163826, roughness: 0.85, metalness: 0.05 }),
  );
  const ringPad = new THREE.Mesh(
    lib.trackGeo(new THREE.TorusGeometry(1.92, 0.11, 10, 42)),
    lib.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e5c39, roughness: 0.58 })),
  );
  ringPad.rotation.x = Math.PI / 2;
  ringPad.position.y = 0.28;
  group.add(ringPad);

  const mat = new THREE.Mesh(
    lib.trackGeo(new THREE.CylinderGeometry(1.78, 1.78, 0.03, 36)),
    bounceMat,
  );
  mat.position.y = 0.28;
  mat.receiveShadow = true;
  group.add(mat);

  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const leg = new THREE.Mesh(
      lib.trackGeo(new THREE.CylinderGeometry(0.045, 0.05, 0.28, 8)),
      metalMat,
    );
    leg.position.set(Math.cos(a) * 1.88, 0.14, Math.sin(a) * 1.88);
    group.add(leg);
  }

  group.add(makeContactShadow(lib, 2.25));
  return { group, mat };
}
