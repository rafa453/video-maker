import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createBedroomWorld, createSunnyParkWorld } from './environments.js';

/**
 * Deterministic 30 FPS 1080x1920 Shot Director & Caption Compositor
 * Exposes window.renderAtTime(t) and window.renderFrame(frameIdx) for Playwright capture,
 * plus live preview playback when opened interactively in a browser.
 */

const WIDTH = 1080;
const HEIGHT = 1920;
const FPS = 30;

const webglCanvas = document.getElementById('webgl-canvas');
const dissolveCanvas = document.getElementById('dissolve-canvas');
const dissolveCtx = dissolveCanvas.getContext('2d');
const hudCanvas = document.getElementById('hud-canvas');
const hudCtx = hudCanvas.getContext('2d');

const renderer = new THREE.WebGLRenderer({
  canvas: webglCanvas,
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(1);
renderer.setSize(WIDTH, HEIGHT, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // Three.js r186 soft PCF shadow default

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x17203d);
scene.fog = new THREE.FogExp2(0x161e3a, 0.022);

const camera = new THREE.PerspectiveCamera(55, WIDTH / HEIGHT, 0.1, 100);

// 4x MSAA HalfFloat Post-Processing Stack (STYLE_GUIDE.md Section 2.4 + threejs-postprocessing r186)
const rt = new THREE.WebGLRenderTarget(WIDTH, HEIGHT, {
  type: THREE.HalfFloatType,
  samples: 4,
});
const composer = new EffectComposer(renderer, rt);
composer.setSize(WIDTH, HEIGHT);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(new THREE.Vector2(WIDTH, HEIGHT), 0.28, 0.28, 0.92);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// Build both 3D sets
const bedroom = createBedroomWorld();
const sunnyPark = createSunnyParkWorld();
scene.add(bedroom.group);
scene.add(sunnyPark.group);

// Load frame-exact v2 voiceover & caption timeline (with 0.35s pause before flashback + extended ending sigh!)
const timelineResp = await fetch('/assets/timeline_v2.json');
const timeline = await timelineResp.json();

// Math & Easing Helpers
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const easeOutCubic = (x) => 1 - Math.pow(1 - clamp01(x), 3);
const easeInOutCubic = (x) => {
  const u = clamp01(x);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
};
const easeOutBack = (x) => {
  const u = clamp01(x);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
};

function isSpeakingAt(t) {
  for (const w of timeline.words) {
    if (t >= w.start && t <= w.end) {
      // Stepped 3-frame syllable toggle for snappy cartoon visemes
      const frame = Math.floor(t * FPS);
      return Math.floor(frame / 3) % 2 === 0;
    }
  }
  return false;
}

/**
 * Configure Bedroom State for Shot 1 (0..2.667s), Shot 2 (2.667..5.30s), or Shot 4 (8.133..10.00s)
 */
function configureBedroomAt(t, shotNum) {
  bedroom.group.visible = true;
  sunnyPark.group.visible = false;

  const lampOn = shotNum === 1 && t < 2.22;
  scene.background.setHex(lampOn ? 0x263252 : 0x111833);
  scene.fog = new THREE.FogExp2(lampOn ? 0x243050 : 0x101730, 0.022);

  bedroom.lampLight.intensity = lampOn ? 2.2 : 0.0;
  bedroom.warmBounceLight.intensity = lampOn ? 1.15 : 0.0;
  bedroom.shadeMat.emissiveIntensity = lampOn ? 0.42 : 0.0;
  bedroom.moonBeam.visible = !lampOn;
  bedroom.moonDirLight.intensity = lampOn ? 0.75 : 1.55;
  bedroom.hemi.intensity = lampOn ? 0.88 : 0.58;

  // Hide wall safety plaque only during tight Shot 2 cutaway pod close-up so the circular pod rim never collides with the wall frame behind it!
  bedroom.signCanvas.parentElement; // no-op
  bedroom.group.children.forEach((ch) => {
    if (ch.geometry && ch.geometry.parameters && ch.geometry.parameters.width === 0.82) {
      ch.visible = (shotNum !== 2);
    }
  });
  bedroom.drawSafetySign(bedroom.signCanvas, shotNum === 1 ? 4 : 0);
  bedroom.signTex.needsUpdate = true;

  // Bedside LED Clock
  if (shotNum === 1) {
    bedroom.drawClockLED(bedroom.clockCanvas, '10:00 PM', false);
    bedroom.clockRedGlow.intensity = 0;
  } else if (shotNum === 2) {
    bedroom.drawClockLED(bedroom.clockCanvas, '10:01 PM', false);
    bedroom.clockRedGlow.intensity = 0;
  } else {
    // Shot 4: Glaring 03:47 AM!
    const blinkColon = Math.floor(t * 2) % 2 === 0 ? '03:47 AM' : '03 47 AM';
    bedroom.drawClockLED(bedroom.clockCanvas, blinkColon, true);
    bedroom.clockRedGlow.intensity = 0.25;
  }
  bedroom.clockTex.needsUpdate = true;

  const frame = Math.floor(t * FPS);

  if (shotNum === 1) {
    // SHOT 1 (0.00s - 2.667s): Medium High-Angle Sealed Dolly Push-In; reaches right arm to pull lamp switch at 2.22s!
    bedroom.brainPod.scale.setScalar(0.0001);
    bedroom.thoughtTrail.visible = false;
    bedroom.podLight.intensity = 0;

    camera.fov = 55;
    camera.updateProjectionMatrix();
    const u = easeOutCubic(t / 2.60);
    camera.position.set(
      THREE.MathUtils.lerp(0.28, 0.24, u),
      THREE.MathUtils.lerp(1.56, 1.46, u),
      THREE.MathUtils.lerp(2.74, 2.34, u)
    );
    camera.lookAt(0.26, 1.04, -0.48);

    // Pull-chain reach from t = 1.50 -> 2.22 -> return to bed 2.22 -> 2.62
    let reach = 0;
    if (t >= 1.45 && t < 2.22) {
      reach = easeInOutCubic((t - 1.45) / 0.72);
    } else if (t >= 2.22) {
      reach = 1 - easeOutCubic((t - 2.22) / 0.36);
    }

    // Lamp pull-chain tug & swing
    const tug = (t >= 2.12 && t <= 2.30) ? Math.sin(((t - 2.12) / 0.18) * Math.PI) : 0;
    bedroom.pullChainGroup.position.y = 1.02 - tug * 0.06;
    bedroom.pullChainGroup.rotation.z = t >= 2.22 ? Math.sin((t - 2.22) * 14) * Math.exp(-(t - 2.22) * 3.5) * 0.25 : 0;

    const blink = (frame >= 24 && frame <= 26); // snappy 3-frame blink at 0.8s
    bedroom.heroStickman.mesh.position.set(-0.08, 0.18, -0.44);
    bedroom.heroStickman.mesh.scale.set(1, 1, 1);
    bedroom.heroStickman.update({
      stance: 'in_bed',
      expression: t < 2.24 ? 'drowsy' : 'sleeping',
      blink,
      mouth: t >= 2.24 ? 'smirk' : (t >= 0.95 && t <= 1.35 ? 'small_o' : 'closed'),
      rimTint: lampOn ? '#DFD4C8' : '#C8C2DC',
      headSinkY: t >= 2.22 ? easeOutCubic((t - 2.22) / 0.38) * 0.08 : Math.sin(t * 2.5) * 0.015,
      headTilt: reach * 0.10,
      faceTurn: reach * 0.22,
      leftArm: { dx: -0.18, dy: 0.56, bendX: -0.22, bendY: 0.10 },
      rightArm: {
        dx: THREE.MathUtils.lerp(0.20, 1.32, reach),
        dy: THREE.MathUtils.lerp(0.56, 0.02 + tug * 0.14, reach),
        bendX: THREE.MathUtils.lerp(0.22, 0.55, reach),
        bendY: THREE.MathUtils.lerp(0.10, 0.22, reach),
      },
    });
    bedroom.heroStickman.orientToCamera(camera, 0.14);
  } else if (shotNum === 2) {
    // SHOT 2 (2.667s - 5.567s): Snap Panic Close-Up + 3D Cutaway "BRAIN ARCHIVE" Pod Reveal + 0.36s Comedic Pause!
    const dt = t - 2.667;
    camera.fov = 54;
    camera.updateProjectionMatrix();

    // Framed so BOTH panicked protagonist (bottom-left) AND full blue 3D ring (top-right) fit 100% inside 9:16 with clean right margin!
    const punch = easeOutCubic(Math.min(1, dt / 0.42));
    const creep = clamp01((dt - 0.42) / 2.4);
    camera.position.set(
      THREE.MathUtils.lerp(0.14, 0.16, punch) + creep * 0.02,
      THREE.MathUtils.lerp(1.44, 1.42, punch),
      THREE.MathUtils.lerp(2.46, 2.18, punch) - creep * 0.05
    );
    camera.lookAt(0.14, 1.32, -0.32);

    // Squash-and-stretch jolt when eyes snap open at t = 2.68s!
    const jolt = 0.085 * Math.exp(-6.5 * dt) * Math.cos(20 * dt);
    bedroom.heroStickman.mesh.position.set(-0.08, 0.20, -0.44);
    bedroom.heroStickman.mesh.scale.set(1 - jolt, 1 + jolt, 1);

    const podAppear = dt >= 0.16 ? easeOutBack((dt - 0.16) / 0.38) : 0.0001;
    bedroom.brainPod.scale.setScalar(Math.max(0.0001, podAppear * 0.92));
    bedroom.brainPod.position.set(0.36, 1.72 + Math.sin(t * 3.5) * 0.015, -0.10);
    bedroom.brainPod.lookAt(camera.position.x, 1.72, camera.position.z);
    bedroom.thoughtTrail.visible = dt >= 0.12;
    bedroom.podLight.intensity = podAppear > 0.1 ? 0.48 : 0;

    // Mini Brain Stickman (positioned in lower pod clear of all monitor text!) slams the red "CRINGE 2021" button at t = 3.52s!
    const btnHit = t >= 3.52;
    const slamProg = t >= 3.32 && t < 3.52 ? clamp01((t - 3.32) / 0.20) : (btnHit ? 1.0 : 0);
    bedroom.redBtn.position.y = -0.09 - (btnHit ? 0.014 : 0);
    bedroom.drawBrainScreen(bedroom.brainScreenCanvas, btnHit);
    bedroom.brainScreenTex.needsUpdate = true;

    bedroom.miniBrainStickman.update({
      stance: 'standing',
      expression: 'smug',
      blink: (frame >= 118 && frame <= 119),
      mouth: isSpeakingAt(t) ? 'talk_open' : 'smirk',
      faceTurn: 0.24,
      leftArm: { dx: -0.18, dy: 0.58, bendX: -0.20, bendY: 0.08 },
      rightArm: {
        dx: THREE.MathUtils.lerp(0.55, 1.02, slamProg),
        dy: THREE.MathUtils.lerp(-0.28, 0.36, slamProg),
        bendX: 0.42,
        bendY: -0.16,
        smear: (t >= 3.44 && t <= 3.54),
      },
    });

    // During the 0.36s comedic dread pause (5.19s..5.56s) after "stranger?", hero does a mortified slow eye-twitch hold!
    const inPauseBeat = t >= 5.19;
    const glancePod = dt > 0.45 ? easeOutCubic((dt - 0.45) / 0.3) : 0;
    bedroom.heroStickman.update({
      stance: 'in_bed',
      expression: 'shock_panic',
      blink: (frame >= 132 && frame <= 133),
      mouth: inPauseBeat ? 'frown' : (btnHit ? 'grit_teeth' : 'small_o'),
      pupilShiftX: inPauseBeat ? 0.0 : glancePod * 0.72,
      pupilShiftY: inPauseBeat ? 0.0 : -glancePod * 0.52,
      sweatDrop: dt > 0.25,
      sweatDropOffsetY: clamp01((dt - 0.25) / 1.8),
      rimTint: '#C8C2DC',
      leftArm: { dx: -0.26, dy: 0.42, bendX: -0.34, bendY: 0.12 },
      rightArm: { dx: 0.26, dy: 0.42, bendX: 0.34, bendY: 0.12 },
    });
    bedroom.heroStickman.orientToCamera(camera, 0.12);
  } else {
    // SHOT 4 (8.500s - 10.867s): LOCKED STATIC DEADPAN COMEDY PUNCHLINE AT 03:47 AM + EXTENDED EXASPERATED SIGH!
    bedroom.brainPod.scale.setScalar(0.0001);
    bedroom.thoughtTrail.visible = false;
    bedroom.podLight.intensity = 0;

    camera.fov = 55;
    camera.updateProjectionMatrix();
    camera.position.set(0.28, 1.48, 2.38);
    camera.lookAt(0.25, 1.08, -0.52);

    // Exasperated sigh plays from 9.94s to 10.62s: chest rises slightly on inhale (9.84..9.96s) then slumps deeply into pillow (9.96..10.55s)!
    const inhale = (t >= 9.80 && t < 9.96) ? Math.sin(((t - 9.80) / 0.16) * Math.PI) * 0.035 : 0;
    const sinkProg = t >= 9.96 ? easeInOutCubic((t - 9.96) / 0.56) : 0;
    const blink = (frame >= 295 && frame <= 298) || (t >= 10.22); // blink at sigh onset, then defeated heavy half-closed eyes!

    bedroom.heroStickman.mesh.position.set(-0.08, 0.24 + inhale - sinkProg * 0.10, -0.44);
    bedroom.heroStickman.mesh.scale.set(1 + sinkProg * 0.04, 1 - sinkProg * 0.04 + inhale * 0.5, 1);
    bedroom.heroStickman.update({
      stance: 'sitting_up_bed',
      expression: t >= 10.18 ? 'drowsy' : 'insomnia_3am',
      blink: (frame >= 295 && frame <= 297),
      mouth: (t >= 9.94 && t <= 10.42) ? 'small_o' : 'frown',
      sweatDrop: true,
      sweatDropOffsetY: 0.45 + sinkProg * 0.35,
      rimTint: '#C8C2DC',
      headSinkY: sinkProg * 0.11,
      leftArm: { dx: -0.22, dy: 0.44 + sinkProg * 0.08, bendX: -0.34, bendY: 0.16 },
      rightArm: { dx: 0.22, dy: 0.44 + sinkProg * 0.08, bendX: 0.34, bendY: 0.16 },
    });
    bedroom.heroStickman.orientToCamera(camera, 0.14);
  }
}

/**
 * Configure Sunny 2021 Park Sidewalk Flashback for Shot 3 (5.567s dissolve..8.500s)
 * STRICT CONTINUITY RULE:
 *   - Protagonist (yellow "2021" shirt): STRICTLY ON THE LEFT (x = -0.82m) throughout the entire shot!
 *   - Waving Woman (purple shirt): CENTER/RIGHT (starts x = +0.06m -> walks right to x = +0.68m, lowering arm cleanly before Cool Guy!)
 *   - Tall Sunglasses Guy (teal shirt): FAR RIGHT (x = +1.34m), revealed when camera pulls back & trucks right!
 *   - 2021 CAFE sign sits back at z = -1.56m (~1.9m Z-depth separation behind characters at z = +0.20..+0.42m).
 */
function configureSunnyFlashbackAt(t) {
  bedroom.group.visible = false;
  sunnyPark.group.visible = true;

  scene.background.setHex(0x8ec5f8);
  scene.fog = new THREE.Fog(0xd4ebfc, 16, 55);
  sunnyPark.updateGrass(t);

  const localT = Math.max(0, t - 5.567);
  const frame = Math.floor(t * FPS);

  // Opening Two-Shot frames Protagonist (LEFT, -0.76m) & Woman (CENTER/RIGHT, +0.05m), keeping Cool Guy (+1.18m) off-screen right.
  // At t = 6.42s..7.36s, camera pulls back to z = 5.18m & trucks right so ALL THREE characters + waving hands fit 100% uncropped in 9:16!
  const revealU = t >= 6.42 ? easeInOutCubic((t - 6.42) / 0.94) : 0;

  camera.fov = 54;
  camera.updateProjectionMatrix();
  camera.position.set(
    THREE.MathUtils.lerp(-0.36, 0.24, revealU),
    THREE.MathUtils.lerp(1.36, 1.54, revealU),
    THREE.MathUtils.lerp(2.78, 5.18, revealU)
  );
  camera.lookAt(
    THREE.MathUtils.lerp(-0.36, 0.24, revealU),
    1.04,
    0.16
  );

  // 1. LEFT: 2021 Hero (yellow "2021" shirt) — LOCKED strictly on the LEFT at x = -0.76m, z = +0.42m!
  const awkwardHit = t >= 7.42;
  const awkwardDt = Math.max(0, t - 7.42);
  const droop = awkwardHit ? easeOutCubic(awkwardDt / 0.85) : 0;
  const heroWave = Math.sin(localT * 15.0);
  const shockJolt = awkwardHit ? 0.075 * Math.exp(-7 * awkwardDt) * Math.cos(22 * awkwardDt) : 0;

  sunnyPark.youngHeroStickman.mesh.position.set(-0.76, 0, 0.42);
  sunnyPark.youngHeroStickman.mesh.scale.set(1 + shockJolt, 1 - shockJolt, 1);
  sunnyPark.youngHeroStickman.update({
    stance: 'standing',
    expression: awkwardHit ? 'shock_panic' : 'happy_wave',
    blink: (frame >= 196 && frame <= 197),
    mouth: awkwardHit ? 'grit_teeth' : 'happy_open',
    blush: awkwardHit,
    sweatDrop: awkwardHit,
    sweatDropOffsetY: clamp01(awkwardDt / 0.9),
    pupilShiftX: awkwardHit ? 0.72 : 0.25,
    faceTurn: 0.24, // Always facing right toward Woman & Cool Guy!
    bodyBob: awkwardHit ? 0 : Math.abs(Math.sin(localT * 7.5)) * -0.025,
    leftArm: { dx: -0.20, dy: 0.66, bendX: -0.22, bendY: 0.08 },
    rightArm: awkwardHit
      ? {
          // Raised right waving hand wilts slowly downward in mortified realization
          dx: THREE.MathUtils.lerp(0.50, 0.24, droop),
          dy: THREE.MathUtils.lerp(-0.48, 0.34, droop),
          bendX: 0.32,
          bendY: 0.06,
        }
      : {
          dx: 0.48 + heroWave * 0.16,
          dy: -0.52 + Math.abs(heroWave) * 0.08,
          bendX: 0.32,
          bendY: -0.10,
          smear: Math.abs(Math.cos(localT * 15.0)) > 0.84,
        },
  });
  sunnyPark.youngHeroStickman.orientToCamera(camera, 0.12);

  // 2. CENTER / RIGHT: Waving Woman (purple shirt) — starts at x = +0.05m (CENTER/RIGHT of opening frame)
  // and walks right to x = +0.54m (stopping 0.64m clear of Cool Guy at x = +1.18m, lowering her right arm so ZERO torso clipping occurs!)
  const walkU = t >= 6.38 ? easeInOutCubic((t - 6.38) / 1.25) : 0;
  const girlX = THREE.MathUtils.lerp(0.05, 0.54, walkU);
  sunnyPark.girlStickman.mesh.position.set(girlX, 0, 0.22);
  const girlWalking = t >= 6.38 && t <= 7.65;
  const girlWaveAngle = Math.sin(localT * 13.0);
  // Smoothly lower her waving right arm as she nears Cool Guy (walkU 0.45 -> 1.0) so her hand stays <= x = +0.88m (0.33m clear of Cool Guy!)
  const lowerArmU = clamp01((walkU - 0.45) / 0.55);

  sunnyPark.girlStickman.update({
    stance: 'standing',
    expression: 'happy_wave',
    blink: (frame >= 188 && frame <= 189),
    mouth: 'happy_open',
    faceTurn: THREE.MathUtils.lerp(0.16, 0.30, walkU),
    walkPhase: localT * 11.0,
    walkAmp: girlWalking ? 0.80 : 0.0,
    bodyBob: girlWalking ? -Math.abs(Math.sin(localT * 11.0)) * 0.038 : 0,
    leftArm: { dx: -0.20, dy: 0.62, bendX: -0.20, bendY: 0.08 },
    rightArm: {
      dx: THREE.MathUtils.lerp(0.42 + girlWaveAngle * 0.12, 0.16, lowerArmU),
      dy: THREE.MathUtils.lerp(-0.48 + Math.abs(girlWaveAngle) * 0.07, 0.56, lowerArmU),
      bendX: THREE.MathUtils.lerp(0.28, 0.18, lowerArmU),
      bendY: THREE.MathUtils.lerp(-0.10, 0.08, lowerArmU),
      smear: lowerArmU < 0.2 && Math.abs(Math.cos(localT * 13.0)) > 0.86,
    },
  });
  sunnyPark.girlStickman.orientToCamera(camera, 0.12);

  // 3. FAR RIGHT: Tall Cool Sunglasses Guy (x = +1.18m, z = +0.22m, revealed cleanly on the FAR RIGHT with full uncropped waving arm!)
  const coolWave = Math.sin(localT * 10.0 + 0.8);
  sunnyPark.coolGuyStickman.mesh.position.set(1.18, 0, 0.22);
  sunnyPark.coolGuyStickman.update({
    stance: 'standing',
    expression: 'smug',
    mouth: 'smirk',
    faceTurn: -0.28,
    leftArm: { dx: -0.16, dy: 0.66, bendX: -0.18, bendY: 0.08 },
    rightArm: {
      dx: 0.40 + coolWave * 0.11,
      dy: -0.46 + Math.abs(coolWave) * 0.06,
      bendX: 0.28,
      bendY: -0.08,
    },
  });
  sunnyPark.coolGuyStickman.orientToCamera(camera, 0.12);
}

/**
 * Draw 1:1 Burned-In Captions on 1080x1920 HUD Canvas (STYLE_GUIDE.md Section 5.2)
 * Exact specs: X = 540px, Y_center = 1351px (70.36% from top), 66px 900-weight grotesque,
 * #FFFFFF fill, 16px #000000 round-join stroke (8px outer border), soft drop shadow (offsetY 6px, blur 14px).
 */
function drawCaptionsAt(t) {
  hudCtx.clearRect(0, 0, WIDTH, HEIGHT);

  // Subtle dark edge vignette on bedroom shots (Shots 1, 2, 4) per STYLE_GUIDE.md Section 2.4
  if (t < 5.65 || t >= 8.50) {
    const vg = hudCtx.createRadialGradient(WIDTH * 0.5, HEIGHT * 0.48, WIDTH * 0.42, WIDTH * 0.5, HEIGHT * 0.5, HEIGHT * 0.62);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(4,7,18,0.28)');
    hudCtx.fillStyle = vg;
    hudCtx.fillRect(0, 0, WIDTH, HEIGHT);
  }

  let activeCap = null;
  for (const cap of timeline.captions) {
    if (t >= cap.start && t < cap.end) {
      activeCap = cap;
      break;
    }
  }
  if (!activeCap) return;

  // Optional 2-frame (0.067s) 1.07 -> 1.00 micro-pop on punchwords ("whispers:", "behind him.", "tonight.")
  let scale = 1.0;
  const age = t - activeCap.start;
  if (activeCap.pop && age < 0.09) {
    scale = 1.0 + 0.075 * (1.0 - age / 0.09);
  }

  hudCtx.save();
  hudCtx.translate(540, 1351);
  hudCtx.scale(scale, scale);

  hudCtx.font = '900 66px "Arial Black", "Inter", sans-serif';
  hudCtx.textAlign = 'center';
  hudCtx.textBaseline = 'middle';
  hudCtx.lineJoin = 'round';
  hudCtx.lineCap = 'round';
  hudCtx.miterLimit = 2;

  // 1. Soft diffused black drop shadow (drawn via shadow on outer black stroke)
  hudCtx.save();
  hudCtx.shadowColor = 'rgba(0, 0, 0, 0.68)';
  hudCtx.shadowOffsetX = 0;
  hudCtx.shadowOffsetY = 6;
  hudCtx.shadowBlur = 14;
  hudCtx.strokeStyle = '#000000';
  hudCtx.lineWidth = 16;
  hudCtx.strokeText(activeCap.text, 0, 0);
  hudCtx.restore();

  // 2. Crisp 16px centered black stroke (8px solid outer border around white glyph)
  hudCtx.strokeStyle = '#000000';
  hudCtx.lineWidth = 16;
  hudCtx.strokeText(activeCap.text, 0, 0);

  // 3. Pure #FFFFFF glyph fill
  hudCtx.fillStyle = '#FFFFFF';
  hudCtx.fillText(activeCap.text, 0, 0);

  hudCtx.restore();
}

/**
 * Deterministic Master Render Entry Point (t in seconds)
 */
export function renderAtTime(t) {
  // Cross-dissolve window between Shot 2 (after 0.36s comedic pause!) and Shot 3 (Sunny 2021 Flashback): 5.567s..5.833s (8 frames)
  const DISSOLVE_START = 5.567;
  const DISSOLVE_END = 5.833;
  const SHOT4_START = 8.500;

  if (t >= DISSOLVE_START && t < DISSOLVE_END) {
    configureBedroomAt(t, 2);
    composer.render();
    dissolveCtx.clearRect(0, 0, WIDTH, HEIGHT);
    dissolveCtx.drawImage(webglCanvas, 0, 0);

    configureSunnyFlashbackAt(t);
    composer.render();
    const alpha = 1.0 - easeInOutCubic((t - DISSOLVE_START) / (DISSOLVE_END - DISSOLVE_START));
    dissolveCanvas.style.opacity = alpha.toFixed(4);
  } else {
    dissolveCanvas.style.opacity = '0';
    if (t < 2.667) {
      configureBedroomAt(t, 1);
    } else if (t < DISSOLVE_START) {
      configureBedroomAt(t, 2);
    } else if (t < SHOT4_START) {
      configureSunnyFlashbackAt(t);
    } else {
      configureBedroomAt(t, 4);
    }
    composer.render();
  }

  drawCaptionsAt(t);
  return true;
}

window.renderAtTime = renderAtTime;
window.renderFrame = (frameIndex) => renderAtTime(frameIndex / FPS);
window.__DEMO_READY__ = true;

// Render Frame 0 Poster immediately on load (never open on black!)
renderAtTime(0);

// Optional interactive preview mode (?autoplay=1)
if (new URLSearchParams(window.location.search).get('autoplay') === '1') {
  const timer = new THREE.Timer();
  timer.connect(document);
  renderer.setAnimationLoop(() => {
    timer.update();
    const t = timer.getElapsed() % 10.0;
    renderAtTime(t);
  });
}
