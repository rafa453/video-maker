import * as THREE from 'three';

/**
 * Named Cinematic Camera Presets & Universal Modifiers (9:16 Vertical Framing)
 *
 * Presets:
 *   Classic (v1.2):
 *     - static_medium
 *     - slow_push_in
 *     - pull_back_reveal
 *     - closeup_face
 *     - over_shoulder
 *   Cinematic 3D (v2):
 *     - orbit_arc         (2D-stickman-safe front-facing polar sweep around targetSlot, clamped to ±35°)
 *     - crane_reveal      (low/tight -> high/wide establishing sweep, or reverse: true)
 *     - low_angle_hero    (dramatic upward hero angle kept cleanly above desk/furniture height)
 *     - dutch_panic       (wide-angle tilted push-in with elevated handheld energy)
 *     - lateral_parallax  (smooth sideways truck shot maximizing depth separation)
 *
 * Universal optional camera modifiers on EVERY shot:
 *   - handheld:       0.0..1.0 (default 0.15; subtle deterministic Perlin/sine position & rotation drift)
 *   - rollDeg:        number (default 0; Dutch tilt / banking roll, supports startRollDeg/endRollDeg)
 *   - shake:          { atSec, intensity?, durationSec? } (or array of shakes) for damped impact jolts
 */

export const CAMERA_PRESETS = [
  'static_medium',
  'slow_push_in',
  'pull_back_reveal',
  'closeup_face',
  'over_shoulder',
  'orbit_arc',
  'crane_reveal',
  'low_angle_hero',
  'dutch_panic',
  'lateral_parallax',
];

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function easeOutCubic(x) {
  return 1 - Math.pow(1 - clamp01(x), 3);
}

function easeInOutCubic(x) {
  const u = clamp01(x);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

/**
 * Deterministic 1D Perlin-style smooth gradient noise in [-1, 1]
 * Ensures frame-by-frame headless Playwright renders are 100% reproducible.
 */
function hash1D(i) {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453123;
  return (s - Math.floor(s)) * 2 - 1;
}

function perlin1D(x) {
  const i0 = Math.floor(x);
  const f = x - i0;
  // Quintic smoothstep fade: 6t^5 - 15t^4 + 10t^3
  const u = f * f * f * (f * (f * 6 - 15) + 10);
  const g0 = hash1D(i0);
  const g1 = hash1D(i0 + 1);
  const d0 = g0 * f;
  const d1 = g1 * (f - 1);
  return lerp(d0, d1, u) * 2.0;
}

function fbmHandheld(t, seed = 0) {
  return (
    perlin1D(t * 0.72 + seed) * 0.58 +
    perlin1D(t * 1.85 + seed * 1.7 + 13.4) * 0.28 +
    Math.sin(t * 0.95 + seed * 0.6) * 0.14
  );
}

/**
 * Computes base (un-shaken, un-handheld) camera position, lookAt, FOV, roll, and focusPoint
 * for a given shotProgress in [0, 1].
 */
function computeBaseCameraFrame(shotCamera = {}, anchors = {}, shotProgress = 0) {
  const preset = shotCamera.preset || 'static_medium';
  const startAnchor =
    anchors[shotCamera.targetSlot] ||
    anchors.slot_center ||
    anchors.slot_bed ||
    { x: 0, y: 0, z: 0, eyeY: 1.2 };
  const endAnchor = shotCamera.endTargetSlot
    ? (anchors[shotCamera.endTargetSlot] || startAnchor)
    : startAnchor;

  const delay = clamp01(shotCamera.delayFrac ?? 0);
  const moveSpan = Math.max(0.05, shotCamera.moveDurationFrac ?? (1 - delay));
  const rawU = clamp01((shotProgress - delay) / moveSpan);

  const lookY = shotCamera.lookOffsetY ?? (startAnchor.eyeY ?? (startAnchor.y + 1.15));
  const endLookY = shotCamera.endLookOffsetY ?? (endAnchor.eyeY ?? lookY);

  const startPos = new THREE.Vector3();
  const endPos = new THREE.Vector3();
  const startLook = new THREE.Vector3(startAnchor.x, lookY, startAnchor.z);
  const endLook = new THREE.Vector3(endAnchor.x, endLookY, endAnchor.z);

  let fov = shotCamera.fov ?? 54;
  let u = easeInOutCubic(rawU);
  let defaultRollDeg = 0;
  let defaultHandheld = 0.15;
  let customPos = null;

  switch (preset) {
    case 'static_medium': {
      startPos.set(startAnchor.x + 0.34, lookY + 0.42, startAnchor.z + 2.84);
      endPos.copy(startPos);
      startLook.set(startAnchor.x + 0.30, lookY, startAnchor.z);
      endLook.copy(startLook);
      fov = shotCamera.fov ?? 55;
      u = 0;
      break;
    }

    case 'slow_push_in': {
      u = easeOutCubic(rawU);
      startPos.set(startAnchor.x + 0.36, lookY + 0.50, startAnchor.z + 3.16);
      endPos.set(startAnchor.x + 0.30, lookY + 0.40, startAnchor.z + 2.74);
      startLook.set(startAnchor.x + 0.32, lookY, startAnchor.z);
      endLook.set(startAnchor.x + 0.30, lookY, startAnchor.z);
      fov = shotCamera.fov ?? 55;
      break;
    }

    case 'pull_back_reveal': {
      u = easeInOutCubic(rawU);
      startPos.set(startAnchor.x, lookY + 0.30, startAnchor.z + 2.48);
      endPos.set(endAnchor.x, endLookY + 0.48, endAnchor.z + 4.92);
      startLook.set(startAnchor.x, lookY, startAnchor.z - 0.14);
      endLook.set(endAnchor.x, endLookY, endAnchor.z - 0.08);
      fov = shotCamera.fov ?? 54;
      break;
    }

    case 'closeup_face': {
      u = easeOutCubic(rawU);
      startPos.set(startAnchor.x + 0.22, lookY + 0.14, startAnchor.z + 2.86);
      endPos.set(startAnchor.x + 0.24, lookY + 0.12, startAnchor.z + 2.54);
      startLook.set(startAnchor.x + 0.22, lookY + 0.18, startAnchor.z + 0.10);
      endLook.copy(startLook);
      fov = shotCamera.fov ?? 54;
      break;
    }

    case 'over_shoulder': {
      u = easeInOutCubic(rawU);
      startPos.set(startAnchor.x - 0.65, lookY + 0.35, startAnchor.z + 1.85);
      endPos.set(startAnchor.x - 0.45, lookY + 0.32, startAnchor.z + 1.65);
      startLook.set(endAnchor.x, endLookY, endAnchor.z);
      endLook.set(endAnchor.x, endLookY, endAnchor.z);
      fov = shotCamera.fov ?? 56;
      break;
    }

    case 'orbit_arc': {
      u = easeInOutCubic(rawU);
      // 2D-Stickman-Safe front-facing sweep (clamped to ±35° to preserve 3D room parallax without flattening 2D rigs)
      const MAX_SAFE_ORBIT_DEG = 35;
      const startAngleDeg = THREE.MathUtils.clamp(
        shotCamera.startAngleDeg ?? -24,
        -MAX_SAFE_ORBIT_DEG,
        MAX_SAFE_ORBIT_DEG
      );
      const endAngleDeg = THREE.MathUtils.clamp(
        shotCamera.endAngleDeg ?? 24,
        -MAX_SAFE_ORBIT_DEG,
        MAX_SAFE_ORBIT_DEG
      );
      const baseRadius = shotCamera.radius ?? shotCamera.orbitRadius ?? 2.45;
      const startRadius = shotCamera.startRadius ?? baseRadius;
      const endRadius = shotCamera.endRadius ?? baseRadius;
      const startHeight = shotCamera.startHeightOffset ?? 0.34;
      const endHeight = shotCamera.endHeightOffset ?? 0.22;

      const center = new THREE.Vector3(
        lerp(startAnchor.x, endAnchor.x, u),
        lerp(lookY, endLookY, u),
        lerp(startAnchor.z, endAnchor.z, u)
      );

      const angleRad = THREE.MathUtils.degToRad(lerp(startAngleDeg, endAngleDeg, u));
      const r = lerp(startRadius, endRadius, u);
      const h = lerp(startHeight, endHeight, u);

      // Compute polar start/end for reference and true curved arc position
      const sRad = THREE.MathUtils.degToRad(startAngleDeg);
      const eRad = THREE.MathUtils.degToRad(endAngleDeg);
      startPos.set(startAnchor.x + Math.sin(sRad) * startRadius, lookY + startHeight, startAnchor.z + Math.cos(sRad) * startRadius);
      endPos.set(endAnchor.x + Math.sin(eRad) * endRadius, endLookY + endHeight, endAnchor.z + Math.cos(eRad) * endRadius);

      customPos = new THREE.Vector3(
        center.x + Math.sin(angleRad) * r,
        center.y + h,
        center.z + Math.cos(angleRad) * r
      );

      startLook.set(startAnchor.x, lookY + 0.02, startAnchor.z);
      endLook.set(endAnchor.x, endLookY + 0.02, endAnchor.z);
      fov = shotCamera.fov ?? 54;
      break;
    }

    case 'crane_reveal': {
      u = easeInOutCubic(rawU);
      const reverse = Boolean(shotCamera.reverse);
      const lowPos = new THREE.Vector3(startAnchor.x + 0.16, Math.max(0.45, lookY - 0.14), startAnchor.z + 1.92);
      const highPos = new THREE.Vector3(endAnchor.x - 0.22, endLookY + 1.82, endAnchor.z + 4.25);
      const lowLook = new THREE.Vector3(startAnchor.x, lookY + 0.04, startAnchor.z);
      const highLook = new THREE.Vector3(endAnchor.x, endLookY - 0.12, endAnchor.z - 0.35);

      if (reverse) {
        startPos.copy(highPos);
        endPos.copy(lowPos);
        startLook.copy(highLook);
        endLook.copy(lowLook);
      } else {
        startPos.copy(lowPos);
        endPos.copy(highPos);
        startLook.copy(lowLook);
        endLook.copy(highLook);
      }

      // Curved Technocrane boom lift along the sweep
      const arcLift = shotCamera.arcLift ?? 0.22;
      customPos = new THREE.Vector3().lerpVectors(startPos, endPos, u);
      customPos.y += Math.sin(u * Math.PI) * arcLift;

      if (shotCamera.fov !== undefined) {
        fov = shotCamera.fov;
      } else {
        const sFov = shotCamera.startFov ?? (reverse ? 58 : 50);
        const eFov = shotCamera.endFov ?? (reverse ? 50 : 58);
        fov = lerp(sFov, eFov, u);
      }
      break;
    }

    case 'low_angle_hero': {
      u = easeOutCubic(rawU);
      // Keep camera cleanly above desk/monitor/furniture height while tilting dramatically upward
      const startCamY = Math.max(0.88, lookY - 0.25);
      const endCamY = Math.max(0.92, lookY - 0.20);
      startPos.set(startAnchor.x - 0.14, startCamY, startAnchor.z + 2.15);
      endPos.set(startAnchor.x - 0.04, endCamY, startAnchor.z + 1.76);
      startLook.set(startAnchor.x, lookY + 0.34, startAnchor.z);
      endLook.set(endAnchor.x, endLookY + 0.38, endAnchor.z);
      fov = shotCamera.fov ?? 60;
      break;
    }

    case 'dutch_panic': {
      u = easeOutCubic(rawU);
      // Stay centered/slightly higher so foreground desk monitors never cross the character's face on push-in
      startPos.set(startAnchor.x - 0.16, lookY + 0.36, startAnchor.z + 2.65);
      endPos.set(startAnchor.x - 0.12, lookY + 0.28, startAnchor.z + 1.68);
      startLook.set(startAnchor.x, lookY + 0.10, startAnchor.z);
      endLook.set(endAnchor.x, endLookY + 0.12, endAnchor.z);
      defaultRollDeg = -11;
      defaultHandheld = 0.45;
      fov = shotCamera.fov ?? lerp(62, 68, u);
      break;
    }

    case 'lateral_parallax': {
      u = easeInOutCubic(rawU);
      const dir = (shotCamera.direction ?? 1) >= 0 ? 1 : -1;
      const span = shotCamera.truckDistance ?? 1.85;
      const dist = shotCamera.distance ?? 2.65;
      const hOff = shotCamera.heightOffset ?? 0.24;
      startPos.set(startAnchor.x - span * 0.5 * dir, lookY + hOff, startAnchor.z + dist);
      endPos.set(endAnchor.x + span * 0.5 * dir, endLookY + hOff, endAnchor.z + dist);
      startLook.set(startAnchor.x, lookY + 0.02, startAnchor.z);
      endLook.set(endAnchor.x, endLookY + 0.02, endAnchor.z);
      fov = shotCamera.fov ?? 52;
      break;
    }

    default: {
      startPos.set(startAnchor.x, lookY + 0.35, startAnchor.z + 3.0);
      endPos.copy(startPos);
      break;
    }
  }

  // Optional explicit start/end overrides from episode JSON
  const hasExplicitPos = Boolean(shotCamera.startPos || shotCamera.endPos);
  if (shotCamera.startPos) startPos.set(...shotCamera.startPos);
  if (shotCamera.endPos) endPos.set(...shotCamera.endPos);
  if (shotCamera.startLook) startLook.set(...shotCamera.startLook);
  if (shotCamera.endLook) endLook.set(...shotCamera.endLook);

  const pos = (customPos && !hasExplicitPos)
    ? customPos
    : new THREE.Vector3().lerpVectors(startPos, endPos, u);
  const look = new THREE.Vector3().lerpVectors(startLook, endLook, u);

  if (shotCamera.posOffset) {
    pos.add(new THREE.Vector3(...shotCamera.posOffset));
  }
  if (shotCamera.lookOffset) {
    look.add(new THREE.Vector3(...shotCamera.lookOffset));
  }

  // Roll / Dutch tilt (supports static rollDeg or animated startRollDeg -> endRollDeg)
  const baseRollDeg = shotCamera.rollDeg !== undefined ? shotCamera.rollDeg : defaultRollDeg;
  let rollDeg = baseRollDeg;
  if (shotCamera.startRollDeg !== undefined || shotCamera.endRollDeg !== undefined) {
    rollDeg = lerp(shotCamera.startRollDeg ?? baseRollDeg, shotCamera.endRollDeg ?? baseRollDeg, u);
  }

  const focusPoint = new THREE.Vector3(
    lerp(startAnchor.x, endAnchor.x, u),
    lerp(lookY, endLookY, u),
    lerp(startAnchor.z, endAnchor.z, u)
  );

  return { pos, look, fov, rollDeg, defaultHandheld, focusPoint, u };
}

/**
 * Computes and applies camera position, lookAt, FOV, universal modifiers
 * (handheld drift, rollDeg, damped impact shake), and returns the focus point.
 *
 * @param {THREE.PerspectiveCamera} camera
 * @param {Object} shotCamera
 * @param {Object} anchors - Environment anchor map { slot_left: {x,y,z,eyeY}, ... }
 * @param {number} shotProgress - Normalized 0..1 progress through the shot
 * @param {Object} [timing] - Optional { t, localT, shotDuration, shotStartSec }
 * @returns {THREE.Vector3} focusPoint - World-space focus point
 */
export function applyCameraPreset(camera, shotCamera = {}, anchors = {}, shotProgress = 0, timing = {}) {
  const frame = computeBaseCameraFrame(shotCamera, anchors, shotProgress);

  const shotDur = timing.shotDuration ?? 3.0;
  const localT = timing.localT ?? (shotProgress * shotDur);
  const globalT = timing.t ?? ((timing.shotStartSec ?? 0) + localT);

  // Set base projection & orientation first so local basis vectors (Right, Up, Forward) are exact
  camera.fov = frame.fov;
  camera.updateProjectionMatrix();
  camera.position.copy(frame.pos);
  camera.up.set(0, 1, 0);
  camera.lookAt(frame.look);

  // Extract camera local basis vectors for organic handheld & shake displacements
  const rightVec = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  const upVec = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
  const forwardVec = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);

  let totalRollDeg = frame.rollDeg;
  let extraPitchRad = 0;
  let extraYawRad = 0;

  // 1. Universal Handheld Drift (0.0..1.0, default 0.15)
  const handheld = clamp01(shotCamera.handheld !== undefined ? shotCamera.handheld : frame.defaultHandheld);
  if (handheld > 0.0001) {
    const seed = (timing.shotStartSec ?? 0) * 3.17;
    const nx = fbmHandheld(globalT, seed + 1.3);
    const ny = fbmHandheld(globalT, seed + 17.9);
    const nz = fbmHandheld(globalT, seed + 41.2);
    const nr = fbmHandheld(globalT * 0.85, seed + 73.6);

    camera.position.addScaledVector(rightVec, nx * 0.052 * handheld);
    camera.position.addScaledVector(upVec, ny * 0.044 * handheld);
    camera.position.addScaledVector(forwardVec, nz * 0.022 * handheld);

    extraPitchRad += THREE.MathUtils.degToRad(ny * 1.05 * handheld);
    extraYawRad += THREE.MathUtils.degToRad(nx * 1.15 * handheld);
    totalRollDeg += nr * 0.90 * handheld;
  }

  // 2. Universal Damped Impact Shake ({ atSec, intensity, durationSec } or array)
  if (shotCamera.shake) {
    const shakes = Array.isArray(shotCamera.shake) ? shotCamera.shake : [shotCamera.shake];
    for (const sh of shakes) {
      if (!sh || typeof sh.atSec !== 'number') continue;
      const duration = Math.max(0.05, sh.durationSec ?? 0.45);
      const dt = globalT - sh.atSec;
      if (dt >= 0 && dt <= duration) {
        const norm = dt / duration;
        const env = Math.exp(-5.5 * norm) * (1 - norm);
        const amp = Math.max(0, sh.intensity ?? 0.5) * env;

        const jx = Math.sin(dt * 68.0) * 0.65 + Math.cos(dt * 113.0) * 0.35;
        const jy = Math.cos(dt * 54.0) * 0.70 + Math.sin(dt * 97.0) * 0.30;
        const jr = Math.sin(dt * 46.0 + 0.7);

        camera.position.addScaledVector(rightVec, jx * 0.105 * amp);
        camera.position.addScaledVector(upVec, jy * 0.095 * amp);
        extraPitchRad += THREE.MathUtils.degToRad(jy * 2.2 * amp);
        extraYawRad += THREE.MathUtils.degToRad(jx * 1.8 * amp);
        totalRollDeg += jr * 3.8 * amp;
      }
    }
  }

  // Apply rotational modifiers cleanly in camera-local space
  if (extraYawRad !== 0) camera.rotateY(extraYawRad);
  if (extraPitchRad !== 0) camera.rotateX(extraPitchRad);
  if (totalRollDeg !== 0) camera.rotateZ(THREE.MathUtils.degToRad(totalRollDeg));

  return frame.focusPoint;
}
