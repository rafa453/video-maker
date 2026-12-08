import * as THREE from 'three';

/**
 * Photorealistic 3D Cozy Apartment Living Room Environment
 * - Cached CC0 .glb props: nightstand.glb (side table), lamp.glb (table lamp),
 *   potted_plant.glb (indoor plants), clock.glb (tabletop clock)
 * - Cached CC0 PBR maps: wood_floor, plaster_wall, fabric
 * - Cached CC0 HDRIs: indoor_warm (lights ON) & indoor_night (lights OFF)
 * - Clear foreground (zero camera obstruction), matte bloom-safe walls & sign (roughness >= 0.85, emissiveIntensity: 0)
 * - Collision-free Anchor Slots: slot_left, slot_center, slot_right, slot_two_shot_mid
 * - Interactive props:
 *     lightsOn (bool), lightsOffAtSec (sec),
 *     signTitle (string), signValue (string), signAlert (bool),
 *     robotPoweredOn (bool), robotPowerOffAtSec (sec)
 */

export const LIVING_ROOM_ANCHORS = {
  slot_left: { x: -0.42, y: 0.0, z: 0.18, eyeY: 1.15 },
  slot_center: { x: 0.0, y: 0.0, z: 0.18, eyeY: 1.15 },
  slot_right: { x: 0.42, y: 0.0, z: 0.18, eyeY: 1.15 },
  slot_two_shot_mid: { x: -0.30, y: 0.0, z: 0.18, eyeY: 1.15 },
};

function drawWallSign(canvas, { title = 'AI ASSISTANT v1.0', value = 'FILTER: OFF', alert = false } = {}) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Matte off-white/slate board (bloom-safe)
  ctx.fillStyle = '#E4E2DA';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Dark matte frame border
  ctx.strokeStyle = '#232832';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, canvas.width - 18, canvas.height - 18);

  const isAlert =
    Boolean(alert) ||
    /OVERDUE|ERROR|SHUTDOWN|UNPAID/i.test(`${title} ${value}`);

  // Top header bar
  ctx.fillStyle = isAlert ? '#B92525' : '#1E3A5F';
  ctx.fillRect(22, 22, canvas.width - 44, 118);

  ctx.fillStyle = '#F2F4F8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  let titleSize = 46;
  const maxW = canvas.width - 80;
  while (titleSize > 26) {
    ctx.font = `900 ${titleSize}px "Arial Black", sans-serif`;
    if (ctx.measureText(String(title)).width <= maxW) break;
    titleSize -= 2;
  }
  ctx.fillText(String(title), canvas.width * 0.5, 81);

  // Bottom status / value pill
  const valStr = String(value || '');
  const isWarningVal = isAlert || /OFF|NO FILTER|WARNING/i.test(valStr);
  ctx.fillStyle = isWarningVal ? '#D63B2F' : '#253244';
  ctx.beginPath();
  ctx.roundRect(56, 166, canvas.width - 112, 112, 16);
  ctx.fill();

  ctx.fillStyle = '#F8FAFC';
  let valSize = 54;
  while (valSize > 28) {
    ctx.font = `900 ${valSize}px "Arial Black", sans-serif`;
    if (ctx.measureText(valStr).width <= canvas.width - 150) break;
    valSize -= 2;
  }
  ctx.fillText(valStr, canvas.width * 0.5, 224);
}

function makeFallbackSideTable() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x6b4b34, roughness: 0.78, metalness: 0.04 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.64, 0.46), mat);
  box.position.y = 0.32;
  box.castShadow = true;
  box.receiveShadow = true;
  g.add(box);
  return g;
}

function makeFallbackLamp() {
  const g = new THREE.Group();
  const brass = new THREE.MeshStandardMaterial({ color: 0xc9a23b, metalness: 0.65, roughness: 0.32 });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.028, 0.36, 14), brass);
  stem.position.y = 0.18;
  const shade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.20, 0.22, 20, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xf2e4cc, roughness: 0.85, side: THREE.DoubleSide })
  );
  shade.position.y = 0.38;
  g.add(stem, shade);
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
  const foliage = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.28, 1),
    new THREE.MeshStandardMaterial({ color: 0x3b6e44, roughness: 0.9, metalness: 0 })
  );
  foliage.position.y = 0.48;
  foliage.castShadow = true;
  g.add(pot, foliage);
  return g;
}

export async function createLivingRoomEnvironment(assetLoader) {
  const group = new THREE.Group();
  group.name = 'env_livingRoom';

  const [
    envWarm,
    envNight,
    floorMat,
    wallUpperMat,
    wallLowerMat,
    rugMat,
    sofaFabricMat,
    cushionAccentMat,
    sofaWoodMat,
    sideTableModel,
    lampModel,
    clockModel,
    plantLeft,
    plantRight,
  ] = await Promise.all([
    assetLoader.loadHdri('indoor_warm'),
    assetLoader.loadHdri('indoor_night'),
    assetLoader.loadPbrMaterial('wood_floor', { repeat: [3.6, 3.6], color: 0xb99672, roughness: 0.78, metalness: 0.03, normalScale: 0.75 }),
    assetLoader.loadPbrMaterial('plaster_wall', { repeat: [3.2, 1.6], color: 0xc9beae, roughness: 0.90, metalness: 0.0, normalScale: 0.55 }),
    assetLoader.loadPbrMaterial('plaster_wall', { repeat: [3.2, 0.9], color: 0x8f8375, roughness: 0.88, metalness: 0.0, normalScale: 0.50 }),
    assetLoader.loadPbrMaterial('fabric', { repeat: [2.8, 2.2], color: 0x4b5c6e, roughness: 0.94, metalness: 0.0, normalScale: 0.82 }),
    assetLoader.loadPbrMaterial('fabric', { repeat: [2.4, 1.4], color: 0x3f586e, roughness: 0.92, metalness: 0.0, normalScale: 0.85 }),
    assetLoader.loadPbrMaterial('fabric', { repeat: [1.4, 1.4], color: 0xc27b48, roughness: 0.90, metalness: 0.0, normalScale: 0.75 }),
    assetLoader.loadPbrMaterial('wood_floor', { repeat: [1.4, 1.0], color: 0x6e4b32, roughness: 0.84, metalness: 0.0, normalScale: 0.55 }),
    assetLoader.loadModel('nightstand', { targetHeight: 0.66, fallbackBuilder: makeFallbackSideTable }),
    assetLoader.loadModel('lamp', { targetHeight: 0.46, fallbackBuilder: makeFallbackLamp }),
    assetLoader.loadModel('clock', { targetHeight: 0.13, fallbackBuilder: () => new THREE.Group() }),
    assetLoader.loadModel('potted_plant', { targetHeight: 0.94, fallbackBuilder: makeFallbackPlant }),
    assetLoader.loadModel('potted_plant', { targetHeight: 0.50, fallbackBuilder: makeFallbackPlant }),
  ]);

  // 1. Physically Calibrated Lighting (Warm Cozy Living Room <-> Dark Moonlight/Emergency Glow)
  const hemi = new THREE.HemisphereLight(0xffe9d2, 0x2d2a34, 0.72);
  group.add(hemi);

  const overheadKey = new THREE.DirectionalLight(0xfff1dc, 1.28);
  overheadKey.position.set(2.0, 5.6, 4.6);
  overheadKey.castShadow = true;
  overheadKey.shadow.mapSize.set(2048, 2048);
  overheadKey.shadow.camera.left = -4.2;
  overheadKey.shadow.camera.right = 4.2;
  overheadKey.shadow.camera.top = 4.6;
  overheadKey.shadow.camera.bottom = -2.8;
  overheadKey.shadow.camera.near = 0.5;
  overheadKey.shadow.camera.far = 20;
  overheadKey.shadow.bias = -0.0004;
  overheadKey.shadow.normalBias = 0.016;
  group.add(overheadKey);

  const warmFill = new THREE.DirectionalLight(0xffd7a8, 0.45);
  warmFill.position.set(-2.8, 3.4, 3.4);
  group.add(warmFill);

  // Cool moonlight directional light (boosts when lights switch OFF so characters stay crisply legible)
  const moonLight = new THREE.DirectionalLight(0x7ca2e8, 0.0);
  moonLight.position.set(-3.2, 5.0, 4.2);
  group.add(moonLight);

  // Practical side-table lamp warm pool
  const tableLampLight = new THREE.PointLight(0xffb866, 1.15, 5.5, 2.0);
  tableLampLight.position.set(-1.18, 1.16, -1.16);
  group.add(tableLampLight);

  // Subtle cyan emergency/AI power indicator glow near outlet & floor dock
  const robotPowerLight = new THREE.PointLight(0x00d9ff, 0.48, 2.4, 2.0);
  robotPowerLight.position.set(0.68, 0.45, -0.55);
  group.add(robotPowerLight);

  // 2. Architectural Room Shell (PBR wood floor, rug, matte plaster walls, trim, window)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  const rug = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.016, 2.5), rugMat);
  rug.position.set(0.0, 0.008, -0.10);
  rug.receiveShadow = true;
  group.add(rug);

  const backWallUpper = new THREE.Mesh(new THREE.PlaneGeometry(10, 3.4), wallUpperMat);
  backWallUpper.position.set(0, 2.72, -1.75);
  backWallUpper.receiveShadow = true;
  group.add(backWallUpper);

  const backWallLower = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.05), wallLowerMat);
  backWallLower.position.set(0, 0.525, -1.74);
  backWallLower.receiveShadow = true;
  group.add(backWallLower);

  const trimMat = new THREE.MeshStandardMaterial({ color: 0xe2dcd0, roughness: 0.88, metalness: 0.0 });
  const chairRail = new THREE.Mesh(new THREE.BoxGeometry(10, 0.055, 0.05), trimMat);
  chairRail.position.set(0, 1.05, -1.72);
  group.add(chairRail);

  const baseboard = new THREE.Mesh(new THREE.BoxGeometry(10, 0.11, 0.045), trimMat);
  baseboard.position.set(0, 0.055, -1.73);
  group.add(baseboard);

  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(8, 4.5), wallUpperMat);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.position.set(-3.0, 2.25, 1.2);
  leftWall.receiveShadow = true;
  group.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(8, 4.5), wallUpperMat);
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.position.set(3.0, 2.25, 1.2);
  rightWall.receiveShadow = true;
  group.add(rightWall);

  // Apartment Window on back-left wall (shifts from warm daylight tint to moonlit night glass)
  const winGroup = new THREE.Group();
  winGroup.position.set(-1.55, 2.08, -1.71);
  const windowGlassMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    emissive: 0xc2dfff,
    emissiveIntensity: 0.35,
    roughness: 0.4,
  });
  const winPane = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 1.26), windowGlassMat);
  winGroup.add(winPane);

  const moonDisk = new THREE.Mesh(
    new THREE.CircleGeometry(0.11, 20),
    new THREE.MeshStandardMaterial({ color: 0xfff5d6, emissive: 0xffe8b0, emissiveIntensity: 1.2, roughness: 0.4 })
  );
  moonDisk.position.set(-0.20, 0.28, 0.01);
  moonDisk.visible = false;
  winGroup.add(moonDisk);

  const winFrameMat = new THREE.MeshStandardMaterial({ color: 0xdcd6ca, roughness: 0.88, metalness: 0.0 });
  for (const [bw, bh, bd, bx, by] of [
    [1.12, 0.07, 0.07, 0, 0.65],
    [1.12, 0.09, 0.11, 0, -0.65],
    [0.07, 1.34, 0.07, -0.52, 0],
    [0.07, 1.34, 0.07, 0.52, 0],
    [1.02, 0.04, 0.05, 0, 0.02],
    [0.04, 1.26, 0.05, 0, 0],
  ]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), winFrameMat);
    bar.position.set(bx, by, 0.02);
    bar.castShadow = true;
    winGroup.add(bar);
  }
  group.add(winGroup);

  // 3. Editable Wall Sign / Billboard (matte bloom-safe, positioned cleanly above characters)
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 768;
  signCanvas.height = 304;
  drawWallSign(signCanvas, { title: 'AI ASSISTANT v1.0', value: 'FILTER: OFF', alert: false });
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;

  const signSideMat = new THREE.MeshStandardMaterial({ color: 0x262b35, roughness: 0.88, metalness: 0.0 });
  const signFrontMat = new THREE.MeshStandardMaterial({
    map: signTex,
    roughness: 0.90,
    metalness: 0.0,
    emissiveIntensity: 0.0,
  });
  const signMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.56, 0.62, 0.045),
    [signSideMat, signSideMat, signSideMat, signSideMat, signFrontMat, signSideMat]
  );
  signMesh.position.set(0.0, 2.72, -1.68);
  signMesh.castShadow = true;
  signMesh.receiveShadow = true;
  group.add(signMesh);

  // 4. Cozy Modern PBR Sofa against back wall (z = -1.24, completely behind characters at z = 0.18)
  const sofaGroup = new THREE.Group();
  sofaGroup.name = 'living_room_sofa';
  sofaGroup.position.set(-0.08, 0, -1.24);

  const sofaBase = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.24, 0.78), sofaFabricMat);
  sofaBase.position.set(0, 0.24, 0);
  sofaBase.castShadow = true;
  sofaBase.receiveShadow = true;
  sofaGroup.add(sofaBase);

  // 4 tapered wooden sofa legs
  for (const [lx, lz] of [[-0.78, -0.30], [0.78, -0.30], [-0.78, 0.30], [0.78, 0.30]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.022, 0.13, 12), sofaWoodMat);
    leg.position.set(lx, 0.065, lz);
    leg.castShadow = true;
    sofaGroup.add(leg);
  }

  // Seat cushions (two plush segments)
  for (const cx of [-0.41, 0.41]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.79, 0.16, 0.72), sofaFabricMat);
    seat.position.set(cx, 0.43, 0.02);
    seat.castShadow = true;
    seat.receiveShadow = true;
    sofaGroup.add(seat);
  }

  // Backrest & armrests
  const backrest = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.64, 0.20), sofaFabricMat);
  backrest.position.set(0, 0.68, -0.30);
  backrest.castShadow = true;
  backrest.receiveShadow = true;
  sofaGroup.add(backrest);

  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.44, 0.78), sofaFabricMat);
    arm.position.set(side * 0.86, 0.46, 0);
    arm.castShadow = true;
    arm.receiveShadow = true;
    sofaGroup.add(arm);
  }

  // Warm accent throw pillows
  for (const [px, rz] of [[-0.64, 0.16], [0.64, -0.14]]) {
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.30, 0.12), cushionAccentMat);
    pillow.position.set(px, 0.64, -0.13);
    pillow.rotation.z = rz;
    pillow.rotation.x = -0.18;
    pillow.castShadow = true;
    sofaGroup.add(pillow);
  }
  group.add(sofaGroup);

  // 5. CC0 Side Table + Table Lamp (switches OFF with lightsOn) + Clock on left side
  const sideTableGroup = new THREE.Group();
  sideTableGroup.position.set(-1.32, 0, -1.24);
  sideTableGroup.add(sideTableModel);

  const tableBox = new THREE.Box3().setFromObject(sideTableModel);
  const tableTopY = tableBox.max.y > 0.35 ? tableBox.max.y : 0.66;

  lampModel.traverse((child) => {
    if (!child.isMesh || !child.material) return;
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    for (const m of mats) {
      if (typeof m.emissiveIntensity === 'number' && m.emissiveIntensity > 0.35) {
        m.emissiveIntensity = 0.35;
      }
    }
  });
  lampModel.position.set(0.04, tableTopY, -0.04);
  lampModel.rotation.y = 0.45;
  sideTableGroup.add(lampModel);

  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff0d4,
    emissive: new THREE.Color(0xffae42),
    emissiveIntensity: 1.5,
    roughness: 0.3,
  });
  const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 12), lampBulbMat);
  lampBulb.position.set(0.04, tableTopY + 0.34, 0.02);
  sideTableGroup.add(lampBulb);

  clockModel.position.set(-0.14, tableTopY, 0.12);
  clockModel.rotation.y = 0.35;
  sideTableGroup.add(clockModel);
  group.add(sideTableGroup);

  // 6. Visible Wall Power Outlet + Plug + Cord Gag (right-back wall, clearly visible behind Robot!)
  const outletGroup = new THREE.Group();
  outletGroup.name = 'wall_power_outlet';
  outletGroup.position.set(0.98, 0.56, -1.72);

  const plateMat = new THREE.MeshStandardMaterial({ color: 0xe6e4dc, roughness: 0.85, metalness: 0.0 });
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.024), plateMat);
  outletGroup.add(plate);

  const socketMat = new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.8, metalness: 0.0 });
  for (const sy of [0.045, -0.045]) {
    const slotL = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.036, 0.03), socketMat);
    slotL.position.set(-0.028, sy, 0.004);
    const slotR = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.036, 0.03), socketMat);
    slotR.position.set(0.028, sy, 0.004);
    outletGroup.add(slotL, slotR);
  }

  // Outlet Power Status LED (glows cyan when robotPoweredOn, dims red/off when unplugged)
  const outletLedMat = new THREE.MeshStandardMaterial({
    color: 0x00e5ff,
    emissive: new THREE.Color(0x00e5ff),
    emissiveIntensity: 1.6,
    roughness: 0.3,
  });
  const outletLed = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 10), outletLedMat);
  outletLed.position.set(0, 0.095, 0.016);
  outletGroup.add(outletLed);

  // Plug head (shifts out & droops when robotPoweredOn === false)
  const plugMat = new THREE.MeshStandardMaterial({ color: 0x1b2028, roughness: 0.72, metalness: 0.1 });
  const plugGroup = new THREE.Group();
  plugGroup.position.set(0, -0.045, 0.028);
  const plugBody = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.068, 0.055), plugMat);
  plugGroup.add(plugBody);
  const prongMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.8, roughness: 0.3 });
  for (const px of [-0.022, 0.022]) {
    const prong = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.026, 0.038), prongMat);
    prong.position.set(px, 0, -0.038);
    plugGroup.add(prong);
  }
  outletGroup.add(plugGroup);
  group.add(outletGroup);

  // Power cord curving from wall outlet to AI charging pad behind slot_right
  const cordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.98, 0.50, -1.66),
    new THREE.Vector3(0.96, 0.16, -1.42),
    new THREE.Vector3(0.84, 0.025, -0.82),
    new THREE.Vector3(0.56, 0.025, -0.20),
  ]);
  const cordMesh = new THREE.Mesh(
    new THREE.TubeGeometry(cordCurve, 24, 0.014, 8, false),
    plugMat
  );
  cordMesh.castShadow = true;
  group.add(cordMesh);

  // Sleek AI Robot Power/Charging Pad on floor under/behind slot_right (z = -0.12)
  const dockGroup = new THREE.Group();
  dockGroup.position.set(0.46, 0.015, -0.14);
  const dockBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.31, 0.03, 24),
    new THREE.MeshStandardMaterial({ color: 0x222933, roughness: 0.55, metalness: 0.25 })
  );
  dockBase.receiveShadow = true;
  dockGroup.add(dockBase);

  const dockRingMat = new THREE.MeshStandardMaterial({
    color: 0x00d9ff,
    emissive: new THREE.Color(0x00d9ff),
    emissiveIntensity: 1.45,
    roughness: 0.35,
  });
  const dockRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.014, 10, 32), dockRingMat);
  dockRing.rotation.x = Math.PI / 2;
  dockRing.position.y = 0.018;
  dockGroup.add(dockRing);
  group.add(dockGroup);

  // 7. Potted Plants framing corners (far left & far right back, never blocking characters)
  plantLeft.position.set(-1.62, 0, -0.78);
  group.add(plantLeft);

  plantRight.position.set(1.42, 0, -1.16);
  group.add(plantRight);

  let lastSignKey = '';

  return {
    name: 'livingRoom',
    group,
    anchors: LIVING_ROOM_ANCHORS,
    applyMood(scene, rendererApi, props = {}, t = 0) {
      // Support both explicit lightsOn bool and timed lightsOffAtSec cue
      let lightsOn = props.lightsOn !== undefined ? Boolean(props.lightsOn) : true;
      if (typeof props.lightsOffAtSec === 'number' && t >= props.lightsOffAtSec) {
        lightsOn = false;
      }

      // Support both explicit robotPoweredOn bool and timed robotPowerOffAtSec cue
      let robotPoweredOn = props.robotPoweredOn !== undefined ? Boolean(props.robotPoweredOn) : true;
      if (typeof props.robotPowerOffAtSec === 'number' && t >= props.robotPowerOffAtSec) {
        robotPoweredOn = false;
      }

      scene.environment = lightsOn ? envWarm : envNight;
      scene.environmentIntensity = lightsOn ? 0.50 : 0.36;
      scene.background = new THREE.Color(lightsOn ? 0x2b2824 : 0x0b1021);
      scene.backgroundBlurriness = 0;
      scene.backgroundIntensity = 1.0;
      scene.fog = new THREE.FogExp2(lightsOn ? 0x2b2824 : 0x0b1021, 0.018);

      overheadKey.intensity = lightsOn ? 0.88 : 0.14;
      warmFill.intensity = lightsOn ? 0.30 : 0.0;
      tableLampLight.intensity = lightsOn ? 0.78 : 0.0;
      lampBulbMat.emissiveIntensity = lightsOn ? 1.35 : 0.0;
      moonLight.intensity = lightsOn ? 0.0 : 1.05;
      hemi.intensity = lightsOn ? 0.62 : 0.42;

      windowGlassMat.color.setHex(lightsOn ? 0xdbeafe : 0x0a132b);
      windowGlassMat.emissive.setHex(lightsOn ? 0xc2dfff : 0x1e3a6e);
      windowGlassMat.emissiveIntensity = lightsOn ? 0.35 : 0.55;
      moonDisk.visible = !lightsOn;

      // Robot power / unplugged gag visuals
      if (robotPoweredOn) {
        plugGroup.position.set(0, -0.045, 0.028);
        plugGroup.rotation.set(0, 0, 0);
        outletLedMat.color.setHex(0x00e5ff);
        outletLedMat.emissive.setHex(0x00e5ff);
        outletLedMat.emissiveIntensity = 1.6;
        dockRingMat.color.setHex(0x00d9ff);
        dockRingMat.emissive.setHex(0x00d9ff);
        dockRingMat.emissiveIntensity = 1.45;
        robotPowerLight.intensity = lightsOn ? 0.35 : 0.85;
      } else {
        // Plug yanked out and dangling!
        plugGroup.position.set(0.05, -0.15, 0.14);
        plugGroup.rotation.set(0.75, 0.25, -0.35);
        outletLedMat.color.setHex(0x3a2024);
        outletLedMat.emissive.setHex(0x551111);
        outletLedMat.emissiveIntensity = 0.15;
        dockRingMat.color.setHex(0x2d3748);
        dockRingMat.emissive.setHex(0x000000);
        dockRingMat.emissiveIntensity = 0.0;
        robotPowerLight.intensity = 0.0;
      }

      // Editable Wall Sign
      const signTitle = props.signTitle ?? 'AI ASSISTANT v1.0';
      const signValue = props.signValue ?? 'FILTER: OFF';
      const signAlert = Boolean(props.signAlert);
      const signKey = `${signTitle}|${signValue}|${signAlert}`;
      if (signKey !== lastSignKey) {
        drawWallSign(signCanvas, { title: signTitle, value: signValue, alert: signAlert });
        signTex.needsUpdate = true;
        lastSignKey = signKey;
      }

      rendererApi.configure({
        exposure: lightsOn ? 0.90 : 0.90,
        bloomStrength: lightsOn ? 0.18 : 0.26,
        bloomThreshold: 1.22,
        bloomRadius: 0.26,
        vignetteDarkness: lightsOn ? 0.18 : 0.26,
        gtaoIntensity: 0.56,
      });
    },
    update() {},
  };
}
