import * as THREE from 'three';

/**
 * Reusable 2D Stickman Rig in Photorealistic 3D Space
 * - Named poses: idle, lying_bed, sitting_shocked, sitting_slump, waving, wave_droop,
 *                walking, typing, facepalm, button_slam, reach_lamp
 * - Named expressions: neutral, happy, cringe, wide_eyed, exhausted, sleeping, smug
 * - Grounded at y = 0 with alpha-tested customDepthMaterial for real PCFSoftShadowMap leg shadows
 * - Marked userData.excludeFromAO = true so GTAOPass never produces rectangular cutout halos
 * - Collision-safe arm reach offsets
 */

const INK = '#1A1413';

export const STICKMAN_POSES = [
  'idle',
  'lying_bed',
  'sitting_shocked',
  'sitting_slump',
  'waving',
  'wave_droop',
  'walking',
  'typing',
  'facepalm',
  'button_slam',
  'reach_lamp',
];

export const STICKMAN_EXPRESSIONS = [
  'neutral',
  'happy',
  'cringe',
  'wide_eyed',
  'exhausted',
  'sleeping',
  'smug',
];

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function lerp(a, b, t) {
  return a + (b - a) * clamp01(t);
}

/**
 * Automatically derives cel-shade and cel-highlight hex colors from a single base hex color.
 */
function deriveShades(hexColor) {
  const c = new THREE.Color(hexColor || '#4D79C7');
  const hsl = {};
  c.getHSL(hsl);
  const shade = new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s + 0.08), Math.max(0.08, hsl.l - 0.16));
  const hi = new THREE.Color().setHSL(hsl.h, Math.max(0, hsl.s - 0.05), Math.min(0.95, hsl.l + 0.16));
  return {
    base: '#' + c.getHexString(),
    shade: '#' + shade.getHexString(),
    highlight: '#' + hi.getHexString(),
  };
}

function drawMochiHeadPath(ctx, cx, cy, rx, ry) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - ry);
  ctx.bezierCurveTo(cx + rx * 0.92, cy - ry, cx + rx * 1.04, cy - ry * 0.18, cx + rx, cy + ry * 0.18);
  ctx.bezierCurveTo(cx + rx * 0.96, cy + ry * 0.78, cx + rx * 0.56, cy + ry * 1.02, cx, cy + ry);
  ctx.bezierCurveTo(cx - rx * 0.56, cy + ry * 1.02, cx - rx * 0.96, cy + ry * 0.78, cx - rx, cy + ry * 0.18);
  ctx.bezierCurveTo(cx - rx * 1.04, cy - ry * 0.18, cx - rx * 0.92, cy - ry, cx, cy - ry);
  ctx.closePath();
}

function drawCapsuleTorsoPath(ctx, cx, topY, wTop, wBot, h) {
  const rTop = wTop * 0.46;
  const rBot = wBot * 0.44;
  ctx.beginPath();
  ctx.moveTo(cx - wTop * 0.5 + rTop * 0.35, topY);
  ctx.quadraticCurveTo(cx, topY - h * 0.03, cx + wTop * 0.5 - rTop * 0.35, topY);
  ctx.bezierCurveTo(
    cx + wTop * 0.54, topY + h * 0.08,
    cx + wBot * 0.56, topY + h * 0.62,
    cx + wBot * 0.5, topY + h - rBot * 0.55
  );
  ctx.quadraticCurveTo(cx + wBot * 0.46, topY + h, cx, topY + h);
  ctx.quadraticCurveTo(cx - wBot * 0.46, topY + h, cx - wBot * 0.5, topY + h - rBot * 0.55);
  ctx.bezierCurveTo(
    cx - wBot * 0.56, topY + h * 0.62,
    cx - wTop * 0.54, topY + h * 0.08,
    cx - wTop * 0.5 + rTop * 0.35, topY
  );
  ctx.closePath();
}

/**
 * Resolve a named pose + local time/progress into low-level IK arm/leg/stance parameters.
 * Clamps horizontal arm reach by armClearance so adjacent characters never clip into each other.
 */
function resolveNamedPose(poseName, t = 0, params = {}) {
  const progress = clamp01(params.progress ?? 0);
  const maxReach = params.maxArmReach ?? 0.58; // collision-safe default horizontal reach (in H units)
  const clampArm = (arm, allowExtended = false) => {
    const limit = allowExtended ? 1.45 : maxReach;
    return {
      ...arm,
      dx: THREE.MathUtils.clamp(arm.dx, -limit, limit),
    };
  };

  switch (poseName) {
    case 'lying_bed': {
      return {
        stance: 'in_bed',
        headSinkY: params.headSinkY ?? Math.sin(t * 2.4) * 0.014,
        headTilt: params.headTilt ?? 0,
        bodyBob: 0,
        walkAmp: 0,
        leftArm: clampArm({ dx: -0.18, dy: 0.56, bendX: -0.22, bendY: 0.10 }),
        rightArm: clampArm({ dx: 0.20, dy: 0.56, bendX: 0.22, bendY: 0.10 }),
      };
    }

    case 'reach_lamp': {
      const reach = clamp01(params.reach ?? progress);
      const tug = params.tug ?? 0;
      return {
        stance: 'in_bed',
        headSinkY: params.headSinkY ?? 0,
        headTilt: reach * 0.10,
        bodyBob: 0,
        walkAmp: 0,
        leftArm: clampArm({ dx: -0.18, dy: 0.56, bendX: -0.22, bendY: 0.10 }),
        rightArm: clampArm(
          {
            dx: lerp(0.20, 1.24, reach),
            dy: lerp(0.56, 0.04 + tug * 0.14, reach),
            bendX: lerp(0.22, 0.52, reach),
            bendY: lerp(0.10, 0.20, reach),
          },
          true // reaching for bedside prop intentionally extends right arm
        ),
      };
    }

    case 'sitting_shocked': {
      return {
        stance: 'in_bed',
        headSinkY: 0,
        headTilt: 0,
        bodyBob: 0,
        walkAmp: 0,
        leftArm: clampArm({ dx: -0.26, dy: 0.42, bendX: -0.34, bendY: 0.12 }),
        rightArm: clampArm({ dx: 0.26, dy: 0.42, bendX: 0.34, bendY: 0.12 }),
      };
    }

    case 'sitting_slump': {
      const sink = clamp01(params.sink ?? progress);
      return {
        stance: 'sitting_up_bed',
        headSinkY: sink * 0.11,
        headTilt: 0,
        bodyBob: 0,
        walkAmp: 0,
        leftArm: clampArm({ dx: -0.22, dy: 0.44 + sink * 0.08, bendX: -0.34, bendY: 0.16 }),
        rightArm: clampArm({ dx: 0.22, dy: 0.44 + sink * 0.08, bendX: 0.34, bendY: 0.16 }),
      };
    }

    case 'waving': {
      const freq = params.waveSpeed ?? 13.0;
      const wave = Math.sin(t * freq + (params.phaseOffset ?? 0));
      const lower = clamp01(params.lowerArm ?? 0);
      const bob = params.bounce ? Math.abs(Math.sin(t * 7.5)) * -0.025 : 0;
      return {
        stance: 'standing',
        headSinkY: 0,
        headTilt: 0,
        bodyBob: bob,
        walkAmp: 0,
        leftArm: clampArm({ dx: -0.18, dy: 0.66, bendX: -0.20, bendY: 0.08 }),
        rightArm: clampArm({
          dx: lerp(0.42 + wave * 0.14, 0.16, lower),
          dy: lerp(-0.50 + Math.abs(wave) * 0.07, 0.56, lower),
          bendX: lerp(0.30, 0.18, lower),
          bendY: lerp(-0.10, 0.08, lower),
          smear: lower < 0.25 && Math.abs(Math.cos(t * freq + (params.phaseOffset ?? 0))) > 0.85,
        }),
      };
    }

    case 'wave_droop': {
      const droop = clamp01(params.droop ?? progress);
      return {
        stance: 'standing',
        headSinkY: droop * 0.03,
        headTilt: -droop * 0.05,
        bodyBob: 0,
        walkAmp: 0,
        leftArm: clampArm({ dx: -0.18, dy: 0.66, bendX: -0.20, bendY: 0.08 }),
        rightArm: clampArm({
          dx: lerp(0.46, 0.22, droop),
          dy: lerp(-0.48, 0.36, droop),
          bendX: 0.30,
          bendY: 0.06,
        }),
      };
    }

    case 'walking': {
      const walkSpeed = params.walkSpeed ?? 11.0;
      const walkAmp = params.walkAmp ?? 0.80;
      const lower = clamp01(params.lowerArm ?? 0);
      const alsoWave = Boolean(params.waveWhileWalking);
      const wave = Math.sin(t * 13.0);
      return {
        stance: 'standing',
        headSinkY: 0,
        headTilt: 0,
        bodyBob: -Math.abs(Math.sin(t * walkSpeed)) * 0.038 * walkAmp,
        walkPhase: t * walkSpeed,
        walkAmp,
        leftArm: clampArm({
          dx: -0.18 - Math.sin(t * walkSpeed) * 0.12 * walkAmp,
          dy: 0.62,
          bendX: -0.20,
          bendY: 0.08,
        }),
        rightArm: alsoWave
          ? clampArm({
              dx: lerp(0.40 + wave * 0.11, 0.16, lower),
              dy: lerp(-0.46 + Math.abs(wave) * 0.06, 0.56, lower),
              bendX: lerp(0.28, 0.18, lower),
              bendY: lerp(-0.10, 0.08, lower),
              smear: lower < 0.2 && Math.abs(Math.cos(t * 13.0)) > 0.86,
            })
          : clampArm({
              dx: 0.18 + Math.sin(t * walkSpeed) * 0.12 * walkAmp,
              dy: 0.62,
              bendX: 0.20,
              bendY: 0.08,
            }),
      };
    }

    case 'typing': {
      const tapL = Math.sin(t * 24.0) * 0.06;
      const tapR = Math.cos(t * 24.0) * 0.06;
      return {
        stance: 'standing',
        headSinkY: 0.03,
        headTilt: 0.04,
        bodyBob: Math.sin(t * 12.0) * 0.008,
        walkAmp: 0,
        leftArm: clampArm({ dx: 0.18, dy: 0.34 + tapL, bendX: -0.14, bendY: 0.20 }),
        rightArm: clampArm({ dx: 0.38, dy: 0.34 + tapR, bendX: 0.28, bendY: 0.20 }),
      };
    }

    case 'facepalm': {
      return {
        stance: 'standing',
        headSinkY: 0.04,
        headTilt: -0.12,
        bodyBob: 0,
        walkAmp: 0,
        leftArm: clampArm({ dx: -0.18, dy: 0.66, bendX: -0.20, bendY: 0.08 }),
        rightArm: clampArm({ dx: -0.16, dy: -0.44, bendX: 0.38, bendY: -0.05 }),
      };
    }

    case 'button_slam': {
      const slam = clamp01(params.slam ?? progress);
      return {
        stance: 'standing',
        headSinkY: 0,
        headTilt: 0,
        bodyBob: 0,
        walkAmp: 0,
        leftArm: clampArm({ dx: -0.18, dy: 0.58, bendX: -0.20, bendY: 0.08 }),
        rightArm: clampArm(
          {
            dx: lerp(0.55, 1.02, slam),
            dy: lerp(-0.28, 0.36, slam),
            bendX: 0.42,
            bendY: -0.16,
            smear: Boolean(params.smear),
          },
          true
        ),
      };
    }

    case 'idle':
    default: {
      return {
        stance: 'standing',
        headSinkY: Math.sin(t * 3.0) * 0.008,
        headTilt: 0,
        bodyBob: Math.sin(t * 3.0) * 0.008,
        walkAmp: 0,
        leftArm: clampArm({ dx: -0.18, dy: 0.66, bendX: -0.20, bendY: 0.08 }),
        rightArm: clampArm({ dx: 0.18, dy: 0.66, bendX: 0.20, bendY: 0.08 }),
      };
    }
  }
}

export class StickmanRig {
  constructor(options = {}) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1024;
    this.canvas.height = 1536;
    this.ctx = this.canvas.getContext('2d');

    const shirtShades = deriveShades(options.shirtColor || '#4D79C7');
    const hairShades = deriveShades(options.hairColor || '#7C4D2B');

    this.config = {
      id: options.id || 'stickman',
      variant: options.variant || 'standard', // 'standard' | 'tall' | 'mini'
      shirtColor: shirtShades.base,
      shirtShade: options.shirtShade || shirtShades.shade,
      shirtHighlight: options.shirtHighlight || shirtShades.highlight,
      hairColor: hairShades.base,
      hairShade: options.hairShade || hairShades.shade,
      hairHighlight: options.hairHighlight || hairShades.highlight,
      hairStyle: options.hairStyle || 'messy', // 'messy' | 'bun' | 'parted' | 'headset'
      badgeText: options.badgeText || '',
      collarType: options.collarType || 'tee', // 'pajama' | 'tee' | 'vest'
      hasSunglasses: Boolean(options.hasSunglasses),
      rimTint: options.rimTint || '#D3CCE0',
      worldHeight: options.worldHeight || 2.08,
    };

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = true;

    const aspect = this.canvas.width / this.canvas.height;
    const planeH = this.config.worldHeight;
    const planeW = planeH * aspect;

    // Ground foot contact line (canvas y = 1450) directly at local y = 0
    const footRatioFromBottom = (1536 - 1450) / 1536;
    const geometry = new THREE.PlaneGeometry(planeW, planeH);
    geometry.translate(0, planeH * (0.5 - footRatioFromBottom), 0);

    // Opaque alpha-cutout 2D stickman material (zero transparency bleed-through, zero bloom)
    this.material = new THREE.MeshStandardMaterial({
      map: this.texture,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0,
      toneMapped: true,
      transparent: false,
      alphaTest: 0.5,
      depthWrite: true,
      depthTest: true,
      opacity: 1.0,
      roughness: 0.92,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.name = `stickman_${this.config.id}`;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.userData.isStickman = true;
    this.mesh.userData.excludeFromAO = true; // Prevent GTAO rectangular box artifact around 2D plane

    this.mesh.customDepthMaterial = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: this.texture,
      alphaTest: 0.5,
    });
  }

  /**
   * Place stickman cleanly at a named environment anchor slot with optional offset.
   */
  placeAtAnchor(anchor, offset = {}) {
    const x = (anchor?.x ?? 0) + (offset.x ?? 0);
    const y = (anchor?.y ?? 0) + (offset.y ?? 0);
    const z = (anchor?.z ?? 0) + (offset.z ?? 0);
    this.mesh.position.set(x, y, z);
  }

  /**
   * High-level data-driven update using named poses & named expressions.
   */
  applyState({
    pose = 'idle',
    expression = 'neutral',
    t = 0,
    poseParams = {},
    mouth,
    blink = false,
    faceTurn = 0,
    pupilShiftX = 0,
    pupilShiftY = 0,
    sweatDrop,
    sweatDropOffsetY = 0,
    blush,
    rimTint,
    emissiveIntensity,
  } = {}) {
    // Keep 2D stickmen strictly non-emissive so faces & outlines stay sharp and never bloom
    this.material.emissiveIntensity = 0;

    const poseResolved = resolveNamedPose(pose, t, poseParams);

    // Default mouth & accents per named expression if not explicitly overridden
    const exprDefaults = {
      neutral: { mouth: 'closed', blush: false, sweatDrop: false },
      happy: { mouth: 'happy_open', blush: false, sweatDrop: false },
      cringe: { mouth: 'grit_teeth', blush: true, sweatDrop: true },
      wide_eyed: { mouth: 'small_o', blush: false, sweatDrop: false },
      exhausted: { mouth: 'frown', blush: false, sweatDrop: true },
      sleeping: { mouth: 'smirk', blush: false, sweatDrop: false },
      smug: { mouth: 'smirk', blush: false, sweatDrop: false },
    };
    const def = exprDefaults[expression] || exprDefaults.neutral;

    this.renderCanvas({
      ...poseResolved,
      expression,
      mouth: mouth ?? def.mouth,
      blink,
      faceTurn,
      pupilShiftX,
      pupilShiftY,
      blush: blush !== undefined ? blush : def.blush,
      sweatDrop: sweatDrop !== undefined ? sweatDrop : def.sweatDrop,
      sweatDropOffsetY,
      rimTint: rimTint || this.config.rimTint,
    });
  }

  renderCanvas(state = {}) {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H_CANVAS = this.canvas.height;
    ctx.globalAlpha = 1.0;
    ctx.clearRect(0, 0, W, H_CANVAS);

    const cfg = this.config;
    const H = cfg.variant === 'tall' ? 235 : 265;
    const headRx = H * 1.22 * 0.5;
    const headRy = H * 0.5;

    const legLen = cfg.variant === 'tall' ? H * 1.58 : H * 1.10;
    const torsoH = H * 1.12;
    const torsoWTop = H * 0.75;
    const torsoWBot = H * 0.82;

    const footY = 1450;
    const stance = state.stance || 'standing';
    const bodyBob = (state.bodyBob || 0) * H;
    const headTilt = state.headTilt || 0;
    const faceTurn = state.faceTurn || 0;

    let hipY = footY - legLen + bodyBob;
    if (stance === 'in_bed' || stance === 'sitting_up_bed') {
      hipY = 1165 + bodyBob;
    }
    const torsoTopY = hipY - torsoH + H * 0.05;
    const headCx = W * 0.5 + (state.headOffsetX || 0) * H;
    const headCy = torsoTopY - headRy * 0.78 + (state.headSinkY || 0) * H;

    const limbStroke = Math.round(H * 0.060);
    const handRadius = Math.round(H * 0.135 * 0.5);
    const torsoStroke = Math.round(H * 0.045);
    const headStrokeTop = Math.round(H * 0.044);
    const headStrokeChin = Math.round(H * 0.082);

    // 1. LEGS
    if (stance === 'standing') {
      const hipOffset = H * 0.17;
      const walkPhase = state.walkPhase || 0;
      const stride = state.walkAmp || 0;

      for (const lg of [
        { side: -1, phase: walkPhase },
        { side: +1, phase: walkPhase + Math.PI },
      ]) {
        const hx = W * 0.5 + lg.side * hipOffset;
        const hy = hipY - H * 0.06;
        const swingX = Math.sin(lg.phase) * stride * H * 0.34;
        const liftY = Math.max(0, -Math.cos(lg.phase)) * stride * H * 0.16;
        const fx = hx + lg.side * H * 0.03 + swingX;
        const fy = footY - liftY;
        const kx = (hx + fx) * 0.5 + lg.side * H * 0.03 + swingX * 0.35;
        const ky = (hy + fy) * 0.5;

        ctx.strokeStyle = INK;
        ctx.lineWidth = limbStroke;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        ctx.quadraticCurveTo(kx, ky, fx, fy);
        const footDir = faceTurn >= -0.15 ? lg.side : -1;
        ctx.lineTo(fx + (footDir === 0 ? 1 : footDir) * H * 0.095, fy + H * 0.012);
        ctx.stroke();
      }
    }

    const drawArm = (side, poseObj = {}) => {
      const sx = W * 0.5 + side * (torsoWTop * 0.45);
      const sy = torsoTopY + H * 0.15;
      const wx = sx + (poseObj.dx ?? side * 0.16) * H;
      const wy = sy + (poseObj.dy ?? 0.72) * H;
      const ex = (sx + wx) * 0.5 + (poseObj.bendX ?? side * 0.18) * H;
      const ey = (sy + wy) * 0.5 + (poseObj.bendY ?? 0.06) * H;

      if (poseObj.smear) {
        ctx.save();
        ctx.fillStyle = '#E8E8E8';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4;
        ctx.beginPath();
        const r = Math.hypot(wx - sx, wy - sy) * 0.92;
        ctx.arc(sx, sy, r, -1.28, -0.58);
        ctx.arc(sx, sy, r * 0.80, -0.58, -1.28, true);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      ctx.strokeStyle = INK;
      ctx.lineWidth = limbStroke;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(ex, ey, wx, wy);
      ctx.stroke();

      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(wx, wy, handRadius, 0, Math.PI * 2);
      ctx.fill();
    };

    const leftBehind = faceTurn > 0.18;
    const rightBehind = faceTurn < -0.18;
    if (leftBehind) drawArm(-1, state.leftArm);
    if (rightBehind) drawArm(+1, state.rightArm);

    // 2. CLOTHED CAPSULE TORSO
    ctx.save();
    drawCapsuleTorsoPath(ctx, W * 0.5, torsoTopY, torsoWTop, torsoWBot, torsoH);
    ctx.fillStyle = cfg.shirtColor;
    ctx.fill();
    ctx.clip();

    ctx.fillStyle = cfg.shirtShade;
    ctx.beginPath();
    ctx.ellipse(W * 0.5 - torsoWBot * 0.14, torsoTopY + torsoH * 0.44, torsoWBot * 0.52, torsoH * 0.54, 0, 0, Math.PI * 2);
    ctx.rect(W * 0.5 - torsoWBot, torsoTopY - 20, torsoWBot * 2, torsoH + 40);
    ctx.fill('evenodd');

    ctx.strokeStyle = cfg.shirtHighlight;
    ctx.lineWidth = H * 0.038;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(W * 0.5 - torsoWTop * 0.38, torsoTopY + torsoH * 0.16);
    ctx.quadraticCurveTo(
      W * 0.5 - torsoWBot * 0.42, torsoTopY + torsoH * 0.48,
      W * 0.5 - torsoWBot * 0.36, torsoTopY + torsoH * 0.78
    );
    ctx.stroke();

    const colShiftX = faceTurn * H * 0.14;
    const midX = W * 0.5 + colShiftX;
    if (cfg.collarType === 'pajama') {
      ctx.fillStyle = '#E6E6E6';
      ctx.beginPath();
      ctx.moveTo(midX - H * 0.09, torsoTopY - 4);
      ctx.lineTo(midX, torsoTopY + H * 0.16);
      ctx.lineTo(midX + H * 0.09, torsoTopY - 4);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = INK;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(midX - H * 0.10, torsoTopY);
      ctx.lineTo(midX, torsoTopY + H * 0.17);
      ctx.lineTo(midX + H * 0.10, torsoTopY);
      ctx.moveTo(midX, torsoTopY + H * 0.17);
      ctx.lineTo(midX, torsoTopY + torsoH);
      ctx.stroke();

      for (const by of [0.32, 0.52, 0.72]) {
        ctx.fillStyle = '#EAEFF8';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(midX + H * 0.045, torsoTopY + torsoH * by, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else if (cfg.collarType === 'vest') {
      ctx.fillStyle = '#263554';
      ctx.beginPath();
      ctx.moveTo(midX - H * 0.11, torsoTopY - 5);
      ctx.lineTo(midX, torsoTopY + H * 0.38);
      ctx.lineTo(midX + H * 0.11, torsoTopY - 5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(midX, torsoTopY + H * 0.38);
      ctx.lineTo(midX, torsoTopY + torsoH);
      ctx.stroke();
    } else {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(midX - H * 0.08, torsoTopY + 2);
      ctx.lineTo(midX, torsoTopY + H * 0.12);
      ctx.lineTo(midX + H * 0.08, torsoTopY + 2);
      ctx.stroke();
    }

    if (cfg.badgeText) {
      const bx = midX + H * 0.08;
      const by = torsoTopY + H * 0.24;
      const bw = H * 0.30;
      const bh = H * 0.12;
      ctx.fillStyle = '#E8E6DE';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.font = `900 ${Math.round(H * 0.062)}px "Arial Black", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cfg.badgeText, bx + bw * 0.5, by + bh * 0.54);
    }
    ctx.restore();

    drawCapsuleTorsoPath(ctx, W * 0.5, torsoTopY, torsoWTop, torsoWBot, torsoH);
    ctx.strokeStyle = INK;
    ctx.lineWidth = torsoStroke;
    ctx.lineJoin = 'round';
    ctx.stroke();

    if (!leftBehind) drawArm(-1, state.leftArm);
    if (!rightBehind) drawArm(+1, state.rightArm);

    // 3. HEAD + HAIR + FACE
    ctx.save();
    ctx.translate(headCx, headCy);
    ctx.rotate(headTilt);

    ctx.save();
    drawMochiHeadPath(ctx, 0, 0, headRx, headRy);
    ctx.fillStyle = '#E8E8E8';
    ctx.fill();
    ctx.clip();

    ctx.save();
    ctx.filter = 'blur(9px)';
    ctx.fillStyle = state.rimTint || cfg.rimTint;
    ctx.beginPath();
    ctx.ellipse(-headRx * 0.10, -headRy * 0.14, headRx * 0.95, headRy * 0.92, 0, 0, Math.PI * 2);
    ctx.rect(-headRx * 1.4, -headRy * 1.4, headRx * 2.8, headRy * 2.8);
    ctx.fill('evenodd');
    ctx.restore();

    if (state.blush) {
      ctx.save();
      ctx.filter = 'blur(10px)';
      ctx.fillStyle = 'rgba(255, 110, 125, 0.44)';
      const fx = faceTurn * headRx * 0.28;
      ctx.beginPath();
      ctx.ellipse(fx - headRx * 0.42, headRy * 0.16, headRx * 0.22, headRy * 0.12, 0, 0, Math.PI * 2);
      ctx.ellipse(fx + headRx * 0.42, headRy * 0.16, headRx * 0.22, headRy * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // Heavy inked chin + upper crown outline
    drawMochiHeadPath(ctx, 0, H * 0.016, headRx, headRy * 1.01);
    ctx.strokeStyle = INK;
    ctx.lineWidth = headStrokeChin;
    ctx.stroke();

    drawMochiHeadPath(ctx, 0, 0, headRx, headRy);
    ctx.strokeStyle = INK;
    ctx.lineWidth = headStrokeTop;
    ctx.stroke();

    this._drawHair(ctx, headRx, headRy, H, faceTurn);
    this._drawFace(ctx, headRx, headRy, H, faceTurn, state);
    ctx.restore();

    this.texture.needsUpdate = true;
  }

  _drawHair(ctx, rx, ry, H, faceTurn) {
    const cfg = this.config;
    const shift = faceTurn * rx * 0.14;
    ctx.save();
    if (cfg.hairStyle === 'bun') {
      ctx.fillStyle = cfg.hairColor;
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.round(H * 0.040);
      ctx.beginPath();
      ctx.ellipse(shift * 0.4, -ry * 1.12, rx * 0.28, ry * 0.24, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-rx * 0.94, -ry * 0.18);
      ctx.bezierCurveTo(-rx * 0.96, -ry * 0.98, -rx * 0.38, -ry * 1.15, 0, -ry * 1.12);
      ctx.bezierCurveTo(rx * 0.38, -ry * 1.15, rx * 0.96, -ry * 0.98, rx * 0.94, -ry * 0.18);
      ctx.quadraticCurveTo(rx * 0.45, -ry * 0.56, shift, -ry * 0.68);
      ctx.quadraticCurveTo(-rx * 0.45, -ry * 0.56, -rx * 0.94, -ry * 0.18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#F7CE3E';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(rx * 0.32, -ry * 0.82, rx * 0.22, ry * 0.11, 4);
      ctx.fill();
      ctx.stroke();
    } else if (cfg.hairStyle === 'headset') {
      ctx.fillStyle = cfg.hairColor;
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.round(H * 0.038);
      ctx.beginPath();
      ctx.moveTo(-rx * 0.88, -ry * 0.32);
      ctx.bezierCurveTo(-rx * 0.85, -ry * 1.05, rx * 0.85, -ry * 1.05, rx * 0.88, -ry * 0.32);
      ctx.quadraticCurveTo(0, -ry * 0.68, -rx * 0.88, -ry * 0.32);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#2B313D';
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.arc(0, -ry * 0.05, rx * 1.04, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
      ctx.fillStyle = '#2B313D';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(-rx * 1.02, -ry * 0.02, rx * 0.11, ry * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-rx * 0.98, ry * 0.12);
      ctx.quadraticCurveTo(-rx * 0.65, ry * 0.45, -rx * 0.25, ry * 0.42);
      ctx.stroke();
    } else {
      const hairPath = new Path2D();
      hairPath.moveTo(-rx * 0.94, -ry * 0.14);
      hairPath.bezierCurveTo(-rx * 0.98, -ry * 0.72, -rx * 0.65, -ry * 1.06, -rx * 0.26, -ry * 1.08);
      hairPath.lineTo(-rx * 0.06 + shift * 0.3, -ry * 1.22);
      hairPath.lineTo(rx * 0.16 + shift * 0.3, -ry * 1.09);
      hairPath.lineTo(rx * 0.38 + shift * 0.2, -ry * 1.17);
      hairPath.bezierCurveTo(rx * 0.74, -ry * 1.04, rx * 0.98, -ry * 0.70, rx * 0.93, -ry * 0.16);
      hairPath.quadraticCurveTo(rx * 0.62, -ry * 0.60, rx * 0.34, -ry * 0.56);
      hairPath.quadraticCurveTo(rx * 0.06, -ry * 0.70, -rx * 0.24, -ry * 0.58);
      hairPath.quadraticCurveTo(-rx * 0.58, -ry * 0.64, -rx * 0.94, -ry * 0.14);
      hairPath.closePath();

      ctx.fillStyle = cfg.hairColor;
      ctx.fill(hairPath);
      ctx.save();
      ctx.clip(hairPath);
      ctx.fillStyle = cfg.hairHighlight;
      ctx.beginPath();
      ctx.ellipse(shift * 0.2, -ry * 0.96, rx * 0.54, ry * 0.15, -0.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = cfg.hairShade;
      ctx.fillRect(-rx, -ry * 0.66, rx * 2, ry * 0.16);
      ctx.restore();

      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.round(H * 0.042);
      ctx.lineJoin = 'round';
      ctx.stroke(hairPath);
    }
    ctx.restore();
  }

  _drawFace(ctx, rx, ry, H, faceTurn, state) {
    const fx = faceTurn * rx * 0.26;
    const eyeSpacing = rx * 0.33;
    const eyeY = -ry * 0.04;
    const lx = fx - eyeSpacing;
    const rxEye = fx + eyeSpacing;
    const expr = state.expression || 'neutral';
    const blink = Boolean(state.blink);
    const mouth = state.mouth || 'closed';

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (this.config.hasSunglasses) {
      ctx.fillStyle = '#18202C';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 7;
      for (const ex of [lx, rxEye]) {
        ctx.beginPath();
        ctx.roundRect(ex - rx * 0.24, eyeY - ry * 0.15, rx * 0.44, ry * 0.28, 10);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(ex - rx * 0.14, eyeY + ry * 0.06);
        ctx.lineTo(ex + rx * 0.02, eyeY - ry * 0.09);
        ctx.stroke();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 7;
      }
      ctx.beginPath();
      ctx.moveTo(lx + rx * 0.20, eyeY - ry * 0.04);
      ctx.lineTo(rxEye - rx * 0.24, eyeY - ry * 0.04);
      ctx.stroke();
    } else if (blink) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.round(H * 0.038);
      for (const ex of [lx, rxEye]) {
        ctx.beginPath();
        ctx.moveTo(ex - rx * 0.16, eyeY + ry * 0.02);
        ctx.lineTo(ex + rx * 0.16, eyeY + ry * 0.02);
        ctx.stroke();
      }
    } else if (expr === 'sleeping') {
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.round(H * 0.038);
      for (const ex of [lx, rxEye]) {
        ctx.beginPath();
        ctx.arc(ex, eyeY - ry * 0.02, rx * 0.14, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
      }
    } else if (expr === 'happy') {
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.round(H * 0.042);
      for (const ex of [lx, rxEye]) {
        ctx.beginPath();
        ctx.arc(ex, eyeY + ry * 0.08, rx * 0.15, 1.12 * Math.PI, 1.88 * Math.PI);
        ctx.stroke();
      }
    } else if (expr === 'wide_eyed' || expr === 'cringe' || expr === 'exhausted') {
      const isExhausted = expr === 'exhausted';
      const er = rx * (isExhausted ? 0.205 : 0.185);
      for (const ex of [lx, rxEye]) {
        if (isExhausted) {
          ctx.strokeStyle = 'rgba(72, 52, 95, 0.58)';
          ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.arc(ex, eyeY + ry * 0.05, er * 1.14, 0.18 * Math.PI, 0.82 * Math.PI);
          ctx.stroke();
        }
        ctx.fillStyle = '#E8E8E8';
        ctx.strokeStyle = INK;
        ctx.lineWidth = Math.round(H * 0.034);
        ctx.beginPath();
        ctx.arc(ex, eyeY, er, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (isExhausted) {
          ctx.strokeStyle = '#E03B3B';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(ex - er * 0.85, eyeY - er * 0.15);
          ctx.lineTo(ex - er * 0.48, eyeY - er * 0.02);
          ctx.moveTo(ex + er * 0.85, eyeY + er * 0.12);
          ctx.lineTo(ex + er * 0.50, eyeY + er * 0.02);
          ctx.stroke();
        }

        const lookX = (state.pupilShiftX || 0) * er * 0.35;
        const lookY = (state.pupilShiftY || 0) * er * 0.35;
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(ex + lookX, eyeY + lookY, er * 0.20, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // 'neutral' or 'smug'
      const lidDrop = expr === 'neutral' ? ry * 0.025 : 0;
      for (const ex of [lx, rxEye]) {
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(ex + (state.pupilShiftX || 0) * 8, eyeY + lidDrop, rx * 0.105, 0, Math.PI);
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = Math.round(H * 0.038);
        ctx.beginPath();
        ctx.moveTo(ex - rx * 0.16, eyeY + lidDrop);
        ctx.lineTo(ex + rx * 0.16, eyeY + lidDrop);
        ctx.stroke();
      }
    }

    // Eyebrows
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.round(H * 0.038);
    const browY = eyeY - ry * (expr === 'wide_eyed' || expr === 'cringe' || expr === 'exhausted' ? 0.34 : 0.24);
    for (const [idx, ex] of [lx, rxEye].entries()) {
      const side = idx === 0 ? -1 : 1;
      ctx.beginPath();
      if (expr === 'wide_eyed' || expr === 'cringe') {
        ctx.moveTo(ex - side * rx * 0.15, browY - ry * 0.06);
        ctx.quadraticCurveTo(ex, browY - ry * 0.10, ex + side * rx * 0.16, browY + ry * 0.04);
      } else if (expr === 'exhausted') {
        ctx.moveTo(ex - rx * 0.17, browY + (idx === 0 ? -4 : 5));
        ctx.lineTo(ex + rx * 0.17, browY + (idx === 0 ? 5 : -4));
      } else {
        ctx.moveTo(ex - rx * 0.15, browY + ry * 0.03);
        ctx.quadraticCurveTo(ex, browY - ry * 0.06, ex + rx * 0.15, browY + ry * 0.02);
      }
      ctx.stroke();
    }

    // Mouth
    const my = ry * 0.34;
    if (mouth === 'happy_open' || mouth === 'talk_open') {
      const mw = rx * (mouth === 'happy_open' ? 0.23 : 0.17);
      const mh = ry * (mouth === 'happy_open' ? 0.15 : 0.12);
      ctx.fillStyle = '#2B1014';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(fx, my, mw, mh, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#A84248';
      ctx.beginPath();
      ctx.ellipse(fx, my + mh * 0.42, mw * 0.58, mh * 0.38, 0, 0, Math.PI);
      ctx.fill();
    } else if (mouth === 'grit_teeth') {
      const tw = rx * 0.36;
      const th = ry * 0.18;
      ctx.fillStyle = '#E8E8E8';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.roundRect(fx - tw * 0.5, my - th * 0.5, tw, th, th * 0.42);
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(fx - tw * 0.46, my);
      ctx.lineTo(fx + tw * 0.46, my);
      for (const gx of [-0.22, 0, 0.22]) {
        ctx.moveTo(fx + tw * gx, my - th * 0.46);
        ctx.lineTo(fx + tw * gx, my + th * 0.46);
      }
      ctx.stroke();
    } else if (mouth === 'small_o') {
      ctx.fillStyle = '#2B1014';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.ellipse(fx, my, rx * 0.085, ry * 0.10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (mouth === 'frown') {
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.round(H * 0.036);
      ctx.beginPath();
      ctx.moveTo(fx - rx * 0.17, my + ry * 0.07);
      ctx.quadraticCurveTo(fx, my - ry * 0.07, fx + rx * 0.17, my + ry * 0.07);
      ctx.stroke();
    } else if (mouth === 'smirk') {
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.round(H * 0.036);
      ctx.beginPath();
      ctx.moveTo(fx - rx * 0.14, my + ry * 0.01);
      ctx.quadraticCurveTo(fx + rx * 0.04, my + ry * 0.10, fx + rx * 0.18, my - ry * 0.04);
      ctx.stroke();
    } else {
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.round(H * 0.035);
      ctx.beginPath();
      ctx.moveTo(fx - rx * 0.13, my);
      ctx.lineTo(fx + rx * 0.13, my);
      ctx.stroke();
    }

    if (state.sweatDrop) {
      const sx = rx * 0.68;
      const sy = -ry * 0.34 + (state.sweatDropOffsetY || 0) * ry * 0.22;
      const sw = H * 0.055;
      const sh = H * 0.095;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(0.18);
      ctx.fillStyle = '#7CE8FF';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, -sh);
      ctx.bezierCurveTo(sw, -sh * 0.1, sw * 1.1, sh * 0.75, 0, sh * 0.75);
      ctx.bezierCurveTo(-sw * 1.1, sh * 0.75, -sw, -sh * 0.1, 0, -sh);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  orientToCamera(camera, maxPitch = 0.16) {
    const dx = camera.position.x - this.mesh.position.x;
    const dz = camera.position.z - this.mesh.position.z;
    const yaw = Math.atan2(dx, dz);
    const horizDist = Math.max(0.001, Math.hypot(dx, dz));
    const dy = camera.position.y - (this.mesh.position.y + 1.1);
    const pitch = THREE.MathUtils.clamp(-Math.atan2(dy, horizDist) * 0.42, -maxPitch, maxPitch);
    this.mesh.rotation.set(pitch, yaw, 0, 'YXZ');
  }
}
