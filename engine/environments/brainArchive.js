import * as THREE from 'three';
import { StickmanRig } from '../stickmanRig.js';

/**
 * Brain Archive Environment & Reusable 3D Cutaway Thought-Control Pod
 * - Standalone environment: photorealistic control room with CC0 console_desk.glb & console_panel.glb + PBR materials
 * - Embeddable cutaway pod (createBrainArchivePod): cleanly framed 9:16 thought-bubble pod for bedroom flashbacks
 */

export const BRAIN_ARCHIVE_ANCHORS = {
  slot_left: { x: -0.85, y: 0.0, z: 0.45, eyeY: 1.15 },
  slot_center: { x: 0.0, y: 0.0, z: 0.45, eyeY: 1.15 },
  slot_right: { x: 0.85, y: 0.0, z: 0.45, eyeY: 1.15 },
  // Positioned BEHIND consoleDesk on a raised operator platform so mini operator's full head,
  // expression, shoulders, and button_slam arm motion clear the tabletop cleanly
  slot_console: { x: -0.28, y: 0.34, z: -0.72, eyeY: 1.38 },
};

function fitFontToWidth(ctx, text, maxWidth, startSize, minSize, fontBuilder) {
  let size = startSize;
  const str = String(text || '');
  while (size > minSize) {
    ctx.font = fontBuilder(size);
    if (ctx.measureText(str).width <= maxWidth) break;
    size -= 1;
  }
  ctx.font = fontBuilder(size);
  return size;
}

export function drawBrainScreenCanvas(canvas, options = {}) {
  const {
    header = 'BRAIN ARCHIVE // 2021',
    idleTitle = 'CRINGE FILE READY',
    triggeredTitle = 'REPLAYING CRINGE!',
    subtitle = 'STRANGER WAVE (2021)',
    footer = 'SLEEP INHIBIT: ACTIVE',
    triggered = false,
  } = options;

  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0C1626';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#3C5B88';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);

  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#7FB6FF';
  fitFontToWidth(ctx, header, canvas.width - 48, 24, 14, (s) => `900 ${s}px "Consolas", sans-serif`);
  ctx.textAlign = 'left';
  ctx.fillText(header, 24, 34);

  const boxX = 24;
  const boxY = 58;
  const boxW = canvas.width - 48; // 464
  const boxH = 146;
  const innerMaxW = boxW - 56; // 408px -> generous 28px horizontal padding inside neon border

  ctx.fillStyle = triggered ? '#FF3B3B' : '#2AF598';
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxW, boxH, 14);
  ctx.strokeStyle = triggered ? '#FF5252' : '#2AF598';
  ctx.lineWidth = 7;
  ctx.stroke();

  const activeTitle = triggered ? triggeredTitle : idleTitle;
  fitFontToWidth(ctx, activeTitle, innerMaxW, 37, 16, (s) => `900 ${s}px "Arial Black", sans-serif`);
  ctx.textAlign = 'center';
  ctx.fillText(activeTitle, canvas.width * 0.5, boxY + 50);

  ctx.fillStyle = '#FFFFFF';
  fitFontToWidth(ctx, subtitle, innerMaxW, 27, 15, (s) => `900 ${s}px "Arial Black", sans-serif`);
  ctx.fillText(subtitle, canvas.width * 0.5, boxY + 104);

  ctx.fillStyle = '#FFB84D';
  fitFontToWidth(ctx, footer, canvas.width - 56, 22, 13, (s) => `bold ${s}px "Consolas", monospace`);
  ctx.fillText(footer, canvas.width * 0.5, 240);
}

/**
 * Reusable 3D Cutaway Thought-Control Pod (fits cleanly inside 9:16 top-right clear of protagonist's face).
 */
export function createBrainArchivePod() {
  const pod = new THREE.Group();
  pod.name = 'brain_archive_pod';

  // Scaled cutaway shell (radius 0.36m -> guarantees generous right margin in 9:16)
  const podShell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.36, 0.52, 32, 1, false, Math.PI * 0.55, Math.PI * 0.90),
    new THREE.MeshStandardMaterial({
      color: 0x222d40,
      metalness: 0.52,
      roughness: 0.38,
      side: THREE.DoubleSide,
    })
  );
  podShell.position.set(0, 0.03, 0.0);
  podShell.userData.excludeFromAO = true;
  pod.add(podShell);

  // Emissive cyan neon rim ring (> 1.2 so only explicitly emissive neon glows under HDR bloom)
  const podRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.365, 0.017, 14, 44),
    new THREE.MeshStandardMaterial({
      color: 0x67aef7,
      emissive: 0x2a88ff,
      emissiveIntensity: 1.5,
      metalness: 0.3,
      roughness: 0.3,
    })
  );
  podRim.position.set(0, 0.03, 0.02);
  podRim.userData.excludeFromAO = true;
  pod.add(podRim);

  const podFloor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.32, 0.045, 32),
    new THREE.MeshStandardMaterial({ color: 0x3f4c66, metalness: 0.42, roughness: 0.46 })
  );
  podFloor.position.set(0, -0.23, 0.0);
  podFloor.userData.excludeFromAO = true;
  pod.add(podFloor);

  // Monitor mounted high inside pod (y = +0.13) so mini operator below NEVER overlaps text
  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = 512;
  screenCanvas.height = 280;
  drawBrainScreenCanvas(screenCanvas, {});
  const screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;

  const screenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.44, 0.24),
    new THREE.MeshBasicMaterial({ map: screenTex })
  );
  screenMesh.position.set(0.0, 0.135, -0.14);
  screenMesh.userData.excludeFromAO = true;
  pod.add(screenMesh);

  // Console desk + Big Red Button
  const deskMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.25, 0.12, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x2c3445, metalness: 0.4, roughness: 0.48 })
  );
  deskMesh.position.set(0.10, -0.16, 0.10);
  deskMesh.userData.excludeFromAO = true;
  pod.add(deskMesh);

  const redBtn = new THREE.Mesh(
    new THREE.CylinderGeometry(0.046, 0.052, 0.036, 20),
    new THREE.MeshStandardMaterial({
      color: 0xe62626,
      emissive: 0xd91b1b,
      emissiveIntensity: 0.65,
      roughness: 0.28,
    })
  );
  redBtn.position.set(0.10, -0.088, 0.10);
  redBtn.userData.excludeFromAO = true;
  pod.add(redBtn);

  // Mini 2D "BRAIN" Operator Stickman scaled cleanly to 0.32m (head stays below monitor edge!)
  const operator = new StickmanRig({
    id: 'brain_operator',
    shirtColor: '#EAEFF7',
    hairColor: '#2B221E',
    hairStyle: 'headset',
    collarType: 'vest',
    badgeText: 'BRAIN',
    worldHeight: 0.32,
    emissiveIntensity: 0,
  });
  operator.mesh.position.set(-0.105, -0.21, 0.08);
  pod.add(operator.mesh);

  const podLight = new THREE.PointLight(0x88ccff, 0, 1.8, 2.0);
  podLight.position.set(0.0, 0.14, 0.44);
  pod.add(podLight);

  // Thought-bubble trail spheres placed cleanly in open air between hero upper-right hair & pod rim
  const thoughtTrail = new THREE.Group();
  thoughtTrail.name = 'thought_trail';
  for (const [bx, by, bz, br] of [
    [0.08, 1.50, -0.28, 0.024],
    [0.16, 1.58, -0.19, 0.036],
  ]) {
    const bub = new THREE.Mesh(
      new THREE.SphereGeometry(br, 18, 14),
      new THREE.MeshStandardMaterial({
        color: 0xdbe8ff,
        emissive: 0x5c94ff,
        emissiveIntensity: 0.42,
        roughness: 0.28,
      })
    );
    bub.position.set(bx, by, bz);
    bub.userData.excludeFromAO = true;
    thoughtTrail.add(bub);
  }
  thoughtTrail.visible = false;

  return {
    pod,
    thoughtTrail,
    operator,
    redBtn,
    podLight,
    setScreen(opts) {
      drawBrainScreenCanvas(screenCanvas, opts);
      screenTex.needsUpdate = true;
    },
    setButtonPressed(pressed) {
      redBtn.position.y = pressed ? -0.102 : -0.088;
    },
  };
}

/**
 * Full-Room Photorealistic Brain Archive Environment (usable directly as an episode shot environment).
 */
export async function createBrainArchiveEnvironment(assetLoader) {
  const group = new THREE.Group();
  group.name = 'env_brainArchive';

  const [envNight, floorMat, wallMat, consoleDesk, consolePanel] = await Promise.all([
    assetLoader.loadHdri('indoor_night'),
    assetLoader.loadPbrMaterial('wood_floor', { repeat: [3, 3], color: 0x45536b, roughness: 0.55, metalness: 0.25 }),
    assetLoader.loadPbrMaterial('plaster_wall', { repeat: [3, 2], color: 0x1e293b, roughness: 0.85, metalness: 0.15 }),
    assetLoader.loadModel('console_desk', { targetWidth: 1.68, fallbackBuilder: makeFallbackDesk }),
    assetLoader.loadModel('console_panel', { targetWidth: 0.48, fallbackBuilder: makeFallbackPanel }),
  ]);

  // Lighting
  const hemi = new THREE.HemisphereLight(0x88b4ff, 0x182032, 0.65);
  group.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xa8d0ff, 1.8);
  keyLight.position.set(3.5, 6.0, 4.5);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.left = -4;
  keyLight.shadow.camera.right = 4;
  keyLight.shadow.camera.top = 4;
  keyLight.shadow.camera.bottom = -2;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.015;
  group.add(keyLight);

  const consoleGlow = new THREE.PointLight(0x38bdf8, 2.2, 6.0, 2.0);
  consoleGlow.position.set(0, 1.65, -0.3);
  group.add(consoleGlow);

  // Room architecture
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(9.0, 4.5, 0.2), wallMat);
  backWall.position.set(0, 2.25, -1.5);
  backWall.receiveShadow = true;
  group.add(backWall);

  // Place CC0 console desk IN FRONT of slot_console (z = -0.72) slightly lowered so operator's upper body & slam arm read cleanly
  consoleDesk.position.set(0.10, -0.05, -0.22);
  group.add(consoleDesk);
  const deskBox = new THREE.Box3().setFromObject(consoleDesk);
  const deskTopY = deskBox.max.y > 0.4 ? deskBox.max.y : 0.73;

  consolePanel.position.set(0.54, deskTopY, -0.28);
  consolePanel.rotation.y = -0.25;
  group.add(consolePanel);

  // Large glowing main archive screen on back wall (proportioned to fit cleanly inside 9:16 push-in)
  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = 512;
  screenCanvas.height = 280;
  drawBrainScreenCanvas(screenCanvas, {});
  const screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;

  const monitorFrame = new THREE.Mesh(
    new THREE.BoxGeometry(1.64, 0.94, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x161d2b, metalness: 0.6, roughness: 0.35 })
  );
  monitorFrame.position.set(0, 2.16, -1.35);
  monitorFrame.castShadow = true;
  group.add(monitorFrame);

  const monitorScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(1.52, 0.83),
    new THREE.MeshBasicMaterial({ map: screenTex })
  );
  monitorScreen.position.set(0, 2.16, -1.305);
  group.add(monitorScreen);

  // Big interactive red button on top of console desk within operator's right-hand slam reach
  const btnRestY = deskTopY + 0.04;
  const btnPressedY = deskTopY + 0.015;
  const redBtn = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.13, 0.08, 24),
    new THREE.MeshStandardMaterial({ color: 0xe62626, emissive: 0xd91b1b, emissiveIntensity: 0.85, roughness: 0.25 })
  );
  redBtn.position.set(0.06, btnRestY, -0.26);
  redBtn.castShadow = true;
  group.add(redBtn);

  return {
    name: 'brainArchive',
    group,
    anchors: BRAIN_ARCHIVE_ANCHORS,
    applyMood(scene, rendererApi, props = {}) {
      scene.environment = envNight;
      scene.environmentIntensity = 0.55;
      scene.background = new THREE.Color(0x0c1324);
      scene.backgroundBlurriness = 0;
      scene.backgroundIntensity = 1.0;
      scene.fog = new THREE.FogExp2(0x0c1324, 0.03);
      rendererApi.configure({
        exposure: 0.96,
        bloomStrength: 0.30,
        bloomThreshold: 1.15,
        bloomRadius: 0.30,
        vignetteDarkness: 0.22,
      });

      drawBrainScreenCanvas(screenCanvas, {
        header: props.screenHeader || 'BRAIN ARCHIVE // 2021',
        idleTitle: props.screenIdleTitle || 'CRINGE FILE READY',
        triggeredTitle: props.screenTriggeredTitle || 'REPLAYING CRINGE!',
        subtitle: props.screenSubtitle || 'STRANGER WAVE (2021)',
        footer: props.screenFooter || 'SLEEP INHIBIT: ACTIVE',
        triggered: Boolean(props.buttonPressed),
      });
      screenTex.needsUpdate = true;
      redBtn.position.y = props.buttonPressed ? btnPressedY : btnRestY;
    },
    update() {},
  };
}

function makeFallbackDesk() {
  const g = new THREE.Group();
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 0.78, 0.75),
    new THREE.MeshStandardMaterial({ color: 0x323b4c, metalness: 0.45, roughness: 0.5 })
  );
  m.position.y = 0.39;
  m.castShadow = true;
  m.receiveShadow = true;
  g.add(m);
  return g;
}

function makeFallbackPanel() {
  const g = new THREE.Group();
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.26, 0.28),
    new THREE.MeshStandardMaterial({ color: 0x242c3c, metalness: 0.5, roughness: 0.4 })
  );
  m.position.y = 0.13;
  g.add(m);
  return g;
}
