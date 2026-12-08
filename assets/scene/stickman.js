import * as THREE from 'three';

/**
 * 1:1 Procedural 2D Stickman Canvas Renderer + Three.js 3D Depth-Integrated Plane
 * Follows STYLE_GUIDE.md Section 3 specifications down to exact proportions, stroke weights,
 * calligraphic chin weighting, inner cel-rim shading, and customDepthMaterial shadow casting.
 */

const INK = '#1A1413';

function drawMochiHeadPath(ctx, cx, cy, rx, ry) {
  // Slightly flattened horizontal oval with fuller lower cheeks ("mochi / bun" silhouette)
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

export class Stickman2D {
  constructor(options = {}) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1024;
    this.canvas.height = 1536;
    this.ctx = this.canvas.getContext('2d');

    this.config = {
      variant: options.variant || 'standard', // 'standard' | 'tall' | 'mini'
      shirtColor: options.shirtColor || '#4D79C7',
      shirtShade: options.shirtShade || '#325391',
      shirtHighlight: options.shirtHighlight || '#7FA6EE',
      hairColor: options.hairColor || '#7C4D2B',
      hairShade: options.hairShade || '#4F2E16',
      hairHighlight: options.hairHighlight || '#A8744B',
      hairStyle: options.hairStyle || 'messy', // 'messy' | 'bun' | 'parted' | 'headset'
      badgeText: options.badgeText || '',
      collarType: options.collarType || 'pajama', // 'pajama' | 'tee' | 'vest' | 'sweater' | 'jacket'
      hasSunglasses: Boolean(options.hasSunglasses),
      rimTint: options.rimTint || '#D3CCE0', // cool lavender-grey inner cel rim
      worldHeight: options.worldHeight || 2.15,
    };

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = true;

    const aspect = this.canvas.width / this.canvas.height;
    const planeH = this.config.worldHeight;
    const planeW = planeH * aspect;

    // Pivot at (0, 0, 0) = exact foot contact line (canvas y = 1450 maps to world y = 0)
    const footRatioFromBottom = (1536 - 1450) / 1536;
    const geometry = new THREE.PlaneGeometry(planeW, planeH);
    geometry.translate(0, planeH * (0.5 - footRatioFromBottom), 0);

    this.material = new THREE.MeshStandardMaterial({
      map: this.texture,
      emissiveMap: this.texture,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: options.emissiveIntensity ?? 0.34,
      alphaTest: 0.45,
      transparent: false,
      roughness: 0.92,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;

    // Alpha-tested shadow depth material so thin stick legs & capsule cast sharp 3D shadows!
    this.mesh.customDepthMaterial = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: this.texture,
      alphaTest: 0.45,
    });

    this._lastStateKey = '';
  }

  /**
   * Render pose & facial state onto the 1024x1536 canvas
   */
  update(state = {}) {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H_CANVAS = this.canvas.height;
    ctx.clearRect(0, 0, W, H_CANVAS);

    const cfg = this.config;
    // Canonical Head Height H in canvas pixels
    const H = cfg.variant === 'tall' ? 235 : 265;
    const headRx = (H * 1.22) * 0.5; // 1.22:1 horizontal oval ratio
    const headRy = H * 0.5;

    const legLen = cfg.variant === 'tall' ? H * 1.58 : H * 1.10;
    const torsoH = H * 1.12;
    const torsoWTop = H * 0.75;
    const torsoWBot = H * 0.82;

    const footY = 1450;
    const stance = state.stance || 'standing'; // 'standing' | 'in_bed' | 'sitting_up_bed'
    const bodyBob = (state.bodyBob || 0) * H;
    const headTilt = state.headTilt || 0; // radians
    const faceTurn = state.faceTurn || 0; // -1..+1 horizontal turn offset

    let hipY = footY - legLen + bodyBob;
    if (stance === 'in_bed' || stance === 'sitting_up_bed') {
      // Lower torso rests at bed mattress level so 3D blanket cleanly covers lower body
      hipY = 1165 + bodyBob;
    }
    const torsoTopY = hipY - torsoH + H * 0.05;
    const headCx = W * 0.5 + (state.headOffsetX || 0) * H;
    const headCy = torsoTopY - headRy * 0.78 + (state.headSinkY || 0) * H;

    const limbStroke = Math.round(H * 0.060); // ~16px
    const handRadius = Math.round(H * 0.135 * 0.5); // ~18px radius = 36px diameter ball hand
    const torsoStroke = Math.round(H * 0.045); // ~12px
    const headStrokeTop = Math.round(H * 0.044); // ~11.5px
    const headStrokeChin = Math.round(H * 0.082); // ~21.5px heavy inked chin

    // 1. LEGS & L-STUB FEET (drawn behind torso)
    if (stance === 'standing') {
      const hipOffset = H * 0.17;
      const walkPhase = state.walkPhase || 0;
      const stride = state.walkAmp || 0;

      const legs = [
        { side: -1, phase: walkPhase },
        { side: +1, phase: walkPhase + Math.PI },
      ];
      for (const lg of legs) {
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
        // L-bend stub foot angled slightly outward
        const footDir = faceTurn >= -0.15 ? lg.side : -1;
        const stubLen = H * 0.095;
        ctx.lineTo(fx + (footDir === 0 ? 1 : footDir) * stubLen, fy + H * 0.012);
        ctx.stroke();
      }
    }

    // Helper to draw a curved Bezier stick arm + circular ball hand
    const drawArm = (side, poseObj = {}) => {
      const sx = W * 0.5 + side * (torsoWTop * 0.45);
      const sy = torsoTopY + H * 0.15;
      // Default relaxed hand near hip
      const wx = sx + (poseObj.dx ?? side * 0.16) * H;
      const wy = sy + (poseObj.dy ?? 0.72) * H;
      const ex = (sx + wx) * 0.5 + (poseObj.bendX ?? side * 0.18) * H;
      const ey = (sy + wy) * 0.5 + (poseObj.bendY ?? 0.06) * H;

      // Optional crisp 100%-opaque white comic motion-smear crescent (safe with alphaTest cutout!)
      if (poseObj.smear) {
        ctx.save();
        ctx.fillStyle = '#FFFFFF';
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

      // Solid circular ball/mitten nub hand
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(wx, wy, handRadius, 0, Math.PI * 2);
      ctx.fill();
    };

    // If turned in 3/4 view, far arm draws behind torso
    const leftBehind = faceTurn > 0.18;
    const rightBehind = faceTurn < -0.18;
    if (leftBehind) drawArm(-1, state.leftArm);
    if (rightBehind) drawArm(+1, state.rightArm);

    // 2. CLOTHED CAPSULE TORSO (with 2-tone cel rim shading + left highlight band)
    ctx.save();
    drawCapsuleTorsoPath(ctx, W * 0.5, torsoTopY, torsoWTop, torsoWBot, torsoH);
    ctx.fillStyle = cfg.shirtColor;
    ctx.fill();
    ctx.clip();

    // Right & bottom inner cel shadow crescent
    ctx.fillStyle = cfg.shirtShade;
    ctx.beginPath();
    ctx.ellipse(W * 0.5 - torsoWBot * 0.14, torsoTopY + torsoH * 0.44, torsoWBot * 0.52, torsoH * 0.54, 0, 0, Math.PI * 2);
    ctx.rect(W * 0.5 - torsoWBot, torsoTopY - 20, torsoWBot * 2, torsoH + 40);
    ctx.fill('evenodd');

    // Crisp left vertical highlight streak (inset from left outline, as seen in orange/yellow shirts in 00_STICKMAN_ANATOMY)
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

    // Outfit collar / buttons / vest / badge details
    const colShiftX = faceTurn * H * 0.14;
    const midX = W * 0.5 + colShiftX;

    if (cfg.collarType === 'pajama') {
      // V-neck notch collar + center placket + buttons + pocket
      ctx.fillStyle = '#FEFEFE';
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
      // Mission-control GUIDO / BRAIN vest over dark navy shirt & tie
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
      // Crew / V-tee collar (like NEW GUY yellow shirt in Ref 01)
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
      ctx.fillStyle = '#FFFDF5';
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

    // Torso crisp dark outline
    drawCapsuleTorsoPath(ctx, W * 0.5, torsoTopY, torsoWTop, torsoWBot, torsoH);
    ctx.strokeStyle = INK;
    ctx.lineWidth = torsoStroke;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Front arms (drawn over torso)
    if (!leftBehind) drawArm(-1, state.leftArm);
    if (!rightBehind) drawArm(+1, state.rightArm);

    // 3. HEAD + INNER CEL RIM SHADING + WEIGHTED CALLIGRAPHIC CHIN + HAIR + EXPRESSIONS
    ctx.save();
    ctx.translate(headCx, headCy);
    ctx.rotate(headTilt);

    // 3a. Fill head white + soft inner lower-rim cel shading
    ctx.save();
    drawMochiHeadPath(ctx, 0, 0, headRx, headRy);
    ctx.fillStyle = '#FEFEFE';
    ctx.fill();
    ctx.clip();

    // Soft feathered inner lower-right/bottom cel-shadow crescent (matches 00_STICKMAN_ANATOMY_COMPARISON.jpg)
    ctx.save();
    ctx.filter = 'blur(9px)';
    ctx.fillStyle = state.rimTint || cfg.rimTint;
    ctx.beginPath();
    ctx.ellipse(-headRx * 0.10, -headRy * 0.14, headRx * 0.95, headRy * 0.92, 0, 0, Math.PI * 2);
    ctx.rect(-headRx * 1.4, -headRy * 1.4, headRx * 2.8, headRy * 2.8);
    ctx.fill('evenodd');
    ctx.restore();

    // Optional awkward pink embarrassment blush across cheeks
    if (state.blush) {
      ctx.save();
      ctx.filter = 'blur(10px)';
      ctx.fillStyle = 'rgba(255, 110, 125, 0.42)';
      const fx = faceTurn * headRx * 0.28;
      ctx.beginPath();
      ctx.ellipse(fx - headRx * 0.42, headRy * 0.16, headRx * 0.22, headRy * 0.12, 0, 0, Math.PI * 2);
      ctx.ellipse(fx + headRx * 0.42, headRy * 0.16, headRx * 0.22, headRy * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // 3b. Weighted calligraphic outer head outline (medium crown -> heavy inked chin)
    drawMochiHeadPath(ctx, 0, H * 0.016, headRx, headRy * 1.01);
    ctx.strokeStyle = INK;
    ctx.lineWidth = headStrokeChin;
    ctx.stroke();

    // Re-mask interior slightly so heavy stroke stays purely on the lower chin exterior
    ctx.save();
    drawMochiHeadPath(ctx, 0, 0, headRx - headStrokeTop * 0.35, headRy - headStrokeTop * 0.35);
    ctx.clip();
    ctx.restore();

    drawMochiHeadPath(ctx, 0, 0, headRx, headRy);
    ctx.strokeStyle = INK;
    ctx.lineWidth = headStrokeTop;
    ctx.stroke();

    // 3c. Hair / Headset on Crown
    this._drawHair(ctx, headRx, headRy, H, faceTurn);

    // 3d. Facial Expressions (eyes, eyebrows, mouth, blinks, insomnia bags, sweat drops)
    this._drawFace(ctx, headRx, headRy, H, faceTurn, state);

    ctx.restore();

    this.texture.needsUpdate = true;
  }

  _drawHair(ctx, rx, ry, H, faceTurn) {
    const cfg = this.config;
    const shift = faceTurn * rx * 0.14;
    ctx.save();
    if (cfg.hairStyle === 'bun') {
      // Top bun + parted bangs + yellow hairclip (like Navigator in Ref 01)
      ctx.fillStyle = cfg.hairColor;
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.round(H * 0.040);
      ctx.beginPath();
      ctx.ellipse(shift * 0.4, -ry * 1.12, rx * 0.28, ry * 0.24, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Hair cap
      ctx.beginPath();
      ctx.moveTo(-rx * 0.94, -ry * 0.18);
      ctx.bezierCurveTo(-rx * 0.96, -ry * 0.98, -rx * 0.38, -ry * 1.15, 0, -ry * 1.12);
      ctx.bezierCurveTo(rx * 0.38, -ry * 1.15, rx * 0.96, -ry * 0.98, rx * 0.94, -ry * 0.18);
      ctx.quadraticCurveTo(rx * 0.45, -ry * 0.56, shift, -ry * 0.68);
      ctx.quadraticCurveTo(-rx * 0.45, -ry * 0.56, -rx * 0.94, -ry * 0.18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Yellow clip bar
      ctx.fillStyle = '#F7CE3E';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(rx * 0.32, -ry * 0.82, rx * 0.22, ry * 0.11, 4);
      ctx.fill();
      ctx.stroke();
    } else if (cfg.hairStyle === 'headset') {
      // Short neat dark hair + Mission Control headset band, earcups & mic boom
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

      // Headset band & earcup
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
      // Boom mic
      ctx.beginPath();
      ctx.moveTo(-rx * 0.98, ry * 0.12);
      ctx.quadraticCurveTo(-rx * 0.65, ry * 0.45, -rx * 0.25, ry * 0.42);
      ctx.stroke();
    } else {
      // Signature sculpted messy tufted hair cap using Path2D so outer stroke never outlines inner highlight!
      ctx.save();
      const hairPath = new Path2D();
      hairPath.moveTo(-rx * 0.94, -ry * 0.14);
      hairPath.bezierCurveTo(-rx * 0.98, -ry * 0.72, -rx * 0.65, -ry * 1.06, -rx * 0.26, -ry * 1.08);
      hairPath.lineTo(-rx * 0.06 + shift * 0.3, -ry * 1.22); // iconic top tuft peak!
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
      // Upper warm highlight band (pure fill, no stroke ring!)
      ctx.fillStyle = cfg.hairHighlight;
      ctx.beginPath();
      ctx.ellipse(shift * 0.2, -ry * 0.96, rx * 0.54, ry * 0.15, -0.06, 0, Math.PI * 2);
      ctx.fill();
      // Subtle lower hairline shadow
      ctx.fillStyle = cfg.hairShade;
      ctx.fillRect(-rx, -ry * 0.66, rx * 2, ry * 0.16);
      ctx.restore();

      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.round(H * 0.042);
      ctx.lineJoin = 'round';
      ctx.stroke(hairPath);
      ctx.restore();
    }
    ctx.restore();
  }

  _drawFace(ctx, rx, ry, H, faceTurn, state) {
    const fx = faceTurn * rx * 0.26;
    const eyeSpacing = rx * 0.33;
    const eyeY = -ry * 0.04;
    const lx = fx - eyeSpacing;
    const rxEye = fx + eyeSpacing;
    const expr = state.expression || 'drowsy'; // 'drowsy' | 'sleeping' | 'shock_panic' | 'happy_wave' | 'smug' | 'insomnia_3am'
    const blink = Boolean(state.blink);
    const mouth = state.mouth || 'closed'; // 'closed' | 'smirk' | 'small_o' | 'talk_open' | 'happy_open' | 'grit_teeth' | 'frown'

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Cool guy sunglasses option
    if (this.config.hasSunglasses) {
      ctx.fillStyle = '#18202C';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 7;
      for (const ex of [lx, rxEye]) {
        ctx.beginPath();
        ctx.roundRect(ex - rx * 0.24, eyeY - ry * 0.15, rx * 0.44, ry * 0.28, 10);
        ctx.fill();
        ctx.stroke();
        // crisp diagonal white lens sheen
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
      // Stepped 2-frame closed horizontal blink line
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.round(H * 0.038);
      for (const ex of [lx, rxEye]) {
        ctx.beginPath();
        ctx.moveTo(ex - rx * 0.16, eyeY + ry * 0.02);
        ctx.lineTo(ex + rx * 0.16, eyeY + ry * 0.02);
        ctx.stroke();
      }
    } else if (expr === 'sleeping') {
      // Peaceful closed downward U-crescents
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.round(H * 0.038);
      for (const ex of [lx, rxEye]) {
        ctx.beginPath();
        ctx.arc(ex, eyeY - ry * 0.02, rx * 0.14, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
      }
    } else if (expr === 'happy_wave') {
      // Joyful upward ^ ^ crescent arcs (exact match to Panel 1 of 00_STICKMAN_ANATOMY)
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.round(H * 0.042);
      for (const ex of [lx, rxEye]) {
        ctx.beginPath();
        ctx.arc(ex, eyeY + ry * 0.08, rx * 0.15, 1.12 * Math.PI, 1.88 * Math.PI);
        ctx.stroke();
      }
    } else if (expr === 'shock_panic' || expr === 'insomnia_3am') {
      // Wide circular white O O eyes + dark ring + tiny pinprick pupils!
      const er = rx * (expr === 'insomnia_3am' ? 0.21 : 0.185);
      for (const ex of [lx, rxEye]) {
        if (expr === 'insomnia_3am') {
          // Dark purple insomnia under-eye bags!
          ctx.strokeStyle = 'rgba(72, 52, 95, 0.55)';
          ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.arc(ex, eyeY + ry * 0.05, er * 1.14, 0.18 * Math.PI, 0.82 * Math.PI);
          ctx.stroke();
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = INK;
        ctx.lineWidth = Math.round(H * 0.034);
        ctx.beginPath();
        ctx.arc(ex, eyeY, er, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (expr === 'insomnia_3am') {
          // Tiny red bloodshot squiggles at outer corners
          ctx.strokeStyle = '#E03B3B';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(ex - er * 0.85, eyeY - er * 0.15);
          ctx.lineTo(ex - er * 0.48, eyeY - er * 0.02);
          ctx.moveTo(ex + er * 0.85, eyeY + er * 0.12);
          ctx.lineTo(ex + er * 0.50, eyeY + er * 0.02);
          ctx.stroke();
        }

        // Tiny pinprick pupil
        const lookX = (state.pupilShiftX || 0) * er * 0.35;
        const lookY = (state.pupilShiftY || 0) * er * 0.35;
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(ex + lookX, eyeY + lookY, er * 0.20, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // 'drowsy' or 'smug': Signature flat horizontal top eyelid bar + dark half-circle pupil underneath!
      const lidDrop = expr === 'drowsy' ? ry * 0.03 : 0;
      for (const ex of [lx, rxEye]) {
        // Dark lower pupil half-disk
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(ex + (state.pupilShiftX || 0) * 8, eyeY + lidDrop, rx * 0.105, 0, Math.PI);
        ctx.fill();
        // Thick horizontal eyelid bar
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
    const browY = eyeY - ry * (expr === 'shock_panic' || expr === 'insomnia_3am' ? 0.34 : 0.24);
    for (const [idx, ex] of [lx, rxEye].entries()) {
      const side = idx === 0 ? -1 : 1;
      ctx.beginPath();
      if (expr === 'shock_panic') {
        // High worried angled brows
        ctx.moveTo(ex - side * rx * 0.15, browY - ry * 0.06);
        ctx.quadraticCurveTo(ex, browY - ry * 0.10, ex + side * rx * 0.16, browY + ry * 0.04);
      } else if (expr === 'insomnia_3am') {
        // Twitchy exhausted flat/furrowed brows
        ctx.moveTo(ex - rx * 0.17, browY + (idx === 0 ? -4 : 5));
        ctx.lineTo(ex + rx * 0.17, browY + (idx === 0 ? 5 : -4));
      } else {
        // Classic curved expressive brows
        ctx.moveTo(ex - rx * 0.15, browY + ry * 0.03);
        ctx.quadraticCurveTo(ex, browY - ry * 0.06, ex + rx * 0.15, browY + ry * 0.02);
      }
      ctx.stroke();
    }

    // Mouth Visemes / Expressions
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
      // Subtle tongue highlight
      ctx.fillStyle = '#A84248';
      ctx.beginPath();
      ctx.ellipse(fx, my + mh * 0.42, mw * 0.58, mh * 0.38, 0, 0, Math.PI);
      ctx.fill();
    } else if (mouth === 'grit_teeth') {
      // Classic 4x2 clenched teeth grid (matches Panel 2 & 4 of 00_STICKMAN_ANATOMY)
      const tw = rx * 0.36;
      const th = ry * 0.18;
      ctx.fillStyle = '#FFFFFF';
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
      // 'closed' calm / deadpan line
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.round(H * 0.035);
      ctx.beginPath();
      ctx.moveTo(fx - rx * 0.13, my);
      ctx.lineTo(fx + rx * 0.13, my);
      ctx.stroke();
    }

    // Floating 2D Cyan Sweat-Drop Accent (matches Ref 02, 04, 07!)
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

  orientToCamera(camera, maxPitch = 0.18) {
    const dx = camera.position.x - this.mesh.position.x;
    const dz = camera.position.z - this.mesh.position.z;
    const yaw = Math.atan2(dx, dz);
    const horizDist = Math.max(0.001, Math.hypot(dx, dz));
    const dy = camera.position.y - (this.mesh.position.y + 1.1);
    const pitch = THREE.MathUtils.clamp(-Math.atan2(dy, horizDist) * 0.45, -maxPitch, maxPitch);
    this.mesh.rotation.set(pitch, yaw, 0, 'YXZ');
  }
}
