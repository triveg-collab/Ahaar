import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import {
  buildStudioEnvironment,
  createAssetLibrary,
  createGenieCup,
  createGenieRig,
  createHarvestBasket,
  createMonsterRig,
  createStudioRenderer,
  createTrampoline,
  createVeggieRig,
  getPerformanceTier,
  type VeggieRig3D,
} from './pbrAssets.ts';

export const SCENE_DURATIONS_SEC_3D = [14.0, 10.5, 10.5, 10.0, 10.0, 15.5];

type Emotion = 'sleep' | 'happy' | 'awe' | 'scared' | 'crying' | 'praying' | 'cheering';

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _basketPos = new THREE.Vector3();
const _beamStart = new THREE.Vector3();
const _beamEnd = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

interface SparkleState {
  vy: number;
  phase: number;
  size: number;
  radius: number;
  sprite: THREE.Sprite;
}

interface ActorTrack {
  prevY: number;
  prevVy: number;
}

/** Volume-preserving squash-and-stretch + grounded shadow response. */
function updatePhysics(
  rig: VeggieRig3D,
  track: ActorTrack,
  dt: number,
  grounded: boolean,
) {
  const safeDt = Math.max(0.004, Math.min(0.05, dt));
  const vy = (rig.root.position.y - track.prevY) / safeDt;

  if (grounded && track.prevVy < -1.1 && Math.abs(vy) < 0.8) {
    rig.squashVel -= Math.min(4.6, Math.abs(track.prevVy) * 0.9);
  }
  if (vy > 2.2 && track.prevVy < 1.2) {
    rig.squashVel += Math.min(3.6, vy * 0.6);
  }

  rig.squashVel += (-145 * rig.squash - 12 * rig.squashVel) * safeDt;
  rig.squash += rig.squashVel * safeDt;
  const sy = 1 + THREE.MathUtils.clamp(rig.squash, -0.22, 0.22);
  const sxz = 1 / Math.sqrt(Math.max(0.68, sy));
  rig.body.scale.set(sxz, sy, sxz);

  const h = Math.max(0, rig.root.position.y);
  const shadowScale = THREE.MathUtils.clamp(1 - h * 0.25, 0.42, 1.05);
  rig.shadow.scale.setScalar(shadowScale);
  rig.shadow.position.y = -h + 0.01;
  (rig.shadow.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.clamp(
    0.68 - h * 0.24,
    0.15,
    0.68,
  );

  track.prevY = rig.root.position.y;
  track.prevVy = vy;
}

/** Articulated Pixar facial emotion rig (blinking lids, brows, open D-smile + pink tongue, tears). */
function applyEmotion(rig: VeggieRig3D, emotion: Emotion, t: number, dt: number) {
  let lidClosed = 0;
  if (emotion === 'sleep') {
    lidClosed = 1;
  } else if (emotion === 'praying') {
    lidClosed = 0.8;
  } else if (emotion === 'cheering') {
    lidClosed = 0.28 + Math.sin(t * 9) * 0.06;
  } else {
    rig.blinkTimer -= dt;
    if (rig.blinkTimer <= 0) {
      rig.blinkPhase += dt * 9.5;
      if (rig.blinkPhase >= Math.PI) {
        rig.blinkPhase = 0;
        rig.blinkTimer = 2.4 + Math.random() * 2.4;
      }
      lidClosed = Math.sin(rig.blinkPhase);
    }
  }
  const lidRot = THREE.MathUtils.lerp(-Math.PI * 0.56, 0.14, lidClosed);
  rig.leftLid.rotation.x = lidRot;
  rig.rightLid.rotation.x = lidRot;

  let browY = 0.16;
  let browAngle = 0;
  let eyeScale = 1;
  let mouthRotZ = 0; // open D-smile
  let mouthScaleX = 1;
  let mouthScaleY = 1;
  let showTongue = true;
  let showTears = false;

  if (emotion === 'sleep') {
    browY = 0.14;
    browAngle = 0.08;
    mouthScaleX = 0.6;
    mouthScaleY = 0.2;
    showTongue = false;
  } else if (emotion === 'awe') {
    browY = 0.19;
    browAngle = -0.14;
    eyeScale = 1.15;
    mouthScaleX = 0.62;
    mouthScaleY = 0.92;
  } else if (emotion === 'scared' || emotion === 'crying') {
    browY = 0.175;
    browAngle = -0.45;
    eyeScale = emotion === 'scared' ? 1.15 : 0.98;
    mouthRotZ = Math.PI; // frown
    mouthScaleX = 0.85;
    mouthScaleY = 0.65;
    showTongue = false;
    showTears = emotion === 'crying';
  } else if (emotion === 'praying') {
    browY = 0.175;
    browAngle = -0.34;
    mouthScaleX = 0.55;
    mouthScaleY = 0.26;
    showTongue = false;
  } else if (emotion === 'cheering') {
    browY = 0.188;
    browAngle = 0.12;
    eyeScale = 1.1;
    mouthScaleX = 1.24;
    mouthScaleY = 1.2;
  }

  rig.leftBrow.position.y = THREE.MathUtils.damp(rig.leftBrow.position.y, browY, 10, dt);
  rig.rightBrow.position.y = THREE.MathUtils.damp(rig.rightBrow.position.y, browY, 10, dt);
  rig.leftBrow.rotation.z = THREE.MathUtils.damp(
    rig.leftBrow.rotation.z,
    Math.PI / 2 - browAngle,
    10,
    dt,
  );
  rig.rightBrow.rotation.z = THREE.MathUtils.damp(
    rig.rightBrow.rotation.z,
    Math.PI / 2 + browAngle,
    10,
    dt,
  );

  rig.leftEye.scale.setScalar(THREE.MathUtils.damp(rig.leftEye.scale.x, eyeScale, 12, dt));
  rig.rightEye.scale.setScalar(THREE.MathUtils.damp(rig.rightEye.scale.x, eyeScale, 12, dt));

  rig.mouthGroup.rotation.z = mouthRotZ;
  rig.mouthGroup.scale.set(
    THREE.MathUtils.damp(rig.mouthGroup.scale.x, mouthScaleX, 12, dt),
    THREE.MathUtils.damp(rig.mouthGroup.scale.y, mouthScaleY, 12, dt),
    1,
  );
  rig.tongue.visible = showTongue;

  rig.tears.forEach((drop, idx) => {
    drop.visible = showTears;
    if (showTears) {
      const cycle = (t * 2.1 + idx * 0.48) % 1;
      drop.position.y = -0.01 - cycle * cycle * 0.34;
      drop.position.x = (idx === 0 ? -0.115 : 0.115) + (idx === 0 ? -1 : 1) * cycle * 0.08;
      drop.scale.set(0.7 + cycle * 0.2, 1.38 - cycle * 0.45, 0.75);
    }
  });
}

function animateLimbs(
  rig: VeggieRig3D,
  t: number,
  active: boolean,
  moving: boolean,
  emotion: Emotion,
) {
  if (!active || emotion === 'sleep') {
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    rig.leftArm.rotation.z = -0.22;
    rig.rightArm.rotation.z = 0.22;
    return;
  }
  const freq = moving ? 10.5 : 5.5;
  const swing = moving ? 0.56 : 0.16;
  rig.leftLeg.rotation.x = Math.sin(t * freq) * swing;
  rig.rightLeg.rotation.x = -Math.sin(t * freq) * swing;

  if (emotion === 'praying') {
    rig.leftArm.rotation.z = 0.54 + Math.sin(t * 4) * 0.04;
    rig.rightArm.rotation.z = -0.54 - Math.sin(t * 4) * 0.04;
  } else if (emotion === 'scared' || emotion === 'crying') {
    rig.leftArm.rotation.z = -1.2 + Math.sin(t * 22) * 0.16;
    rig.rightArm.rotation.z = 1.2 - Math.sin(t * 22) * 0.16;
  } else if (emotion === 'cheering') {
    rig.leftArm.rotation.z = -0.45 - Math.abs(Math.sin(t * 9)) * 0.45;
    rig.rightArm.rotation.z = 0.45 + Math.abs(Math.cos(t * 9)) * 0.45;
  } else if (emotion === 'awe') {
    rig.leftArm.rotation.z = -0.62;
    rig.rightArm.rotation.z = 0.62;
  } else {
    rig.leftArm.rotation.z = -0.15 - Math.abs(Math.sin(t * (moving ? 9 : 6))) * 0.52;
    rig.rightArm.rotation.z = 0.15 + Math.abs(Math.cos(t * (moving ? 9 : 6))) * 0.52;
  }
}

function positionBeam(beam: THREE.Object3D, start: THREE.Vector3, end: THREE.Vector3) {
  _vecA.subVectors(end, start);
  const len = Math.max(0.05, _vecA.length());
  beam.position.copy(start).addScaledVector(_vecA, 0.5);
  beam.scale.set(1, len, 1);
  _vecB.copy(_vecA).normalize();
  beam.quaternion.setFromUnitVectors(_up, _vecB);
}

interface Idle3DStageProps {
  visible: boolean;
  sceneIndex: number;
  isDark: boolean;
  onSceneComplete?: () => void;
  className?: string;
}

/**
 * Photorealistic 3D WebGL stage matching the reference image aesthetic:
 * sky-blue smoke-tailed Genie, bare natural heirloom produce characters with hazel-ringed eyes,
 * antique tarnished brass chalice, raw woven basket, and crisp 4-point champagne-gold star sparkles.
 */
export function Idle3DStage({
  visible,
  sceneIndex,
  isDark,
  onSceneComplete,
  className,
}: Idle3DStageProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const modeRef = useRef<number>(sceneIndex % 6);
  const darkRef = useRef<boolean>(isDark);
  const onCompleteRef = useRef(onSceneComplete);
  const elapsedRef = useRef<number>(0);
  const completedRef = useRef<boolean>(false);

  useEffect(() => {
    modeRef.current = sceneIndex % 6;
    elapsedRef.current = 0;
    completedRef.current = false;
  }, [sceneIndex]);

  useEffect(() => {
    darkRef.current = isDark;
  }, [isDark]);

  useEffect(() => {
    onCompleteRef.current = onSceneComplete;
  }, [onSceneComplete]);

  useEffect(() => {
    if (!visible) return;
    const container = mountRef.current;
    if (!container) return;

    const tier = getPerformanceTier();
    const isLow = tier === 'low';
    let renderer: THREE.WebGLRenderer;
    try {
      const w = Math.max(260, Math.round(container.clientWidth || 500));
      const h = Math.max(160, Math.round(container.clientHeight || 295));
      renderer = createStudioRenderer(w, h, tier, true);
    } catch {
      return;
    }

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.setAttribute('aria-hidden', 'true');
    container.appendChild(canvas);

    const onContextLost = (e: Event) => e.preventDefault();
    canvas.addEventListener('webglcontextlost', onContextLost, false);

    const scene = new THREE.Scene();
    const envTex = buildStudioEnvironment(renderer);
    scene.environment = envTex;

    const w0 = Math.max(260, container.clientWidth || 500);
    const h0 = Math.max(160, container.clientHeight || 295);
    const camera = new THREE.PerspectiveCamera(34, w0 / h0, 0.1, 35);
    camera.position.set(0, 1.92, 7.2);
    camera.lookAt(0, 0.78, 0);

    const hemi = new THREE.HemisphereLight(
      darkRef.current ? 0xbae6fd : 0xfff8ea,
      darkRef.current ? 0x1a261f : 0x6b5b47,
      darkRef.current ? 1.08 : 1.25,
    );
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff3db, 2.55);
    keyLight.position.set(4.5, 7.2, 5.8);
    keyLight.castShadow = tier === 'high';
    if (tier === 'high') {
      keyLight.shadow.mapSize.set(512, 512);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 18;
      keyLight.shadow.camera.left = -4.8;
      keyLight.shadow.camera.right = 4.8;
      keyLight.shadow.camera.top = 4.8;
      keyLight.shadow.camera.bottom = -4.8;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.025;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(darkRef.current ? 0x7dd3fc : 0xfde68a, 1.42);
    rimLight.position.set(-4.5, 4.0, -3.8);
    scene.add(rimLight);

    const magicLight = new THREE.PointLight(0xffe896, 0, 8, 1.6);
    magicLight.position.set(0, 1.4, 0.8);
    scene.add(magicLight);

    const lib = createAssetLibrary(renderer.capabilities.getMaxAnisotropy(), tier);

    // Invisible shadow-catcher plane + feathered ground pool
    const shadowCatcher = new THREE.Mesh(
      lib.trackGeo(new THREE.PlaneGeometry(18, 12)),
      lib.trackMat(new THREE.ShadowMaterial({ opacity: 0.38 })),
    );
    shadowCatcher.rotation.x = -Math.PI / 2;
    shadowCatcher.receiveShadow = true;
    scene.add(shadowCatcher);

    const groundGlow = new THREE.Mesh(
      lib.trackGeo(new THREE.PlaneGeometry(7.0, 4.4)),
      lib.trackMat(
        new THREE.MeshBasicMaterial({
          map: lib.textures.contactShadowTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.3,
        }),
      ),
    );
    groundGlow.rotation.x = -Math.PI / 2;
    groundGlow.position.y = -0.004;
    scene.add(groundGlow);

    const tramp = createTrampoline(lib);
    tramp.group.visible = false;
    scene.add(tramp.group);

    // Reference-faithful cast
    const genieCup = createGenieCup(lib);
    const basket = createHarvestBasket(lib);
    const genie = createGenieRig(lib);
    const monster = createMonsterRig(lib);
    const tomato = createVeggieRig(lib, 'tomato', 0, 0);
    const carrot = createVeggieRig(lib, 'carrot', 0, 1);
    const brinjal = createVeggieRig(lib, 'brinjal', 0, 2);
    const cabbage = createVeggieRig(lib, 'leaf', 0, 3);
    const crew = [tomato, carrot, brinjal, cabbage];
    const tracks: ActorTrack[] = crew.map(() => ({ prevY: 0, prevVy: 0 }));

    scene.add(
      genieCup,
      basket,
      genie.root,
      monster.root,
      tomato.root,
      carrot.root,
      brinjal.root,
      cabbage.root,
    );

    // Rising Genie smoke wisps (matching translucent cyan-white smoke from reference image!)
    const smokeSprites = Array.from({ length: isLow ? 4 : 6 }, () => {
      const sp = new THREE.Sprite(
        lib.trackMat(
          new THREE.SpriteMaterial({
            map: lib.textures.smokeWispsTex,
            color: 0x93e2fc,
            transparent: true,
            opacity: 0.65,
            depthWrite: false,
          }),
        ),
      );
      sp.visible = false;
      scene.add(sp);
      return sp;
    });

    // Additive Magic Energy Beam + Flare
    const beamGroup = new THREE.Group();
    const beamCore = new THREE.Mesh(
      lib.trackGeo(new THREE.CylinderGeometry(0.024, 0.04, 1, 10)),
      lib.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          blending: THREE.AdditiveBlending,
          transparent: true,
          opacity: 0.95,
          depthWrite: false,
        }),
      ),
    );
    const beamShell = new THREE.Mesh(
      lib.trackGeo(new THREE.CylinderGeometry(0.072, 0.125, 1, 12)),
      lib.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xffe896,
          blending: THREE.AdditiveBlending,
          transparent: true,
          opacity: 0.65,
          depthWrite: false,
        }),
      ),
    );
    beamGroup.add(beamShell, beamCore);
    beamGroup.visible = false;
    scene.add(beamGroup);

    const impactFlare = new THREE.Sprite(
      lib.trackMat(
        new THREE.SpriteMaterial({
          map: lib.textures.glowFlareTex,
          blending: THREE.AdditiveBlending,
          transparent: true,
          depthWrite: false,
        }),
      ),
    );
    impactFlare.visible = false;
    scene.add(impactFlare);

    const prayerMat = lib.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffe896,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const prayerCol = new THREE.Mesh(
      lib.trackGeo(new THREE.CylinderGeometry(0.75, 1.35, 4.4, 20, 1, true)),
      prayerMat,
    );
    prayerCol.position.set(-1.55, 2.1, 0);
    prayerCol.visible = false;
    scene.add(prayerCol);

    // Crisp 4-Point Champagne-Gold Diamond Star Sparkles (matches reference image exactly!)
    const SPARK_COUNT = tier === 'high' ? 18 : tier === 'mid' ? 14 : 10;
    const sparkData: SparkleState[] = Array.from({ length: SPARK_COUNT }, (_, i) => {
      const sprite = new THREE.Sprite(
        lib.trackMat(
          new THREE.SpriteMaterial({
            map: lib.textures.star4Tex,
            blending: THREE.AdditiveBlending,
            transparent: true,
            opacity: 0.9,
            depthWrite: false,
          }),
        ),
      );
      scene.add(sprite);
      return {
        vy: 0.24 + (i % 4) * 0.1,
        phase: i * 0.72,
        size: 0.2 + (i % 3) * 0.14,
        radius: 1.05 + (i % 5) * 0.45,
        sprite,
      };
    });

    const resizeToContainer = () => {
      const w = Math.max(240, Math.round(container.clientWidth || 500));
      const h = Math.max(140, Math.round(container.clientHeight || 295));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };

    const ro = new ResizeObserver(resizeToContainer);
    ro.observe(container);

    let frameId = 0;
    let alive = true;
    let lastTs = performance.now();
    let camShake = 0;

    function resetVisibility() {
      genieCup.visible = false;
      basket.visible = false;
      genie.root.visible = false;
      monster.root.visible = false;
      tramp.group.visible = false;
      beamGroup.visible = false;
      impactFlare.visible = false;
      prayerCol.visible = false;
      magicLight.intensity = 0;
      smokeSprites.forEach((p) => {
        p.visible = false;
      });
      crew.forEach((v) => {
        v.root.visible = true;
        v.root.rotation.set(0, 0, 0);
        v.root.scale.setScalar(1);
      });
    }

    function updateScene(elapsed: number, dt: number) {
      const mode = modeRef.current;
      const duration = SCENE_DURATIONS_SEC_3D[mode] ?? 12;
      const t = Math.min(elapsed, duration);
      const dark = darkRef.current;

      hemi.color.setHex(dark ? 0xbae6fd : 0xfff8ea);
      rimLight.color.setHex(dark ? 0x7dd3fc : 0xfde68a);

      camShake = Math.max(0, camShake - dt * 2.8);
      const shakeX = camShake > 0 ? Math.sin(elapsed * 58) * 0.07 * camShake : 0;
      const shakeY = camShake > 0 ? Math.cos(elapsed * 66) * 0.05 * camShake : 0;

      const aspectPull = camera.aspect < 1.65 ? (1.65 - camera.aspect) * 3.1 : 0;
      const camTargetX = Math.sin(elapsed * 0.32) * 0.42;
      const camTargetY = mode === 4 ? 2.15 : 1.84 + Math.cos(elapsed * 0.38) * 0.1;
      const camTargetZ = (mode === 1 || mode === 2 ? 8.1 : 7.25) + aspectPull;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, camTargetX, 3, dt) + shakeX;
      camera.position.y = THREE.MathUtils.damp(camera.position.y, camTargetY, 3, dt) + shakeY;
      camera.position.z = THREE.MathUtils.damp(camera.position.z, camTargetZ, 3, dt);
      camera.lookAt(0, mode === 4 ? 0.9 : 0.72, 0);

      const fadeIn = Math.min(1, elapsed / 0.55);
      const fadeOut = Math.min(1, Math.max(0, (duration - elapsed) / 0.55));
      canvas.style.opacity = String(Math.min(fadeIn, fadeOut));

      resetVisibility();

      // Gentle alive bob on Genie's translucent smoke wisps
      genie.smokeRibbon.children.forEach((child, idx) => {
        child.position.x = Math.sin(elapsed * 2.6 + idx * 1.1) * (0.09 * (1 - idx / 6));
      });

      if (mode === 0) {
        // --- Scene 0: Magic Genie Brass Cup Story ---
        genieCup.visible = true;
        basket.visible = true;
        genieCup.position.set(0, 0, 0);
        genieCup.rotation.set(
          0,
          t * 0.2,
          t >= 1.65 && t < 2.35 ? Math.sin(elapsed * 34) * 0.18 : 0,
        );

        _basketPos.set(-2.0, 1.32, -0.35);
        basket.position.copy(_basketPos);
        const tilt = t >= 5.9 && t < 7.2 ? Math.sin(((t - 5.9) / 1.3) * Math.PI) * -0.9 : 0;
        basket.rotation.set(0, 0.24, tilt);

        let tx = _basketPos.x + 0.15;
        let ty = _basketPos.y + 0.2;
        let tz = _basketPos.z;
        let tRot = 0;
        let tAlive = false;
        let tEmotion: Emotion = 'sleep';

        if (t < 0.7) {
          // sitting inside basket
        } else if (t < 1.65) {
          const p = (t - 0.7) / 0.95;
          tx = THREE.MathUtils.lerp(_basketPos.x + 0.15, -0.15, p);
          ty = THREE.MathUtils.lerp(_basketPos.y + 0.2, 0.68, p * p);
          tz = THREE.MathUtils.lerp(-0.35, 0.1, p);
          tRot = p * Math.PI * 2;
        } else if (t < 2.3) {
          if (t < 1.78) camShake = 0.34;
          const p = (t - 1.65) / 0.65;
          tx = THREE.MathUtils.lerp(-0.15, -1.15, p);
          ty = 0.68 * (1 - p) + Math.sin(p * Math.PI) * 1.02;
          tz = THREE.MathUtils.lerp(0.1, 0.35, p);
          tRot = (1 - p) * 1.05;
          magicLight.color.setHex(0xffe896);
          magicLight.position.set(0, 0.9, 0.6);
          magicLight.intensity = 4.2 * (1 - p);
        } else if (t < 4.1) {
          tx = -1.15;
          ty = 0;
          tz = 0.35;
          tEmotion = t > 3.1 ? 'awe' : 'sleep';
        } else if (t < 5.0) {
          const p = 1 - Math.pow(1 - (t - 4.1) / 0.9, 3);
          tx = THREE.MathUtils.lerp(-1.15, -0.82, p);
          ty = THREE.MathUtils.lerp(0, 1.5, p);
          tz = 0.35;
          tEmotion = 'awe';
        } else if (t < 6.4) {
          tx = -0.82;
          ty = 1.5 + Math.sin(elapsed * 4) * 0.08;
          tz = 0.35;
          tEmotion = 'awe';
        } else if (t < 7.2) {
          const p = (t - 6.4) / 0.8;
          tx = THREE.MathUtils.lerp(-0.82, -1.15, p);
          ty = THREE.MathUtils.lerp(1.5, 0, p);
          tz = 0.35;
          tEmotion = 'happy';
        } else if (t < 8.9) {
          tx = -1.15 + Math.sin(elapsed * 55) * 0.035;
          ty = 0;
          tz = 0.35;
          tEmotion = 'awe';
        } else {
          tx = -1.15;
          ty = Math.abs(Math.sin(elapsed * 6.5)) * 0.44;
          tz = 0.35;
          tAlive = true;
          tEmotion = 'cheering';
        }
        tomato.root.position.set(tx, ty, tz);
        tomato.root.rotation.set(0, tAlive ? 0.32 : 0, tRot);
        applyEmotion(tomato, tEmotion, elapsed, dt);
        animateLimbs(tomato, elapsed, tAlive, tAlive, tEmotion);
        updatePhysics(tomato, tracks[0], dt, ty < 0.05);

        if (t >= 2.05 && t < 3.6) {
          const sp = Math.min(1, (t - 2.05) / 1.0);
          smokeSprites.forEach((p, idx) => {
            p.visible = true;
            const frac = idx / smokeSprites.length;
            p.position.set(
              Math.sin(elapsed * 5.2 + idx * 1.4) * (0.14 + frac * 0.28),
              0.68 + frac * 1.5 * sp,
              Math.cos(elapsed * 4.5 + idx) * 0.12,
            );
            const sz = (0.45 + frac * 0.95) * sp;
            p.scale.set(sz, sz, 1);
          });
          magicLight.color.setHex(0x7dd3fc);
          magicLight.position.set(0, 1.35, 0.7);
          magicLight.intensity = 4.6 * sp;
        }

        if (t >= 2.7) {
          genie.root.visible = true;
          const gp = Math.min(1, (t - 2.7) / 1.15);
          const overshoot = gp < 1 ? 1 + Math.sin(gp * Math.PI) * 0.14 : 1;
          genie.root.position.set(0, 0.56 + Math.sin(elapsed * 3.1) * 0.08, -0.05);
          genie.root.scale.setScalar(0.95 * gp * overshoot);
          genie.root.rotation.y = t >= 4.0 && t < 7.2 ? -0.56 : 0.2;
          genie.head.rotation.y = Math.sin(elapsed * 1.8) * 0.12;
          const casting = (t >= 5.3 && t < 7.0) || (t >= 8.7 && t < 10.2);
          genie.leftArm.rotation.z = casting ? -0.78 + Math.sin(elapsed * 8) * 0.14 : -0.14;
          genie.rightArm.rotation.z = casting ? 0.78 - Math.sin(elapsed * 8) * 0.14 : 0.14;

          if (t >= 5.45 && t < 6.85) {
            beamGroup.visible = true;
            impactFlare.visible = true;
            _beamStart.set(-0.55, 1.82, 0.12);
            _beamEnd.set(_basketPos.x + 0.12, _basketPos.y + 0.22, _basketPos.z);
            positionBeam(beamGroup, _beamStart, _beamEnd);
            impactFlare.position.copy(_beamEnd);
            const fl = 0.92 + Math.sin(elapsed * 28) * 0.26;
            impactFlare.scale.set(fl, fl, 1);
            magicLight.color.setHex(0xffe896);
            magicLight.position.copy(_beamEnd);
            magicLight.intensity = 6.8;
          }
        }

        const spills = [
          { rig: carrot, idx: 1, rx: 1.25, rz: 0.25, start: 6.1 },
          { rig: brinjal, idx: 2, rx: 2.02, rz: -0.15, start: 6.32 },
          { rig: cabbage, idx: 3, rx: -2.02, rz: 0.22, start: 6.55 },
        ];
        spills.forEach((s) => {
          if (t < s.start) {
            s.rig.root.visible = false;
            return;
          }
          const aliveV = t >= 8.9;
          let vx = s.rx;
          let vy = 0;
          let vz = s.rz;
          let rot = 0;
          if (t < s.start + 0.85) {
            const p = (t - s.start) / 0.85;
            vx = THREE.MathUtils.lerp(_basketPos.x, s.rx, p);
            vy = _basketPos.y * (1 - p * p) + Math.sin(p * Math.PI) * 0.82;
            vz = THREE.MathUtils.lerp(_basketPos.z, s.rz, p);
            rot = (1 - p) * Math.PI * 1.8;
          } else if (!aliveV) {
            vx += Math.sin(elapsed * 55 + s.idx) * 0.035;
          } else {
            vy = Math.abs(Math.sin(elapsed * 6.5 + s.idx * 0.9)) * 0.38;
          }
          const emo: Emotion = aliveV ? 'cheering' : 'awe';
          s.rig.root.position.set(vx, vy, vz);
          s.rig.root.rotation.set(0, vx < 0 ? 0.3 : -0.3, rot);
          applyEmotion(s.rig, emo, elapsed + s.idx, dt);
          animateLimbs(s.rig, elapsed + s.idx * 0.6, aliveV, aliveV, emo);
          updatePhysics(s.rig, tracks[s.idx], dt, vy < 0.05);
        });
      } else if (mode === 1) {
        basket.visible = true;
        basket.position.set(-2.25, 0, -0.4);
        genie.root.visible = true;
        genie.root.position.set(2.1, 0.3 + Math.sin(elapsed * 3) * 0.1, -0.3);
        genie.root.rotation.y = -0.48;
        genie.root.scale.setScalar(0.84);

        crew.forEach((rig, idx) => {
          const ang = elapsed * (0.95 + idx * 0.07) + idx * (Math.PI / 2);
          const x = Math.cos(ang) * 2.0;
          const z = Math.sin(ang) * 1.05;
          const y = Math.abs(Math.sin(elapsed * 7 + idx)) * 0.14;
          rig.root.position.set(x, y, z);
          rig.root.rotation.y = -ang;
          applyEmotion(rig, 'happy', elapsed + idx, dt);
          animateLimbs(rig, elapsed + idx, true, true, 'happy');
          updatePhysics(rig, tracks[idx], dt, y < 0.04);
        });
      } else if (mode === 2) {
        const prog = t / duration;
        const leadX = -3.8 + prog * 7.6;
        genie.root.visible = true;
        genie.root.position.set(leadX + 1.05, 0.34 + Math.sin(elapsed * 4) * 0.12, 0);
        genie.root.rotation.y = Math.PI * 0.42;
        genie.root.scale.setScalar(0.8);

        crew.forEach((rig, idx) => {
          const x = leadX - idx * 0.96;
          const hop = Math.abs(Math.sin(elapsed * 6.8 + idx * 0.65)) * 0.4;
          rig.root.position.set(x, hop, Math.sin(elapsed * 2 + idx) * 0.18);
          rig.root.rotation.y = Math.PI * 0.44;
          applyEmotion(rig, 'cheering', elapsed + idx, dt);
          animateLimbs(rig, elapsed + idx * 0.6, true, true, 'cheering');
          updatePhysics(rig, tracks[idx], dt, hop < 0.05);
        });
      } else if (mode === 3) {
        // --- Scene 3: Reference Kitchen Ensemble Showcase! ---
        genieCup.visible = true;
        genieCup.position.set(-1.35, 0, -0.35);
        basket.visible = true;
        basket.position.set(0.05, 0, -0.25);
        genie.root.visible = true;
        genie.root.position.set(1.65, 0.42 + Math.sin(elapsed * 2.8) * 0.1, -0.45);
        genie.root.rotation.y = -0.32;
        genie.root.scale.setScalar(0.88);
        genie.leftArm.rotation.z = -0.18 + Math.sin(elapsed * 2.2) * 0.08;
        genie.rightArm.rotation.z = 0.18 - Math.sin(elapsed * 2.2) * 0.08;

        const posXs = [-2.05, -0.82, 0.92, 2.02];
        crew.forEach((rig, idx) => {
          const y = Math.abs(Math.sin(elapsed * 4.2 + idx * 0.9)) * 0.12;
          rig.root.position.set(posXs[idx], y, 0.52);
          rig.root.rotation.y = posXs[idx] < 0 ? 0.24 : -0.24;
          applyEmotion(rig, 'happy', elapsed + idx, dt);
          animateLimbs(rig, elapsed + idx * 0.7, true, false, 'happy');
          updatePhysics(rig, tracks[idx], dt, y < 0.04);
        });
      } else if (mode === 4) {
        tramp.group.visible = true;
        let impactFlex = 0;
        crew.forEach((rig, idx) => {
          const ph = elapsed * 4.8 + idx * 1.15;
          const s = Math.abs(Math.sin(ph));
          const jump = s * 1.65;
          if (s < 0.18) impactFlex = Math.max(impactFlex, (0.18 - s) * 0.42);
          rig.root.position.set(-1.26 + idx * 0.84, 0.28 + jump, 0);
          rig.root.rotation.set(
            0,
            (idx < 2 ? 0.26 : -0.26) + Math.sin(ph) * 0.3,
            Math.sin(ph) * 0.22,
          );
          applyEmotion(rig, 'cheering', elapsed + idx, dt);
          animateLimbs(rig, elapsed + idx, true, false, 'cheering');
          updatePhysics(rig, tracks[idx], dt, jump < 0.08);
        });
        tramp.mat.position.y = 0.28 - impactFlex;

        genie.root.visible = true;
        genie.root.position.set(0, 1.48 + Math.sin(elapsed * 3.5) * 0.12, -0.95);
        genie.root.scale.setScalar(0.84);
        genie.leftArm.rotation.z = -0.65 + Math.sin(elapsed * 8) * 0.22;
        genie.rightArm.rotation.z = 0.65 - Math.sin(elapsed * 8) * 0.22;
      } else {
        const monsterHomeX = 1.65;
        let mx = 4.2;
        let my = 0;
        let mRot = 0;
        let hurt = false;
        if (t < 1.8) {
          const p = 1 - Math.pow(1 - t / 1.8, 2);
          mx = THREE.MathUtils.lerp(4.2, monsterHomeX, p);
          my = Math.abs(Math.sin(t * 7)) * 0.16;
          if (Math.abs(Math.sin(t * 7)) < 0.12) camShake = 0.28;
        } else if (t < 6.8) {
          mx = monsterHomeX;
        } else if (t < 9.1) {
          mx = monsterHomeX + Math.sin(elapsed * 28) * 0.11;
          hurt = Math.sin(elapsed * 22) > 0;
          camShake = 0.28;
        } else if (t < 10.6) {
          const p = (t - 9.1) / 1.5;
          mx = monsterHomeX + p * 4.5;
          my = Math.sin(p * Math.PI) * 1.62;
          mRot = p * Math.PI * 3.4;
          hurt = true;
        }
        monster.root.visible = t < 10.6;
        monster.root.position.set(mx, my, 0);
        monster.root.rotation.set(0, -0.55, mRot);
        monster.rightArm.rotation.z = t >= 1.8 && t < 9.1 ? 0.98 : Math.sin(elapsed * 7) * 0.25;
        monster.jaw.position.y = hurt ? 0.7 : 0.78 + Math.sin(elapsed * 9) * 0.03;
        monster.leftBrow.rotation.z = hurt ? 1.8 : 1.15;
        monster.rightBrow.rotation.z = hurt ? -1.8 : -1.15;
        monster.root.scale.setScalar(hurt ? 0.96 + Math.sin(elapsed * 40) * 0.04 : 1);

        const isCrying = t >= 2.0 && t < 9.4;
        const isPraying = t >= 3.4 && t < 5.8;
        const isCheering = t >= 10.8;
        prayerCol.visible = isPraying;
        if (isPraying) {
          prayerMat.opacity = 0.14 + Math.sin(((t - 3.4) / 2.4) * Math.PI) * 0.24;
          magicLight.color.setHex(0xffe896);
          magicLight.position.set(-1.55, 1.5, 0.8);
          magicLight.intensity = 6.0;
        }

        const trioEmo: Emotion = isCheering
          ? 'cheering'
          : isPraying
            ? 'praying'
            : isCrying
              ? 'crying'
              : t >= 1.4
                ? 'scared'
                : 'happy';
        const trio = [
          { rig: carrot, idx: 1 },
          { rig: brinjal, idx: 2 },
          { rig: cabbage, idx: 3 },
        ];
        trio.forEach((entry, i) => {
          const x = -2.15 + i * 0.65;
          const y = isCheering ? Math.abs(Math.sin(elapsed * 7.5 + i * 1.1)) * 0.44 : 0;
          const jit = isCrying ? Math.sin(elapsed * 45 + i) * 0.032 : 0;
          entry.rig.root.position.set(x + jit, y, 0.2);
          entry.rig.root.rotation.y = 0.52;
          applyEmotion(entry.rig, trioEmo, elapsed + i * 0.4, dt);
          animateLimbs(entry.rig, elapsed + i, true, isCheering, trioEmo);
          updatePhysics(entry.rig, tracks[entry.idx], dt, y < 0.05);
        });

        let tx = 0.15;
        let ty = 0;
        let tz = 0.2;
        let tomEmo: Emotion = 'happy';
        if (t >= 1.8 && t < 9.1) {
          tx = mx - 0.88;
          ty = my + 1.48 + Math.sin(elapsed * 12) * 0.06;
          tz = 0.35;
          tomEmo = 'crying';
        } else if (t >= 9.1 && t < 10.8) {
          const p = 1 - Math.pow(1 - (t - 9.1) / 1.7, 2);
          tx = THREE.MathUtils.lerp(monsterHomeX - 0.88, 1.15, p);
          ty = THREE.MathUtils.lerp(1.48, 0, p) + Math.sin(p * Math.PI) * 0.7;
          tz = 0.2;
          tomEmo = 'awe';
        } else if (t >= 10.8) {
          tx = 1.15;
          ty = Math.abs(Math.sin(elapsed * 7.5)) * 0.48;
          tz = 0.2;
          tomEmo = 'cheering';
        } else if (t >= 1.2) {
          tomEmo = 'scared';
        }
        tomato.root.position.set(tx, ty, tz);
        tomato.root.rotation.y = isCheering ? -0.45 : 0.32;
        applyEmotion(tomato, tomEmo, elapsed, dt);
        animateLimbs(tomato, elapsed, true, isCheering, tomEmo);
        updatePhysics(tomato, tracks[0], dt, ty < 0.05);

        if (t >= 5.2) {
          genie.root.visible = true;
          const fighting = t >= 6.6 && t < 9.9;
          let gx = -0.15;
          let gy = 0.48;
          let gs = 0.9;
          if (t < 6.4) {
            const p = 1 - Math.pow(1 - (t - 5.2) / 1.2, 3);
            gx = THREE.MathUtils.lerp(-1.55, -0.15, p);
            gy = THREE.MathUtils.lerp(2.2, 0.48, p);
            gs = 0.35 + p * 0.55;
          } else if (fighting) {
            gx += Math.sin(elapsed * 22) * 0.07;
          }
          genie.root.position.set(gx, gy + Math.sin(elapsed * 3.5) * 0.08, -0.1);
          genie.root.rotation.y = Math.PI * 0.32;
          genie.root.scale.setScalar(gs);
          genie.leftBrow.rotation.z = fighting ? Math.PI / 2 - 0.3 : Math.PI / 2;
          genie.rightBrow.rotation.z = fighting ? Math.PI / 2 + 0.3 : Math.PI / 2;
          genie.rightArm.rotation.z = fighting ? 1.12 + Math.sin(elapsed * 18) * 0.12 : 0.22;

          if (fighting && t < 9.6) {
            beamGroup.visible = true;
            impactFlare.visible = true;
            _beamStart.set(gx + 0.55, gy + 1.15, 0);
            _beamEnd.set(mx - 0.35, my + 0.95, 0);
            positionBeam(beamGroup, _beamStart, _beamEnd);
            impactFlare.position.copy(_beamEnd);
            const fl = 1.1 + Math.sin(elapsed * 32) * 0.36;
            impactFlare.scale.set(fl, fl, 1);
            magicLight.color.setHex(0xffe896);
            magicLight.position.copy(_beamEnd);
            magicLight.intensity = 8.0;
          }
        }
      }

      // Crisp 4-point diamond star sparkles drifting gently around characters
      sparkData.forEach((s, i) => {
        const a = elapsed * 0.52 + s.phase;
        s.sprite.position.set(
          Math.cos(a) * s.radius,
          0.35 + ((elapsed * s.vy + s.phase) % 2.45),
          Math.sin(a * 0.85) * (0.7 + (i % 3) * 0.28),
        );
        const pulse = 0.55 + 0.45 * Math.sin(elapsed * 3.8 + s.phase);
        const sc = s.size * (0.55 + pulse * 0.72);
        s.sprite.scale.set(sc, sc, 1);
      });

      if (elapsed >= duration && !completedRef.current) {
        completedRef.current = true;
        onCompleteRef.current?.();
      }
    }

    const minFrameMs = isLow ? 40 : 0;
    let lastDraw = 0;

    const tick = (now: number) => {
      if (!alive) return;
      frameId = requestAnimationFrame(tick);
      if (document.hidden) {
        lastTs = now;
        return;
      }
      if (minFrameMs > 0 && now - lastDraw < minFrameMs) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      lastDraw = now;
      elapsedRef.current += dt;
      updateScene(elapsedRef.current, dt);
      renderer.render(scene, camera);
    };

    frameId = requestAnimationFrame(tick);

    return () => {
      alive = false;
      cancelAnimationFrame(frameId);
      ro.disconnect();
      canvas.removeEventListener('webglcontextlost', onContextLost);
      lib.dispose();
      envTex.dispose();
      renderer.dispose();
      if (canvas.parentNode === container) container.removeChild(canvas);
    };
  }, [visible]);

  if (!visible) return null;

  return <div ref={mountRef} className={className} aria-hidden="true" />;
}
