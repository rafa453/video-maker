import * as THREE from 'three';

/**
 * Named Cinematic Camera Presets targeting Environment Anchor Slots (9:16 Vertical Framing)
 * Available presets:
 *   - static_medium
 *   - slow_push_in
 *   - pull_back_reveal
 *   - closeup_face
 *   - over_shoulder
 */

export const CAMERA_PRESETS = [
  'static_medium',
  'slow_push_in',
  'pull_back_reveal',
  'closeup_face',
  'over_shoulder',
];

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(x) {
  return 1 - Math.pow(1 - clamp01(x), 3);
}

function easeInOutCubic(x) {
  const u = clamp01(x);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

/**
 * Computes and applies camera position, lookAt, FOV, and focus point for a shot.
 *
 * @param {THREE.PerspectiveCamera} camera
 * @param {Object} shotCamera - { preset, targetSlot, endTargetSlot?, startOffset?, endOffset?, fov?, delayFrac?, moveDurationFrac?, lookOffsetY? }
 * @param {Object} anchors - Environment anchor map { slot_left: {x,y,z,eyeY}, ... }
 * @param {number} shotProgress - Normalized 0..1 progress through the shot
 * @returns {THREE.Vector3} focusPoint - World-space focus point for BokehPass DoF
 */
export function applyCameraPreset(camera, shotCamera = {}, anchors = {}, shotProgress = 0) {
  const preset = shotCamera.preset || 'static_medium';
  const startAnchor = anchors[shotCamera.targetSlot] || anchors.slot_center || anchors.slot_bed || { x: 0, y: 0, z: 0, eyeY: 1.2 };
  const endAnchor = shotCamera.endTargetSlot ? (anchors[shotCamera.endTargetSlot] || startAnchor) : startAnchor;

  const delay = clamp01(shotCamera.delayFrac ?? 0);
  const moveSpan = Math.max(0.05, shotCamera.moveDurationFrac ?? (1 - delay));
  const rawU = clamp01((shotProgress - delay) / moveSpan);

  const lookY = shotCamera.lookOffsetY ?? (startAnchor.eyeY ?? (startAnchor.y + 1.15));
  const endLookY = shotCamera.endLookOffsetY ?? (endAnchor.eyeY ?? lookY);

  let startPos = new THREE.Vector3();
  let endPos = new THREE.Vector3();
  let startLook = new THREE.Vector3(startAnchor.x, lookY, startAnchor.z);
  let endLook = new THREE.Vector3(endAnchor.x, endLookY, endAnchor.z);
  let fov = shotCamera.fov ?? 54;
  let u = easeInOutCubic(rawU);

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

    default: {
      startPos.set(startAnchor.x, lookY + 0.35, startAnchor.z + 3.0);
      endPos.copy(startPos);
      break;
    }
  }

  // Optional fine-tuning offsets from episode JSON
  if (shotCamera.startPos) startPos.set(...shotCamera.startPos);
  if (shotCamera.endPos) endPos.set(...shotCamera.endPos);
  if (shotCamera.startLook) startLook.set(...shotCamera.startLook);
  if (shotCamera.endLook) endLook.set(...shotCamera.endLook);

  if (shotCamera.posOffset) {
    const off = new THREE.Vector3(...shotCamera.posOffset);
    startPos.add(off);
    endPos.add(off);
  }
  if (shotCamera.lookOffset) {
    const loff = new THREE.Vector3(...shotCamera.lookOffset);
    startLook.add(loff);
    endLook.add(loff);
  }

  camera.fov = fov;
  camera.updateProjectionMatrix();

  camera.position.lerpVectors(startPos, endPos, u);
  const currentLook = new THREE.Vector3().lerpVectors(startLook, endLook, u);
  camera.lookAt(currentLook);

  // Focus plane sits at the active anchor slot so the 2D stickman stays sharp under BokehPass
  return new THREE.Vector3(
    THREE.MathUtils.lerp(startAnchor.x, endAnchor.x, u),
    THREE.MathUtils.lerp(lookY, endLookY, u),
    THREE.MathUtils.lerp(startAnchor.z, endAnchor.z, u)
  );
}
