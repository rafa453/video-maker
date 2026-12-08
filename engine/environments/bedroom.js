import * as THREE from 'three';
import { createBrainArchivePod } from './brainArchive.js';

/**
 * Photorealistic 3D Bedroom Environment
 * - Clean modern low-profile PBR wood + fabric bed (ZERO canopy posts, ZERO footboard, ZERO camera obstruction)
 * - CC0 .glb props: nightstand.glb, lamp.glb, potted_plant.glb
 * - CC0 PBR maps: wood_floor, plaster_wall, fabric
 * - CC0 HDRIs: indoor_warm (lamp ON) & indoor_night (lamp OFF)
 * - Fixed collision-free Anchor Slots + interactive gag props (wall sign, LED clock, lamp toggle, Brain Archive pod)
 */

export const BEDROOM_ANCHORS = {
  slot_bed: { x: -0.08, y: 0.18, z: -0.44, eyeY: 1.06 },
  slot_left: { x: -1.18, y: 0.0, z: 0.55, eyeY: 1.15 },
  slot_center: { x: 0.0, y: 0.0, z: 0.95, eyeY: 1.15 },
  slot_right: { x: 1.05, y: 0.0, z: 0.65, eyeY: 1.15 },
};

function drawSafetySign(canvas, { title = 'DAYS WITHOUT', subtitle = 'OVERTHINKING', value = '4', alert = false } = {}) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#E8E5DC';
  ctx.fillRect(0, 0, 512, 384);
  ctx.strokeStyle = '#1E222A';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, 494, 366);

  ctx.fillStyle = '#E5B92E';
  ctx.fillRect(18, 18, 476, 128);
  ctx.fillStyle = '#181A20';
  ctx.font = '900 40px "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 60);
  ctx.fillText(subtitle, 256, 108);

  ctx.fillStyle = '#E8E8E8';
  ctx.strokeStyle = '#252A34';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(166, 166, 180, 186, 14);
  ctx.fill();
  ctx.stroke();

  const isZero = String(value) === '0' || alert;
  ctx.fillStyle = isZero ? '#D92B2B' : '#1B2230';
  ctx.font = '900 142px "Arial Black", sans-serif';
  ctx.fillText(String(value), 256, 266);

  ctx.strokeStyle = 'rgba(20,24,32,0.28)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(170, 258);
  ctx.lineTo(342, 258);
  ctx.stroke();
}

function drawClockLED(canvas, timeText, isAlert, colonDim = false) {
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0B0E14';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#2A3142';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);

  const str = String(timeText || '10:00 PM');
  const maxW = canvas.width - 28;
  let fontSize = 54;
  while (fontSize > 34) {
    ctx.font = `900 ${fontSize}px "Consolas", "Arial Black", monospace`;
    if (ctx.measureText(str).width <= maxW) break;
    fontSize -= 2;
  }
  ctx.font = `900 ${fontSize}px "Consolas", "Arial Black", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const baseColor = isAlert ? '#FF3232' : '#FFA834';
  const glowColor = isAlert ? '#FF2222' : '#FF9922';
  ctx.shadowColor = glowColor;
  ctx.shadowBlur = 14;

  // Always keep the ':' colon clearly visible (subtle brightness pulse when blinking, never erased)
  if (colonDim && str.includes(':')) {
    const colonIdx = str.indexOf(':');
    const left = str.slice(0, colonIdx);
    const right = str.slice(colonIdx + 1);
    const totalW = ctx.measureText(str).width;
    const leftW = ctx.measureText(left).width;
    const colonW = ctx.measureText(':').width;
    const startX = canvas.width * 0.5 - totalW * 0.5;
    ctx.textAlign = 'left';
    ctx.fillStyle = baseColor;
    ctx.fillText(left, startX, canvas.height * 0.54);
    ctx.fillText(right, startX + leftW + colonW, canvas.height * 0.54);
    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.fillText(':', startX + leftW, canvas.height * 0.54);
    ctx.restore();
  } else {
    ctx.fillStyle = baseColor;
    ctx.fillText(str, canvas.width * 0.5, canvas.height * 0.54);
  }
  ctx.shadowBlur = 0;
}

function makeVolumetricBeamTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, 'rgba(170, 200, 255, 0.36)');
  g.addColorStop(0.55, 'rgba(135, 175, 255, 0.14)');
  g.addColorStop(1.0, 'rgba(110, 155, 255, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 512);

  ctx.globalCompositeOperation = 'destination-in';
  const gh = ctx.createLinearGradient(0, 0, 256, 0);
  gh.addColorStop(0.0, 'rgba(0,0,0,0)');
  gh.addColorStop(0.22, 'rgba(0,0,0,1)');
  gh.addColorStop(0.78, 'rgba(0,0,0,1)');
  gh.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = gh;
  ctx.fillRect(0, 0, 256, 512);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export async function createBedroomEnvironment(assetLoader) {
  const group = new THREE.Group();
  group.name = 'env_bedroom';

  const [
    envWarm,
    envNight,
    floorMat,
    wallUpperMat,
    wallLowerMat,
    rugMat,
    bedWoodMat,
    headboardUpholsteryMat,
    mattressMat,
    duvetMat,
    sheetCuffMat,
    pillowMat,
    nightstandModel,
    lampModel,
    plantModel,
  ] = await Promise.all([
    assetLoader.loadHdri('indoor_warm'),
    assetLoader.loadHdri('indoor_night'),
    assetLoader.loadPbrMaterial('wood_floor', { repeat: [3.2, 3.2], roughness: 0.72, metalness: 0.04, normalScale: 0.8 }),
    assetLoader.loadPbrMaterial('plaster_wall', { repeat: [3.0, 1.5], color: 0x5c7399, roughness: 0.88, normalScale: 0.55 }),
    assetLoader.loadPbrMaterial('plaster_wall', { repeat: [3.0, 0.8], color: 0x3b5073, roughness: 0.84, normalScale: 0.5 }),
    assetLoader.loadPbrMaterial('fabric', { repeat: [2.5, 2.0], color: 0x334b70, roughness: 0.94, normalScale: 0.8 }),
    assetLoader.loadPbrMaterial('wood_floor', { repeat: [1.6, 1.2], color: 0x7c5338, roughness: 0.84, metalness: 0.0, normalScale: 0.55 }),
    assetLoader.loadPbrMaterial('fabric', { repeat: [1.8, 1.0], color: 0x45536b, roughness: 0.92, normalScale: 0.75 }),
    assetLoader.loadPbrMaterial('fabric', { repeat: [2.0, 2.4], color: 0xd8dee8, roughness: 0.88, normalScale: 0.65 }),
    assetLoader.loadPbrMaterial('fabric', { repeat: [2.4, 2.4], color: 0x3866ad, roughness: 0.86, normalScale: 0.85 }),
    assetLoader.loadPbrMaterial('fabric', { repeat: [2.2, 0.6], color: 0x86aad8, roughness: 0.84, normalScale: 0.65 }),
    assetLoader.loadPbrMaterial('fabric', { repeat: [1.6, 1.4], color: 0xe2e6ee, roughness: 0.88, normalScale: 0.6 }),
    assetLoader.loadModel('nightstand', { targetHeight: 0.68, fallbackBuilder: makeFallbackNightstand }),
    assetLoader.loadModel('lamp', { targetHeight: 0.48, fallbackBuilder: makeFallbackLamp }),
    assetLoader.loadModel('potted_plant', { targetHeight: 0.62, fallbackBuilder: () => new THREE.Group() }),
  ]);

  // 1. Physically Calibrated Motivated Lights
  const hemi = new THREE.HemisphereLight(0x9fb8f0, 0x261d2c, 0.55);
  group.add(hemi);

  const moonDirLight = new THREE.DirectionalLight(0x8ca4d8, 1.15);
  moonDirLight.position.set(-2.8, 6.2, 5.8);
  moonDirLight.castShadow = true;
  moonDirLight.shadow.mapSize.set(2048, 2048);
  moonDirLight.shadow.camera.left = -4.2;
  moonDirLight.shadow.camera.right = 4.2;
  moonDirLight.shadow.camera.top = 4.6;
  moonDirLight.shadow.camera.bottom = -2.8;
  moonDirLight.shadow.camera.near = 0.5;
  moonDirLight.shadow.camera.far = 22;
  moonDirLight.shadow.bias = -0.0004;
  moonDirLight.shadow.normalBias = 0.016;
  group.add(moonDirLight);

  const rimLight = new THREE.DirectionalLight(0x5a709e, 0.0);
  rimLight.position.set(4.5, 4.0, -3.5);
  group.add(rimLight);

  const lampLight = new THREE.PointLight(0xffb866, 1.7, 7.5, 2.0);
  lampLight.position.set(0.72, 1.24, -0.35);
  lampLight.castShadow = true;
  lampLight.shadow.mapSize.set(1024, 1024);
  lampLight.shadow.bias = -0.0006;
  group.add(lampLight);

  const warmBounceLight = new THREE.DirectionalLight(0xffdcb0, 0.60);
  warmBounceLight.position.set(2.6, 4.0, 3.6);
  group.add(warmBounceLight);

  const clockRedGlow = new THREE.PointLight(0xff2626, 0, 0.45, 2.0);
  clockRedGlow.position.set(0.52, 0.78, -0.32);
  group.add(clockRedGlow);

  // 2. Architectural Room Shell (PBR wood floor, PBR plaster walls, PBR rug)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  const rug = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.018, 2.1), rugMat);
  rug.position.set(0.0, 0.009, 0.60);
  rug.receiveShadow = true;
  group.add(rug);

  const backWallUpper = new THREE.Mesh(new THREE.BoxGeometry(9.0, 3.5, 0.18), wallUpperMat);
  backWallUpper.position.set(0, 2.58, -1.24);
  backWallUpper.receiveShadow = true;
  group.add(backWallUpper);

  const backWallLower = new THREE.Mesh(new THREE.BoxGeometry(9.0, 1.05, 0.21), wallLowerMat);
  backWallLower.position.set(0, 0.525, -1.23);
  backWallLower.receiveShadow = true;
  group.add(backWallLower);

  const chairRail = new THREE.Mesh(
    new THREE.BoxGeometry(9.0, 0.065, 0.24),
    new THREE.MeshStandardMaterial({ color: 0xd6d0c4, roughness: 0.88, metalness: 0.0 })
  );
  chairRail.position.set(0, 1.06, -1.22);
  chairRail.receiveShadow = true;
  group.add(chairRail);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4.5, 8.0), wallUpperMat);
  leftWall.position.set(-2.20, 2.25, 1.2);
  leftWall.receiveShadow = true;
  group.add(leftWall);

  // Moonlit Night Window on Left-Back Wall (shifted cleanly clear of far-left 9:16 edge above headboard)
  const winGroup = new THREE.Group();
  winGroup.position.set(-1.72, 1.90, -1.12);
  const nightPane = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.25), new THREE.MeshBasicMaterial({ color: 0x070d22 }));
  winGroup.add(nightPane);

  const moonDisk = new THREE.Mesh(
    new THREE.CircleGeometry(0.13, 24),
    new THREE.MeshStandardMaterial({ color: 0xfff5d6, emissive: 0xffe8b0, emissiveIntensity: 1.35, roughness: 0.4 })
  );
  moonDisk.position.set(-0.18, 0.28, 0.01);
  winGroup.add(moonDisk);
  for (const [sx, sy, sr] of [[0.22, 0.36, 0.018], [0.10, 0.05, 0.014], [-0.26, -0.18, 0.015], [0.28, -0.22, 0.016]]) {
    const st = new THREE.Mesh(new THREE.CircleGeometry(sr, 8), new THREE.MeshBasicMaterial({ color: 0xdce8ff }));
    st.position.set(sx, sy, 0.01);
    winGroup.add(st);
  }
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xd8d3c8, roughness: 0.88, metalness: 0.0 });
  for (const [bw, bh, bd, bx, by] of [
    [1.05, 0.07, 0.08, 0, 0.63],
    [1.05, 0.09, 0.12, 0, -0.63],
    [0.07, 1.30, 0.08, -0.49, 0],
    [0.07, 1.30, 0.08, 0.49, 0],
    [0.96, 0.04, 0.06, 0, 0.02],
    [0.04, 1.24, 0.06, 0, 0],
  ]) {
    const bm = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), frameMat);
    bm.position.set(bx, by, 0.02);
    bm.castShadow = true;
    winGroup.add(bm);
  }
  group.add(winGroup);

  const moonBeam = new THREE.Mesh(
    new THREE.PlaneGeometry(1.65, 3.3),
    new THREE.MeshBasicMaterial({
      map: makeVolumetricBeamTexture(),
      transparent: true,
      opacity: 0.10,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  moonBeam.position.set(-0.55, 1.42, -0.15);
  moonBeam.rotation.z = -0.46;
  moonBeam.rotation.y = 0.25;
  moonBeam.userData.excludeFromAO = true;
  group.add(moonBeam);

  // 3. Interactive Gag Wall Sign ("DAYS WITHOUT OVERTHINKING: 4 -> 0")
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 512;
  signCanvas.height = 384;
  drawSafetySign(signCanvas, { value: '4' });
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const signMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.82, 0.62, 0.04),
    [
      new THREE.MeshStandardMaterial({ color: 0x232730 }),
      new THREE.MeshStandardMaterial({ color: 0x232730 }),
      new THREE.MeshStandardMaterial({ color: 0x232730 }),
      new THREE.MeshStandardMaterial({ color: 0x232730 }),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.92, metalness: 0.0, emissiveIntensity: 0, toneMapped: true }),
      new THREE.MeshStandardMaterial({ color: 0x232730 }),
    ]
  );
  signMesh.position.set(0.64, 1.88, -1.12);
  signMesh.castShadow = true;
  group.add(signMesh);

  // 4. Clean Modern Low-Profile PBR Bed (simple wooden headboard behind character, ZERO footboard/posts/bars)
  // Shifted slightly left (x = -0.24, width = 1.28m -> right edge +0.40) so nightstand + LED clock stay cleanly inside 9:16 right margin
  const modernBed = new THREE.Group();
  modernBed.name = 'modern_low_profile_bed';
  modernBed.position.set(-0.24, 0, 0.0);

  // Simple modern wooden headboard strictly behind the character (z = -1.04)
  const headboardFrame = new THREE.Mesh(new THREE.BoxGeometry(1.28, 1.16, 0.08), bedWoodMat);
  headboardFrame.position.set(0, 0.58, -1.04);
  headboardFrame.castShadow = true;
  headboardFrame.receiveShadow = true;
  modernBed.add(headboardFrame);

  const headboardTopRail = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.055, 0.105), bedWoodMat);
  headboardTopRail.position.set(0, 1.175, -1.04);
  headboardTopRail.castShadow = true;
  modernBed.add(headboardTopRail);

  const headboardInset = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.62, 0.04), headboardUpholsteryMat);
  headboardInset.position.set(0, 0.80, -0.99);
  headboardInset.receiveShadow = true;
  modernBed.add(headboardInset);

  // Low-profile wooden platform base (open front, NO footboard)
  const platformBase = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.22, 1.98), bedWoodMat);
  platformBase.position.set(0, 0.23, -0.02);
  platformBase.castShadow = true;
  platformBase.receiveShadow = true;
  modernBed.add(platformBase);

  // 4 short tapered corner legs
  for (const [lx, lz] of [[-0.56, -0.94], [0.56, -0.94], [-0.56, 0.90], [0.56, 0.90]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.026, 0.12, 12), bedWoodMat);
    leg.position.set(lx, 0.06, lz);
    leg.castShadow = true;
    modernBed.add(leg);
  }

  // PBR fabric mattress
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.20, 0.22, 1.90), mattressMat);
  mattress.position.set(0, 0.45, -0.02);
  mattress.castShadow = true;
  mattress.receiveShadow = true;
  modernBed.add(mattress);

  // Two plump PBR fabric pillows leaning softly against the headboard behind stickman (z = -0.78)
  for (const px of [-0.28, 0.28]) {
    const pil = new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 18), pillowMat);
    pil.scale.set(1.06, 0.50, 0.62);
    pil.position.set(px, 0.66, -0.78);
    pil.rotation.x = -0.22;
    pil.castShadow = true;
    pil.receiveShadow = true;
    modernBed.add(pil);
  }

  // Sculpted PBR fabric duvet blanket cleanly in FRONT of slot_bed (z = -0.44) for real 3D depth occlusion
  const duvet = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.24, 1.32), duvetMat);
  duvet.position.set(0, 0.56, 0.30);
  duvet.castShadow = true;
  duvet.receiveShadow = true;
  modernBed.add(duvet);

  // Soft side drapes on duvet edges for photorealistic bedding silhouette
  for (const side of [-1, 1]) {
    const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 1.32, 16), duvetMat);
    drape.rotation.x = Math.PI / 2;
    drape.position.set(side * 0.62, 0.54, 0.30);
    drape.castShadow = true;
    drape.receiveShadow = true;
    modernBed.add(drape);
  }

  const sheetCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 1.28, 24), sheetCuffMat);
  sheetCuff.rotation.z = Math.PI / 2;
  sheetCuff.position.set(0, 0.67, -0.34);
  sheetCuff.castShadow = true;
  sheetCuff.receiveShadow = true;
  modernBed.add(sheetCuff);

  group.add(modernBed);

  // 5. CC0 Nightstand + Warm Bedside Lamp + Unobstructed Digital LED Clock cleanly inside right margin on ALL bed camera presets
  const standGroup = new THREE.Group();
  standGroup.position.set(0.66, 0, -0.52);
  standGroup.add(nightstandModel);

  lampModel.position.set(0.08, 0.68, -0.08);
  lampModel.rotation.y = -0.55;
  standGroup.add(lampModel);

  // Warm glowing practical bulb sphere tucked under the CC0 lamp shade (> 1.2 emissive so it blooms cleanly when ON)
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff0d4,
    emissive: new THREE.Color(0xffae42),
    emissiveIntensity: 1.8,
    roughness: 0.3,
  });
  const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.048, 16, 12), bulbMat);
  lampBulb.position.set(-0.02, 1.06, -0.01);
  standGroup.add(lampBulb);

  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4ac3a, metalness: 0.78, roughness: 0.26 });
  const pullChainGroup = new THREE.Group();
  pullChainGroup.position.set(-0.05, 1.02, 0.01);
  const chainCord = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.16, 8), brassMat);
  chainCord.position.set(0, -0.08, 0);
  const chainBead = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), brassMat);
  chainBead.position.set(0, -0.165, 0);
  pullChainGroup.add(chainCord, chainBead);
  standGroup.add(pullChainGroup);

  // Modern digital LED bedside clock placed at world (0.52, 0.75, -0.42), width 0.26m -> spans x = [0.39, 0.65]
  // Guarantees generous right-margin clearance even in tightest closeup_face (fov=48, right edge +0.77)
  const clockCanvas = document.createElement('canvas');
  clockCanvas.width = 320;
  clockCanvas.height = 128;
  drawClockLED(clockCanvas, '10:00 PM', false, false);
  const clockTex = new THREE.CanvasTexture(clockCanvas);
  clockTex.colorSpace = THREE.SRGBColorSpace;
  const clockFaceMat = new THREE.MeshStandardMaterial({
    map: clockTex,
    emissiveMap: clockTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 1.35,
    roughness: 0.25,
  });
  const clockMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.13, 0.10),
    [
      new THREE.MeshStandardMaterial({ color: 0x1a1e26, roughness: 0.4 }),
      new THREE.MeshStandardMaterial({ color: 0x1a1e26, roughness: 0.4 }),
      new THREE.MeshStandardMaterial({ color: 0x1a1e26, roughness: 0.4 }),
      new THREE.MeshStandardMaterial({ color: 0x1a1e26, roughness: 0.4 }),
      clockFaceMat,
      new THREE.MeshStandardMaterial({ color: 0x1a1e26, roughness: 0.4 }),
    ]
  );
  clockMesh.position.set(-0.14, 0.75, 0.10);
  clockMesh.rotation.y = -0.18;
  clockMesh.castShadow = true;
  standGroup.add(clockMesh);

  group.add(standGroup);

  // CC0 potted plant in far left corner for lived-in photorealistic depth
  plantModel.position.set(-1.55, 0, -0.78);
  group.add(plantModel);

  // 6. Attachable 3D Cutaway Brain Archive Pod (cleanly positioned clear of hero face & inside 9:16 margin!)
  const brainPodCtrl = createBrainArchivePod();
  brainPodCtrl.pod.position.set(0.38, 1.74, -0.08);
  brainPodCtrl.pod.scale.setScalar(0.0001);
  group.add(brainPodCtrl.pod);
  group.add(brainPodCtrl.thoughtTrail);

  let lastSignKey = '';
  let lastClockKey = '';
  let lastScreenKey = '';

  return {
    name: 'bedroom',
    group,
    anchors: BEDROOM_ANCHORS,
    brainPodCtrl,
    applyMood(scene, rendererApi, props = {}, t = 0, camera = null) {
      const lampOn = props.lampOn !== undefined ? Boolean(props.lampOn) : true;

      scene.environment = lampOn ? envWarm : envNight;
      scene.environmentIntensity = lampOn ? 0.60 : 0.45;
      scene.background = new THREE.Color(lampOn ? 0x222c46 : 0x0e1429);
      scene.backgroundBlurriness = 0;
      scene.backgroundIntensity = 1.0;
      scene.fog = new THREE.FogExp2(lampOn ? 0x202a42 : 0x0e1429, 0.022);

      lampLight.intensity = lampOn ? 1.7 : 0.0;
      warmBounceLight.intensity = lampOn ? 0.60 : 0.0;
      bulbMat.emissiveIntensity = lampOn ? 1.35 : 0.0;
      rimLight.intensity = 0.0;
      moonBeam.visible = !lampOn;
      moonDirLight.intensity = lampOn ? 0.55 : 1.15;
      hemi.intensity = lampOn ? 0.62 : 0.58;

      // Wall gag sign
      signMesh.visible = props.signVisible !== undefined ? Boolean(props.signVisible) : true;
      const signKey = `${props.signTitle || ''}|${props.signSubtitle || ''}|${props.signValue ?? 4}`;
      if (signKey !== lastSignKey) {
        drawSafetySign(signCanvas, {
          title: props.signTitle || 'DAYS WITHOUT',
          subtitle: props.signSubtitle || 'OVERTHINKING',
          value: props.signValue ?? '4',
          alert: Boolean(props.signAlert),
        });
        signTex.needsUpdate = true;
        lastSignKey = signKey;
      }

      // Bedside digital LED clock (keep ':' colon clearly visible at all times)
      const clockTime = props.clockTime || '10:00 PM';
      const clockAlert = Boolean(props.clockAlert);
      const colonDim = Boolean(props.clockBlinkColon && Math.floor(t * 2) % 2 === 1);
      const clockKey = `${clockTime}|${clockAlert}|${colonDim}`;
      if (clockKey !== lastClockKey) {
        drawClockLED(clockCanvas, clockTime, clockAlert, colonDim);
        clockTex.needsUpdate = true;
        lastClockKey = clockKey;
      }
      clockRedGlow.intensity = clockAlert ? 0.45 : 0.0;
      clockFaceMat.emissiveIntensity = clockAlert ? 1.65 : 1.30;

      // Lamp pull-chain animation
      const tug = props.pullChainTug || 0;
      const swing = props.pullChainSwing || 0;
      pullChainGroup.position.y = 1.02 - tug * 0.06;
      pullChainGroup.rotation.z = swing;

      // Brain Archive Cutaway Pod state
      const podVisible = Boolean(props.brainPodVisible);
      const podScale = podVisible ? Math.max(0.0001, props.brainPodScale ?? 0.92) : 0.0001;
      brainPodCtrl.pod.visible = podVisible;
      brainPodCtrl.pod.scale.setScalar(podScale);
      brainPodCtrl.pod.position.set(0.38, 1.74 + Math.sin(t * 3.5) * 0.014, -0.08);
      if (camera && podVisible) {
        brainPodCtrl.pod.lookAt(camera.position.x, 1.74, camera.position.z);
      }
      brainPodCtrl.thoughtTrail.visible = Boolean(props.thoughtTrailVisible ?? podVisible);
      brainPodCtrl.podLight.intensity = podVisible && podScale > 0.1 ? 0.55 : 0.0;
      brainPodCtrl.setButtonPressed(Boolean(props.brainButtonPressed));

      if (podVisible) {
        const sOpts = {
          header: props.brainHeader || 'BRAIN ARCHIVE // 2021',
          idleTitle: props.brainIdleTitle || 'CRINGE FILE READY',
          triggeredTitle: props.brainTriggeredTitle || 'REPLAYING CRINGE!',
          subtitle: props.brainSubtitle || 'STRANGER WAVE (2021)',
          footer: props.brainFooter || 'SLEEP INHIBIT: ACTIVE',
          triggered: Boolean(props.brainButtonPressed),
        };
        const skey = JSON.stringify(sOpts);
        if (skey !== lastScreenKey) {
          brainPodCtrl.setScreen(sOpts);
          lastScreenKey = skey;
        }
        if (props.brainOperatorState) {
          brainPodCtrl.operator.applyState(props.brainOperatorState);
        }
      }

      rendererApi.configure({
        exposure: lampOn ? 0.98 : 0.96,
        bloomStrength: 0.28,
        bloomThreshold: 1.15,
        bloomRadius: 0.30,
        vignetteDarkness: lampOn ? 0.18 : 0.24,
        gtaoIntensity: 0.58,
      });
    },
    update() {},
  };
}

function makeFallbackBed() {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x54321b, roughness: 0.65 });
  const hb = new THREE.Mesh(new THREE.BoxGeometry(1.54, 1.28, 0.11), wood);
  hb.position.set(0, 0.64, -0.84);
  hb.castShadow = true;
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.50, 0.36, 1.95), wood);
  base.position.set(0, 0.22, 0.12);
  base.castShadow = true;
  const mat = new THREE.Mesh(new THREE.BoxGeometry(1.40, 0.24, 1.86), new THREE.MeshStandardMaterial({ color: 0xe6ebf5, roughness: 0.85 }));
  mat.position.set(0, 0.48, 0.12);
  g.add(hb, base, mat);
  return g;
}

function makeFallbackNightstand() {
  const g = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.68, 0.48),
    new THREE.MeshStandardMaterial({ color: 0x54321b, roughness: 0.65 })
  );
  box.position.y = 0.34;
  box.castShadow = true;
  box.receiveShadow = true;
  g.add(box);
  return g;
}

function makeFallbackLamp() {
  const g = new THREE.Group();
  const brass = new THREE.MeshStandardMaterial({ color: 0xd4ac3a, metalness: 0.72, roughness: 0.28 });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.36, 16), brass);
  stem.position.y = 0.18;
  const shade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.20, 0.22, 24, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xfff0d4, roughness: 0.55, side: THREE.DoubleSide })
  );
  shade.position.y = 0.38;
  g.add(stem, shade);
  return g;
}

function makeFallbackClock() {
  const g = new THREE.Group();
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.04, 16),
    new THREE.MeshStandardMaterial({ color: 0x262c38, roughness: 0.4 })
  );
  m.rotation.x = Math.PI / 2;
  m.position.y = 0.06;
  g.add(m);
  return g;
}
