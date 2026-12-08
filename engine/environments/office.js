import * as THREE from 'three';

/**
 * Photorealistic 3D Modern Office Environment
 * - Cached CC0 .glb props: console_desk.glb (metal_office_desk), nightstand.glb (credenza cabinet),
 *   lamp.glb (articulated desk lamp), clock.glb, potted_plant.glb
 * - Cached CC0 PBR maps: wood_floor, plaster_wall, fabric
 * - Cached CC0 HDRI: indoor_warm
 * - Bloom-safe matte surfaces (roughness >= 0.85, metalness 0, emissiveIntensity 0)
 * - Hero typing slot_desk is placed BEHIND the desk facing the keyboard/monitor & camera
 * - slot_left and slot_right both fit cleanly inside static_medium / slow_push_in 9:16 framing
 */

export const OFFICE_ANCHORS = {
  slot_desk: { x: -0.34, y: 0.0, z: -0.58, eyeY: 1.15 },
  slot_left: { x: -0.46, y: 0.0, z: -0.75, eyeY: 1.15 },
  slot_center: { x: -0.12, y: 0.0, z: -0.55, eyeY: 1.15 },
  slot_right: { x: 0.52, y: 0.0, z: -0.82, eyeY: 1.15 },
};

function drawWhiteboard(canvas, { title = 'DAYS WITHOUT HR INCIDENT', value = '147', alert = false } = {}) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Matte off-white dry-erase surface (bloom-safe)
  ctx.fillStyle = '#DEDED8';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle aluminum border
  ctx.strokeStyle = '#555E6B';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, canvas.width - 18, canvas.height - 18);

  // Top header banner
  ctx.fillStyle = alert ? '#B82626' : '#244A7C';
  ctx.fillRect(24, 24, canvas.width - 48, 108);

  ctx.fillStyle = '#F2F4F8';
  ctx.font = '900 42px "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, canvas.width * 0.5, 78);

  // Counter box
  ctx.fillStyle = '#E8E8E4';
  ctx.strokeStyle = '#313846';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(262, 162, 244, 198, 16);
  ctx.fill();
  ctx.stroke();

  const isZero = String(value) === '0' || alert;
  ctx.fillStyle = isZero ? '#CC2222' : '#1A2433';
  ctx.font = '900 132px "Arial Black", sans-serif';
  ctx.fillText(String(value), canvas.width * 0.5, 266);

  // Small office sticky notes on sides for lived-in detail
  ctx.fillStyle = '#E4CE58';
  ctx.fillRect(46, 178, 130, 118);
  ctx.fillStyle = '#2B2B2B';
  ctx.font = '700 22px "Arial", sans-serif';
  ctx.fillText('FRIDAY', 111, 222);
  ctx.fillText('MEETING', 111, 252);

  ctx.fillStyle = '#7DC2A5';
  ctx.fillRect(592, 192, 130, 118);
  ctx.fillStyle = '#1E2A24';
  ctx.fillText('NO REPLY', 657, 236);
  ctx.fillText('ALL!', 657, 266);
}

function drawMonitorScreen(canvas, { header = 'WORK CHAT // #GENERAL', text = 'TYPING...', alert = false } = {}) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = alert ? '#2A0808' : '#111827';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Header bar
  ctx.fillStyle = alert ? '#CC1F1F' : '#1F3A68';
  ctx.fillRect(0, 0, canvas.width, 72);

  ctx.fillStyle = '#F5F7FA';
  ctx.font = '900 28px "Consolas", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(header, canvas.width * 0.5, 36);

  // Main message box
  ctx.fillStyle = alert ? '#FF3B3B' : '#7DD3FC';
  ctx.font = '900 44px "Arial Black", sans-serif';

  // Wrap text into up to 2 lines if long
  const words = String(text).split(' ');
  const lines = [];
  let current = '';
  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (test.length > 16 && current) {
      lines.push(current);
      current = w;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);

  const startY = lines.length > 1 ? 155 : 185;
  lines.slice(0, 2).forEach((line, i) => {
    ctx.fillText(line, canvas.width * 0.5, startY + i * 56);
  });

  // Bottom status strip
  ctx.fillStyle = alert ? '#FCA5A5' : '#94A3B8';
  ctx.font = '700 22px "Consolas", monospace';
  ctx.fillText(alert ? 'STATUS: UNSEND UNAVAILABLE' : 'STATUS: ONLINE', canvas.width * 0.5, 294);
}

function makeFallbackDesk() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x5c4636, roughness: 0.82, metalness: 0.05 });
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.06, 0.72), mat);
  top.position.y = 0.75;
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);
  const legMat = new THREE.MeshStandardMaterial({ color: 0x2f3640, roughness: 0.7, metalness: 0.25 });
  for (const lx of [-0.64, 0.64]) {
    for (const lz of [-0.28, 0.28]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.75, 0.05), legMat);
      leg.position.set(lx, 0.375, lz);
      leg.castShadow = true;
      g.add(leg);
    }
  }
  return g;
}

function makeFallbackCabinet() {
  const g = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.78, 0.48),
    new THREE.MeshStandardMaterial({ color: 0x5b4636, roughness: 0.78, metalness: 0.05 })
  );
  box.position.y = 0.39;
  box.castShadow = true;
  box.receiveShadow = true;
  g.add(box);
  return g;
}

function makeFallbackPlant() {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.12, 0.28, 16),
    new THREE.MeshStandardMaterial({ color: 0x8f5d42, roughness: 0.9, metalness: 0 })
  );
  pot.position.y = 0.14;
  pot.castShadow = true;
  pot.receiveShadow = true;
  const foliage = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.28, 1),
    new THREE.MeshStandardMaterial({ color: 0x3b6e44, roughness: 0.9, metalness: 0 })
  );
  foliage.position.y = 0.48;
  foliage.castShadow = true;
  g.add(pot, foliage);
  return g;
}

export async function createOfficeEnvironment(assetLoader) {
  const group = new THREE.Group();
  group.name = 'env_office';

  const [
    envWarm,
    floorMat,
    wallUpperMat,
    wallLowerMat,
    rugMat,
    deskModel,
    credenzaModel,
    deskLampModel,
    deskClockModel,
    plantLeft,
    plantRight,
  ] = await Promise.all([
    assetLoader.loadHdri('indoor_warm'),
    assetLoader.loadPbrMaterial('wood_floor', { repeat: [3.6, 3.6], color: 0xb89c7d, roughness: 0.78, metalness: 0.04, normalScale: 0.75 }),
    assetLoader.loadPbrMaterial('plaster_wall', { repeat: [3.2, 1.6], color: 0xc2ccd8, roughness: 0.90, metalness: 0.0, normalScale: 0.55 }),
    assetLoader.loadPbrMaterial('plaster_wall', { repeat: [3.2, 0.9], color: 0x7e8ea3, roughness: 0.88, metalness: 0.0, normalScale: 0.50 }),
    assetLoader.loadPbrMaterial('fabric', { repeat: [2.8, 2.2], color: 0x374659, roughness: 0.95, metalness: 0.0, normalScale: 0.80 }),
    assetLoader.loadModel('console_desk', { targetWidth: 1.44, fallbackBuilder: makeFallbackDesk }),
    assetLoader.loadModel('nightstand', { targetHeight: 0.78, fallbackBuilder: makeFallbackCabinet }),
    assetLoader.loadModel('lamp', { targetHeight: 0.44, fallbackBuilder: () => new THREE.Group() }),
    assetLoader.loadModel('clock', { targetHeight: 0.14, fallbackBuilder: () => new THREE.Group() }),
    assetLoader.loadModel('potted_plant', { targetHeight: 0.96, fallbackBuilder: makeFallbackPlant }),
    assetLoader.loadModel('potted_plant', { targetHeight: 0.52, fallbackBuilder: makeFallbackPlant }),
  ]);

  // 1. Physically Calibrated Office Lighting (warm daylight + practical desk lamp)
  const hemi = new THREE.HemisphereLight(0xdfe8f7, 0x3a3f4a, 0.72);
  group.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff4e4, 1.35);
  keyLight.position.set(2.4, 5.5, 4.8);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.left = -4.2;
  keyLight.shadow.camera.right = 4.2;
  keyLight.shadow.camera.top = 4.6;
  keyLight.shadow.camera.bottom = -2.8;
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 20;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.016;
  group.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xaec6eb, 0.48);
  fillLight.position.set(-3.2, 3.6, 3.2);
  group.add(fillLight);

  // 2. Architectural Room Shell (PBR wood floor, PBR rug, PBR plaster walls, wainscoting, baseboard & office window)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  const rug = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.018, 2.8), rugMat);
  rug.position.set(0.0, 0.009, -0.15);
  rug.receiveShadow = true;
  group.add(rug);

  const backWallUpper = new THREE.Mesh(new THREE.PlaneGeometry(10, 3.4), wallUpperMat);
  backWallUpper.position.set(0, 2.65, -1.75);
  backWallUpper.receiveShadow = true;
  group.add(backWallUpper);

  const backWallLower = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.05), wallLowerMat);
  backWallLower.position.set(0, 0.525, -1.74);
  backWallLower.receiveShadow = true;
  group.add(backWallLower);

  const trimMat = new THREE.MeshStandardMaterial({ color: 0x4f5c6e, roughness: 0.88, metalness: 0.0 });
  const chairRail = new THREE.Mesh(new THREE.BoxGeometry(10, 0.06, 0.05), trimMat);
  chairRail.position.set(0, 1.05, -1.72);
  group.add(chairRail);

  const baseboard = new THREE.Mesh(new THREE.BoxGeometry(10, 0.11, 0.04), trimMat);
  baseboard.position.set(0, 0.055, -1.73);
  group.add(baseboard);

  const crownMolding = new THREE.Mesh(new THREE.BoxGeometry(10, 0.10, 0.08), trimMat);
  crownMolding.position.set(0, 3.45, -1.71);
  group.add(crownMolding);

  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(8, 4.2), wallUpperMat);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.position.set(-3.2, 2.1, 1.2);
  leftWall.receiveShadow = true;
  group.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(8, 4.2), wallUpperMat);
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.position.set(3.2, 2.1, 1.2);
  rightWall.receiveShadow = true;
  group.add(rightWall);

  // Architectural office window with daylight glass & horizontal blinds on back-left wall
  const winGroup = new THREE.Group();
  winGroup.position.set(-1.55, 2.08, -1.71);
  const windowGlassMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    emissive: 0xcce4ff,
    emissiveIntensity: 0.45,
    roughness: 0.35,
  });
  const winPane = new THREE.Mesh(new THREE.PlaneGeometry(1.10, 1.32), windowGlassMat);
  winGroup.add(winPane);

  const winFrameMat = new THREE.MeshStandardMaterial({ color: 0x3b4452, roughness: 0.78, metalness: 0.12 });
  for (const [bw, bh, bd, bx, by] of [
    [1.20, 0.07, 0.07, 0, 0.68],
    [1.20, 0.08, 0.11, 0, -0.68],
    [0.07, 1.38, 0.07, -0.57, 0],
    [0.07, 1.38, 0.07, 0.57, 0],
    [0.04, 1.32, 0.05, 0, 0],
  ]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), winFrameMat);
    bar.position.set(bx, by, 0.02);
    bar.castShadow = true;
    winGroup.add(bar);
  }
  const blindMat = new THREE.MeshStandardMaterial({ color: 0xe2e6ec, roughness: 0.85, metalness: 0.0 });
  for (let i = 0; i < 6; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.035, 0.02), blindMat);
    slat.position.set(0, 0.56 - i * 0.085, 0.03);
    slat.rotation.x = 0.25;
    winGroup.add(slat);
  }
  group.add(winGroup);

  // 3. Interactive Wall Whiteboard ("DAYS WITHOUT HR INCIDENT") positioned cleanly above characters
  const wbCanvas = document.createElement('canvas');
  wbCanvas.width = 768;
  wbCanvas.height = 416;
  drawWhiteboard(wbCanvas, { title: 'DAYS WITHOUT HR INCIDENT', value: '147', alert: false });
  const wbTex = new THREE.CanvasTexture(wbCanvas);
  wbTex.colorSpace = THREE.SRGBColorSpace;

  const wbMat = new THREE.MeshStandardMaterial({
    map: wbTex,
    roughness: 0.90,
    metalness: 0.0,
    emissiveIntensity: 0.0,
  });
  const wbMesh = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.86, 0.045), wbMat);
  wbMesh.position.set(0.10, 2.18, -1.68);
  wbMesh.castShadow = true;
  wbMesh.receiveShadow = true;
  group.add(wbMesh);

  // Whiteboard marker tray
  const tray = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.04, 0.08), trimMat);
  tray.position.set(0.10, 1.73, -1.64);
  group.add(tray);

  // 4. Photorealistic CC0 Office Desk (console_desk.glb) IN FRONT of slot_desk (z = -0.58)
  // Hero stands behind the desk facing the keyboard/monitor and camera!
  const deskGroup = new THREE.Group();
  deskGroup.name = 'office_desk_group';
  deskGroup.position.set(-0.18, 0, 0.02);
  deskGroup.add(deskModel);

  const deskBox = new THREE.Box3().setFromObject(deskModel);
  const deskTopY = deskBox.max.y > 0.4 ? deskBox.max.y : 0.76;

  // Sleek monitor on right side of desk (clear of hero at x = -0.34, angled slightly so camera reads screen)
  const monMetalMat = new THREE.MeshStandardMaterial({ color: 0x262c36, roughness: 0.45, metalness: 0.35 });
  const monGroup = new THREE.Group();
  monGroup.position.set(0.36, deskTopY, -0.02);
  monGroup.rotation.y = -0.22;

  const monBase = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.02, 0.16), monMetalMat);
  monBase.position.set(0, 0.01, 0);
  monGroup.add(monBase);

  const monStand = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.05), monMetalMat);
  monStand.position.set(0, 0.08, -0.02);
  monGroup.add(monStand);

  const monBezel = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.40, 0.036), monMetalMat);
  monBezel.position.set(0, 0.31, 0);
  monBezel.castShadow = true;
  monGroup.add(monBezel);

  // Interactive Monitor Screen Canvas
  const monCanvas = document.createElement('canvas');
  monCanvas.width = 512;
  monCanvas.height = 320;
  drawMonitorScreen(monCanvas, { header: 'WORK CHAT // #GENERAL', text: 'TYPING...', alert: false });
  const monTex = new THREE.CanvasTexture(monCanvas);
  monTex.colorSpace = THREE.SRGBColorSpace;

  const monScreenMat = new THREE.MeshStandardMaterial({
    map: monTex,
    emissiveMap: monTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.85,
    roughness: 0.45,
    metalness: 0.0,
  });
  const monScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.59, 0.35), monScreenMat);
  monScreen.position.set(0, 0.31, 0.020);
  monGroup.add(monScreen);

  const monitorAlertLight = new THREE.PointLight(0xff2a2a, 0.0, 2.2, 2.0);
  monitorAlertLight.position.set(0, 0.31, 0.22);
  monGroup.add(monitorAlertLight);
  deskGroup.add(monGroup);

  // Keyboard aligned directly in front of hero's typing hands (hero at world x = -0.34, z = -0.58)
  const keyboard = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.018, 0.13), monMetalMat);
  keyboard.position.set(-0.04, deskTopY + 0.01, -0.14);
  keyboard.rotation.y = -0.08;
  deskGroup.add(keyboard);

  // CC0 Articulated Office Desk Lamp on left edge of desk (replaces blocky ceiling slab)
  // Clamp any built-in bulb/shade emissive intensity so bloom stays subtle and never washes out hero's face
  deskLampModel.traverse((child) => {
    if (!child.isMesh || !child.material) return;
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    for (const m of mats) {
      if (typeof m.emissiveIntensity === 'number' && m.emissiveIntensity > 0.30) {
        m.emissiveIntensity = 0.30;
      }
    }
  });
  deskLampModel.position.set(-0.56, deskTopY, -0.12);
  deskLampModel.rotation.y = 0.65;
  deskGroup.add(deskLampModel);

  // Subtle localized warm pool on the desk surface (tight distance & higher decay so hero's face never blows out)
  const deskLampLight = new THREE.PointLight(0xffdca8, 0.24, 1.55, 2.4);
  deskLampLight.position.set(-0.48, deskTopY + 0.30, -0.02);
  deskGroup.add(deskLampLight);

  // Ceramic coffee mug on desk
  const mug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.038, 0.095, 16),
    new THREE.MeshStandardMaterial({ color: 0xd9d4c7, roughness: 0.72, metalness: 0.0 })
  );
  mug.position.set(-0.34, deskTopY + 0.048, 0.12);
  mug.castShadow = true;
  deskGroup.add(mug);

  group.add(deskGroup);

  // 5. Photorealistic CC0 Background Credenza Cabinet (nightstand.glb) + Potted Plants + Desk Clock
  credenzaModel.position.set(1.36, 0, -1.32);
  credenzaModel.rotation.y = -0.14;
  group.add(credenzaModel);

  const credBox = new THREE.Box3().setFromObject(credenzaModel);
  const credTopY = credBox.max.y > 0.4 ? credBox.max.y : 0.78;

  plantRight.position.set(1.48, credTopY, -1.36);
  group.add(plantRight);

  deskClockModel.position.set(1.22, credTopY, -1.24);
  deskClockModel.rotation.y = -0.25;
  group.add(deskClockModel);

  plantLeft.position.set(-1.38, 0, -1.24);
  group.add(plantLeft);

  let lastWbKey = '';
  let lastMonKey = '';

  return {
    name: 'office',
    group,
    anchors: OFFICE_ANCHORS,
    applyMood(scene, rendererApi, props = {}, t = 0) {
      const lightsOn = props.lightsOn !== undefined ? Boolean(props.lightsOn) : true;

      scene.environment = envWarm;
      scene.environmentIntensity = lightsOn ? 0.62 : 0.25;
      scene.background = new THREE.Color(lightsOn ? 0x2a3342 : 0x10151f);
      scene.backgroundBlurriness = 0;
      scene.backgroundIntensity = 1.0;
      scene.fog = new THREE.FogExp2(lightsOn ? 0x2a3342 : 0x10151f, 0.016);

      keyLight.intensity = lightsOn ? 1.25 : 0.35;
      fillLight.intensity = lightsOn ? 0.44 : 0.15;
      hemi.intensity = lightsOn ? 0.68 : 0.28;
      deskLampLight.intensity = lightsOn ? 0.24 : 0.14;
      windowGlassMat.emissiveIntensity = lightsOn ? 0.40 : 0.08;

      // Interactive Whiteboard (supports optional mid-shot flip via whiteboardFlipAtSec)
      const wbFlipped = typeof props.whiteboardFlipAtSec === 'number' && t >= props.whiteboardFlipAtSec;
      const wbTitle = props.whiteboardTitle || 'DAYS WITHOUT HR INCIDENT';
      const wbValue = wbFlipped ? (props.whiteboardFlippedValue ?? '0') : (props.whiteboardValue ?? '147');
      const wbAlert = wbFlipped ? true : Boolean(props.whiteboardAlert);
      const wbKey = `${wbTitle}|${wbValue}|${wbAlert}`;
      if (wbKey !== lastWbKey) {
        drawWhiteboard(wbCanvas, { title: wbTitle, value: wbValue, alert: wbAlert });
        wbTex.needsUpdate = true;
        lastWbKey = wbKey;
      }

      // Interactive Desk Monitor (supports optional mid-shot alert via monitorAlertAtSec)
      const monTriggered = typeof props.monitorAlertAtSec === 'number' && t >= props.monitorAlertAtSec;
      const monHeader = monTriggered
        ? (props.monitorAlertHeader || 'ALERT // MESSAGE SENT')
        : (props.monitorHeader || 'WORK CHAT // #GENERAL');
      const monText = monTriggered
        ? (props.monitorAlertText || 'SENT TO: ALL STAFF (412)')
        : (props.monitorText || 'TYPING RANT...');
      const monAlert = monTriggered ? true : Boolean(props.monitorAlert);
      const monKey = `${monHeader}|${monText}|${monAlert}`;
      if (monKey !== lastMonKey) {
        drawMonitorScreen(monCanvas, { header: monHeader, text: monText, alert: monAlert });
        monTex.needsUpdate = true;
        lastMonKey = monKey;
      }

      monScreenMat.emissiveIntensity = monAlert ? 1.22 : 0.82;
      monitorAlertLight.intensity = monAlert ? 0.65 : 0.0;

      rendererApi.configure({
        exposure: lightsOn ? 0.94 : 0.88,
        bloomStrength: 0.18,
        bloomThreshold: 1.28,
        bloomRadius: 0.24,
        vignetteDarkness: 0.18,
        gtaoIntensity: 0.55,
      });
    },
    update() {},
  };
}
