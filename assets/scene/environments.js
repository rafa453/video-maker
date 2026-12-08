import * as THREE from 'three';
import { Stickman2D } from './stickman.js';

/**
 * Stylized Mid-Poly 3D Diorama Environments (Set A: Night Bedroom + Cutaway Brain Pod, Set B: Sunny 2021 Park Sidewalk)
 * Strictly follows STYLE_GUIDE.md Section 2 palettes, motivated 4-layer lighting, and background micro-text gag props.
 */

function makePlankFloorTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#6A4328';
  ctx.fillRect(0, 0, 1024, 1024);

  const rows = 8;
  const rh = 1024 / rows;
  const tones = ['#734A2D', '#663F24', '#7C5132', '#613B22'];
  for (let r = 0; r < rows; r++) {
    const cols = 4;
    const off = (r % 2) * 128;
    for (let k = -1; k <= cols; k++) {
      const x = k * 256 + off;
      ctx.fillStyle = tones[(r * 3 + k + 4) % tones.length];
      ctx.fillRect(x + 2, r * rh + 2, 252, rh - 4);
      // Subtle stylized wood grain streak
      ctx.fillStyle = 'rgba(255,220,185,0.06)';
      ctx.fillRect(x + 14, r * rh + rh * 0.35, 220, rh * 0.14);
    }
    ctx.fillStyle = '#3D2312';
    ctx.fillRect(0, r * rh, 1024, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.5, 2.5);
  return tex;
}

function makeSidewalkTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#DBD6CA';
  ctx.fillRect(0, 0, 1024, 1024);
  const step = 256;
  for (let y = 0; y < 1024; y += step) {
    for (let x = 0; x < 1024; x += step) {
      ctx.fillStyle = ((x + y) / step) % 2 === 0 ? '#DFDAD0' : '#D6D0C4';
      ctx.fillRect(x + 4, y + 4, step - 8, step - 8);
    }
  }
  ctx.strokeStyle = '#B0AA9E';
  ctx.lineWidth = 6;
  for (let i = 0; i <= 1024; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0); ctx.lineTo(i, 1024);
    ctx.moveTo(0, i); ctx.lineTo(1024, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  return tex;
}

function makeSafetySignCanvas() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 384;
  return c;
}

function drawSafetySign(canvas, daysCount) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 512, 384);
  // Outer industrial plaque
  ctx.fillStyle = '#F6F3EA';
  ctx.fillRect(0, 0, 512, 384);
  ctx.strokeStyle = '#1E222A';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, 494, 366);

  // Yellow safety header bar
  ctx.fillStyle = '#F2C430';
  ctx.fillRect(18, 18, 476, 128);
  ctx.fillStyle = '#181A20';
  ctx.font = '900 40px "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DAYS WITHOUT', 256, 60);
  ctx.fillText('OVERTHINKING', 256, 108);

  // Flip-card number box
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#252A34';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(166, 166, 180, 186, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = daysCount === 0 ? '#D92B2B' : '#1B2230';
  ctx.font = '900 142px "Arial Black", sans-serif';
  ctx.fillText(String(daysCount), 256, 266);

  // Split flip-card horizontal seam
  ctx.strokeStyle = 'rgba(20,24,32,0.28)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(170, 258);
  ctx.lineTo(342, 258);
  ctx.stroke();
}

function drawClockLED(canvas, timeText, is3AM) {
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0D1017';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#2A3142';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);

  ctx.fillStyle = is3AM ? '#FF2E2E' : '#FFA834';
  ctx.shadowColor = is3AM ? '#FF2222' : '#FF9922';
  ctx.shadowBlur = 14;
  ctx.font = '900 58px "Consolas", "Arial Black", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(timeText, canvas.width * 0.5, canvas.height * 0.54);
  ctx.shadowBlur = 0;
}

function drawBrainScreen(canvas, triggered) {
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0C1626';
  ctx.fillRect(0, 0, 512, 280);
  ctx.strokeStyle = '#3C5B88';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 502, 270);

  ctx.fillStyle = '#7FB6FF';
  ctx.font = '900 24px "Consolas", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('BRAIN ARCHIVE // 2021', 24, 38);

  ctx.fillStyle = triggered ? '#FF3B3B' : '#2AF598';
  ctx.beginPath();
  ctx.roundRect(24, 58, 464, 146, 14);
  ctx.strokeStyle = triggered ? '#FF5252' : '#2AF598';
  ctx.lineWidth = 7;
  ctx.stroke();

  ctx.font = '900 37px "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(triggered ? 'REPLAYING CRINGE!' : 'CRINGE FILE READY', 256, 112);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 27px "Arial Black", sans-serif';
  ctx.fillText('STRANGER WAVE (2021)', 256, 166);

  ctx.fillStyle = '#FFB84D';
  ctx.font = 'bold 22px "Consolas", monospace';
  ctx.fillText('SLEEP INHIBIT: ACTIVE', 256, 244);
}

function makeVolumetricBeamTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, 'rgba(170, 200, 255, 0.40)');
  g.addColorStop(0.55, 'rgba(135, 175, 255, 0.16)');
  g.addColorStop(1.0, 'rgba(110, 155, 255, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 512);

  // Soft horizontal edge fade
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

export function createBedroomWorld() {
  const group = new THREE.Group();

  // 1. Lights for Bedroom Set
  const hemi = new THREE.HemisphereLight(0x9fb8f0, 0x281e2c, 0.65);
  group.add(hemi);

  const moonDirLight = new THREE.DirectionalLight(0x9cb8ff, 1.35);
  moonDirLight.position.set(-4.8, 7.2, 5.2);
  moonDirLight.castShadow = true;
  moonDirLight.shadow.mapSize.set(2048, 2048);
  moonDirLight.shadow.camera.left = -4.5;
  moonDirLight.shadow.camera.right = 4.5;
  moonDirLight.shadow.camera.top = 5.0;
  moonDirLight.shadow.camera.bottom = -3.0;
  moonDirLight.shadow.camera.near = 0.5;
  moonDirLight.shadow.camera.far = 22;
  moonDirLight.shadow.bias = -0.0004;
  moonDirLight.shadow.normalBias = 0.015;
  group.add(moonDirLight);

  const rimLight = new THREE.DirectionalLight(0x6e92ff, 0.55);
  rimLight.position.set(4.5, 4.0, -3.5);
  group.add(rimLight);

  // Warm bedside practical lamp PointLight + warm room bounce (no bloom blowout!)
  const lampLight = new THREE.PointLight(0xffbe73, 2.2, 7.5, 1.8);
  lampLight.position.set(0.75, 1.32, 0.15);
  lampLight.castShadow = true;
  lampLight.shadow.mapSize.set(1024, 1024);
  lampLight.shadow.bias = -0.0006;
  group.add(lampLight);

  const warmBounceLight = new THREE.DirectionalLight(0xffdfb0, 1.15);
  warmBounceLight.position.set(2.8, 4.2, 3.6);
  group.add(warmBounceLight);

  const clockRedGlow = new THREE.PointLight(0xff2626, 0, 0.36, 2.2);
  clockRedGlow.position.set(0.84, 0.74, -0.22);
  group.add(clockRedGlow);

  // 2. Floor, Rug & Two-Tone Walls
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 10),
    new THREE.MeshStandardMaterial({ map: makePlankFloorTexture(), roughness: 0.72, metalness: 0.04 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  const rug = new THREE.Mesh(
    new THREE.BoxGeometry(2.7, 0.018, 2.1),
    new THREE.MeshStandardMaterial({ color: 0x273b5c, roughness: 0.92 })
  );
  rug.position.set(0.0, 0.009, 0.55);
  rug.receiveShadow = true;
  group.add(rug);

  const backWallUpper = new THREE.Mesh(
    new THREE.BoxGeometry(9.0, 3.4, 0.18),
    new THREE.MeshStandardMaterial({ color: 0x455c80, roughness: 0.88 })
  );
  backWallUpper.position.set(0, 2.55, -1.18);
  backWallUpper.receiveShadow = true;
  group.add(backWallUpper);

  const backWallLower = new THREE.Mesh(
    new THREE.BoxGeometry(9.0, 1.05, 0.21),
    new THREE.MeshStandardMaterial({ color: 0x314563, roughness: 0.84 })
  );
  backWallLower.position.set(0, 0.525, -1.17);
  backWallLower.receiveShadow = true;
  group.add(backWallLower);

  const chairRail = new THREE.Mesh(
    new THREE.BoxGeometry(9.0, 0.065, 0.24),
    new THREE.MeshStandardMaterial({ color: 0xd6d0c4, roughness: 0.6 })
  );
  chairRail.position.set(0, 1.06, -1.16);
  chairRail.receiveShadow = true;
  group.add(chairRail);

  // Left Wall with Moonlit Window
  const leftWall = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 4.5, 8.0),
    new THREE.MeshStandardMaterial({ color: 0x3a4f70, roughness: 0.88 })
  );
  leftWall.position.set(-2.15, 2.25, 1.2);
  leftWall.receiveShadow = true;
  group.add(leftWall);

  // Starry Window Inset on Left-Back Wall for visible night context
  const winGroup = new THREE.Group();
  winGroup.position.set(-1.32, 1.88, -1.06);
  const nightPane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 1.25),
    new THREE.MeshBasicMaterial({ color: 0x070d22 })
  );
  winGroup.add(nightPane);
  // Glowing crescent moon + stars inside window
  const moonDisk = new THREE.Mesh(
    new THREE.CircleGeometry(0.13, 24),
    new THREE.MeshBasicMaterial({ color: 0xfff5d6 })
  );
  moonDisk.position.set(-0.18, 0.28, 0.01);
  winGroup.add(moonDisk);
  for (const [sx, sy, sr] of [[0.22, 0.36, 0.018], [0.10, 0.05, 0.014], [-0.26, -0.18, 0.015], [0.28, -0.22, 0.016]]) {
    const st = new THREE.Mesh(new THREE.CircleGeometry(sr, 8), new THREE.MeshBasicMaterial({ color: 0xdce8ff }));
    st.position.set(sx, sy, 0.01);
    winGroup.add(st);
  }
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xd8d3c8, roughness: 0.55 });
  const bars = [
    [1.05, 0.07, 0.08, 0, 0.63],
    [1.05, 0.09, 0.12, 0, -0.63],
    [0.07, 1.30, 0.08, -0.49, 0],
    [0.07, 1.30, 0.08, 0.49, 0],
    [0.96, 0.04, 0.06, 0, 0.02],
    [0.04, 1.24, 0.06, 0, 0],
  ];
  for (const [bw, bh, bd, bx, by] of bars) {
    const bm = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), frameMat);
    bm.position.set(bx, by, 0.02);
    bm.castShadow = true;
    winGroup.add(bm);
  }
  group.add(winGroup);

  // Volumetric Moonlight Shaft streaming across bedroom!
  const moonBeam = new THREE.Mesh(
    new THREE.PlaneGeometry(1.65, 3.3),
    new THREE.MeshBasicMaterial({
      map: makeVolumetricBeamTexture(),
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  moonBeam.position.set(-0.55, 1.42, -0.15);
  moonBeam.rotation.z = -0.46;
  moonBeam.rotation.y = 0.25;
  group.add(moonBeam);

  // 3. Background Micro-Text Gag Sign ("DAYS WITHOUT OVERTHINKING: 4 -> 0")
  const signCanvas = makeSafetySignCanvas();
  drawSafetySign(signCanvas, 4);
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const signMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.82, 0.62, 0.04),
    [
      new THREE.MeshStandardMaterial({ color: 0x232730 }),
      new THREE.MeshStandardMaterial({ color: 0x232730 }),
      new THREE.MeshStandardMaterial({ color: 0x232730 }),
      new THREE.MeshStandardMaterial({ color: 0x232730 }),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.55 }),
      new THREE.MeshStandardMaterial({ color: 0x232730 }),
    ]
  );
  signMesh.position.set(0.62, 1.88, -1.06);
  signMesh.castShadow = true;
  group.add(signMesh);

  // 4. 3D Bed (Headboard, Frame, Mattress, Plump Pillow, Depth-Occluding Duvet Blanket)
  const bedGroup = new THREE.Group();
  bedGroup.position.set(-0.08, 0, -0.15);
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x54321b, roughness: 0.65 });

  const headboard = new THREE.Mesh(new THREE.BoxGeometry(1.52, 1.28, 0.11), woodMat);
  headboard.position.set(0, 0.64, -0.84);
  headboard.castShadow = true;
  headboard.receiveShadow = true;
  bedGroup.add(headboard);

  // Headboard posts
  for (const px of [-0.74, 0.74]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.40, 16), woodMat);
    post.position.set(px, 0.70, -0.84);
    post.castShadow = true;
    bedGroup.add(post);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.072, 16, 12), woodMat);
    cap.position.set(px, 1.42, -0.84);
    bedGroup.add(cap);
  }

  const bedBase = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.34, 1.95), woodMat);
  bedBase.position.set(0, 0.22, 0.12);
  bedBase.castShadow = true;
  bedBase.receiveShadow = true;
  bedGroup.add(bedBase);

  const mattress = new THREE.Mesh(
    new THREE.BoxGeometry(1.38, 0.24, 1.86),
    new THREE.MeshStandardMaterial({ color: 0xe6ebf5, roughness: 0.85 })
  );
  mattress.position.set(0, 0.48, 0.12);
  mattress.castShadow = true;
  mattress.receiveShadow = true;
  bedGroup.add(mattress);

  // Plump 3D Pillow behind stickman head (z = -0.58 relative to bed)
  const pillow = new THREE.Mesh(
    new THREE.CylinderGeometry(0.19, 0.19, 0.86, 20),
    new THREE.MeshStandardMaterial({ color: 0xf4f7fc, roughness: 0.82 })
  );
  pillow.rotation.z = Math.PI / 2;
  pillow.scale.set(1.0, 1.0, 0.68);
  pillow.position.set(0, 0.69, -0.56);
  pillow.castShadow = true;
  pillow.receiveShadow = true;
  bedGroup.add(pillow);

  // 3D Sculpted Duvet Blanket in FRONT of stickman torso (z = +0.34) for true 3D depth occlusion!
  const duvet = new THREE.Mesh(
    new THREE.BoxGeometry(1.44, 0.30, 1.34),
    new THREE.MeshStandardMaterial({ color: 0x3562a6, roughness: 0.82 })
  );
  duvet.position.set(0, 0.54, 0.41);
  duvet.castShadow = true;
  duvet.receiveShadow = true;
  bedGroup.add(duvet);

  // Folded top sheet cuff right across stickman's waist/chest!
  const sheetCuff = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 1.45, 20),
    new THREE.MeshStandardMaterial({ color: 0x79a4e8, roughness: 0.78 })
  );
  sheetCuff.rotation.z = Math.PI / 2;
  sheetCuff.position.set(0, 0.68, -0.23);
  sheetCuff.castShadow = true;
  sheetCuff.receiveShadow = true;
  bedGroup.add(sheetCuff);

  group.add(bedGroup);

  // 5. 3D Nightstand, Pull-Chain Lamp & Digital LED Clock
  const standGroup = new THREE.Group();
  standGroup.position.set(1.02, 0, -0.45);
  const standBox = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.68, 0.50), woodMat);
  standBox.position.set(0, 0.34, 0);
  standBox.castShadow = true;
  standBox.receiveShadow = true;
  standGroup.add(standBox);

  // Brass lamp base + stem + glowing shade + animated pull-chain!
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4ac3a, metalness: 0.72, roughness: 0.28 });
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.04, 24), brassMat);
  lampBase.position.set(0.08, 0.70, -0.04);
  standGroup.add(lampBase);
  const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.38, 16), brassMat);
  lampStem.position.set(0.08, 0.89, -0.04);
  standGroup.add(lampStem);

  const shadeMat = new THREE.MeshStandardMaterial({
    color: 0xfff0d4,
    emissive: new THREE.Color(0xffae42),
    emissiveIntensity: 1.15,
    roughness: 0.55,
    side: THREE.DoubleSide,
  });
  const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.21, 0.24, 28, 1, true), shadeMat);
  lampShade.position.set(0.08, 1.12, -0.04);
  lampShade.castShadow = true;
  standGroup.add(lampShade);

  // Dangling pull chain on left side of lamp so stickman arm can pull it!
  const pullChainGroup = new THREE.Group();
  pullChainGroup.position.set(-0.04, 1.02, 0.02);
  const chainCord = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.16, 8), brassMat);
  chainCord.position.set(0, -0.08, 0);
  const chainBead = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), brassMat);
  chainBead.position.set(0, -0.165, 0);
  pullChainGroup.add(chainCord, chainBead);
  standGroup.add(pullChainGroup);

  // Digital LED Alarm Clock
  const clockCanvas = document.createElement('canvas');
  clockCanvas.width = 320;
  clockCanvas.height = 128;
  drawClockLED(clockCanvas, '10:00 PM', false);
  const clockTex = new THREE.CanvasTexture(clockCanvas);
  clockTex.colorSpace = THREE.SRGBColorSpace;
  const clockMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.13, 0.12),
    [
      new THREE.MeshStandardMaterial({ color: 0x1c2029 }),
      new THREE.MeshStandardMaterial({ color: 0x1c2029 }),
      new THREE.MeshStandardMaterial({ color: 0x1c2029 }),
      new THREE.MeshStandardMaterial({ color: 0x1c2029 }),
      new THREE.MeshBasicMaterial({ map: clockTex }),
      new THREE.MeshStandardMaterial({ color: 0x1c2029 }),
    ]
  );
  clockMesh.position.set(-0.11, 0.745, 0.12);
  clockMesh.rotation.y = -0.24;
  clockMesh.castShadow = true;
  standGroup.add(clockMesh);

  group.add(standGroup);

  // 6. Hero Bedroom 2D Stickman (grounded inside the 3D bed between pillow and 3D blanket!)
  const heroStickman = new Stickman2D({
    shirtColor: '#4D7AC9',
    shirtShade: '#31528F',
    shirtHighlight: '#82AAEE',
    hairColor: '#7E4E2C',
    hairShade: '#4E2D15',
    hairHighlight: '#AD7950',
    collarType: 'pajama',
    rimTint: '#D2CBE0',
    worldHeight: 2.05,
    emissiveIntensity: 0.40,
  });
  // Position between pillow (z = -0.71) and 3D blanket cuff (z = -0.38)!
  heroStickman.mesh.position.set(-0.08, 0.18, -0.44);
  group.add(heroStickman.mesh);

  // 7. Signature 3D Cutaway "BRAIN ARCHIVE" Thought-Control Pod (Shot 2 Reveal — v2 clean framing & zero face overlap!)
  const brainPod = new THREE.Group();
  // Positioned higher and slightly inward so the entire blue 3D ring stays 100% inside the 9:16 frame with generous margin!
  brainPod.position.set(0.36, 1.72, -0.10);
  brainPod.scale.setScalar(0.0001);

  // Separate world-space thought-bubble trail spheres floating cleanly in open air between upper-right hair crown and outer blue ring!
  const thoughtTrail = new THREE.Group();
  for (const [bx, by, bz, br] of [[0.03, 1.49, -0.32, 0.025], [0.10, 1.56, -0.24, 0.038]]) {
    const bub = new THREE.Mesh(
      new THREE.SphereGeometry(br, 18, 14),
      new THREE.MeshStandardMaterial({ color: 0xdbe8ff, emissive: 0x5c94ff, emissiveIntensity: 0.35, roughness: 0.32 })
    );
    bub.position.set(bx, by, bz);
    thoughtTrail.add(bub);
  }
  thoughtTrail.visible = false;
  group.add(thoughtTrail);

  // Scaled-down Cutaway Half-Cylinder Mission Control Shell (radius 0.37 -> fits cleanly inside 9:16 right margin!)
  const podShell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.37, 0.37, 0.54, 28, 1, false, Math.PI * 0.55, Math.PI * 0.90),
    new THREE.MeshStandardMaterial({ color: 0x29354a, metalness: 0.42, roughness: 0.45, side: THREE.DoubleSide })
  );
  podShell.position.set(0, 0.03, 0.0);
  brainPod.add(podShell);

  // Glowing cyan rim ring framing the cutaway pod opening
  const podRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.375, 0.017, 12, 40),
    new THREE.MeshStandardMaterial({ color: 0x67aef7, emissive: 0x2563eb, emissiveIntensity: 0.28, roughness: 0.35 })
  );
  podRim.position.set(0, 0.03, 0.02);
  brainPod.add(podRim);

  const podFloor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.37, 0.33, 0.045, 28),
    new THREE.MeshStandardMaterial({ color: 0x45536e, metalness: 0.35, roughness: 0.5 })
  );
  podFloor.position.set(0, -0.24, 0.0);
  brainPod.add(podFloor);

  // Glowing Brain Mission-Control Screen mounted HIGH inside Pod (y = +0.13) so mini-stickman below NEVER overlaps any text!
  const brainScreenCanvas = document.createElement('canvas');
  brainScreenCanvas.width = 512;
  brainScreenCanvas.height = 280;
  drawBrainScreen(brainScreenCanvas, false);
  const brainScreenTex = new THREE.CanvasTexture(brainScreenCanvas);
  brainScreenTex.colorSpace = THREE.SRGBColorSpace;
  const brainScreenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.45, 0.246),
    new THREE.MeshBasicMaterial({ map: brainScreenTex })
  );
  brainScreenMesh.position.set(0.0, 0.135, -0.14);
  brainPod.add(brainScreenMesh);

  // Mini Console Desk (lower half of pod, y = -0.175)
  const deskMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.12, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x323b4c, roughness: 0.55 })
  );
  deskMesh.position.set(0.10, -0.165, 0.10);
  brainPod.add(deskMesh);

  const redBtn = new THREE.Mesh(
    new THREE.CylinderGeometry(0.048, 0.055, 0.038, 20),
    new THREE.MeshStandardMaterial({ color: 0xe62626, emissive: 0xd91b1b, emissiveIntensity: 0.42, roughness: 0.3 })
  );
  redBtn.position.set(0.10, -0.09, 0.10);
  brainPod.add(redBtn);

  // Mini 2D "BRAIN" Operator Stickman scaled to 0.34m on pod floor (head top reaches y = -0.01, completely below monitor at y >= +0.012!)
  const miniBrainStickman = new Stickman2D({
    shirtColor: '#EAEFF7',
    shirtShade: '#B9C4D6',
    shirtHighlight: '#FFFFFF',
    hairColor: '#2B221E',
    hairStyle: 'headset',
    collarType: 'vest',
    badgeText: 'BRAIN',
    worldHeight: 0.33,
    emissiveIntensity: 0.28,
  });
  miniBrainStickman.mesh.position.set(-0.11, -0.22, 0.08);
  brainPod.add(miniBrainStickman.mesh);

  const podLight = new THREE.PointLight(0x88ccff, 0, 1.8, 2.0);
  podLight.position.set(0.0, 0.14, 0.44);
  brainPod.add(podLight);

  group.add(brainPod);

  return {
    group,
    heroStickman,
    miniBrainStickman,
    lampLight,
    warmBounceLight,
    shadeMat,
    pullChainGroup,
    moonDirLight,
    moonBeam,
    hemi,
    signCanvas,
    signTex,
    clockCanvas,
    clockTex,
    clockRedGlow,
    brainPod,
    thoughtTrail,
    podLight,
    redBtn,
    brainScreenCanvas,
    brainScreenTex,
    drawSafetySign,
    drawClockLED,
    drawBrainScreen,
  };
}

export function createSunnyParkWorld() {
  const group = new THREE.Group();

  // Biome C (Sunny Daylight) from STYLE_GUIDE.md
  const hemi = new THREE.HemisphereLight(0x8fd0ff, 0x4e752c, 0.72);
  group.add(hemi);

  const sunLight = new THREE.DirectionalLight(0xfff7e4, 2.45);
  sunLight.position.set(5.5, 10.5, 6.5);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.left = -6.0;
  sunLight.shadow.camera.right = 6.0;
  sunLight.shadow.camera.top = 6.0;
  sunLight.shadow.camera.bottom = -4.0;
  sunLight.shadow.camera.near = 0.5;
  sunLight.shadow.camera.far = 30;
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.015;
  group.add(sunLight);

  const rim = new THREE.DirectionalLight(0xbbe2ff, 0.65);
  rim.position.set(-5.0, 4.5, -5.0);
  group.add(rim);

  // Sunny Sky Backdrop Dome Plane
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 512;
  skyCanvas.height = 1024;
  const sctx = skyCanvas.getContext('2d');
  const sg = sctx.createLinearGradient(0, 0, 0, 1024);
  sg.addColorStop(0.0, '#1F5FD4');
  sg.addColorStop(0.58, '#4C92EE');
  sg.addColorStop(0.84, '#92C7FA');
  sg.addColorStop(1.0, '#D8EEFF');
  sctx.fillStyle = sg;
  sctx.fillRect(0, 0, 512, 1024);
  // Stylized crisp fluffy painterly clouds positioned right inside the 9:16 camera horizon!
  const drawCloud = (cx, cy, sc) => {
    sctx.fillStyle = 'rgba(255,255,255,0.94)';
    sctx.beginPath();
    sctx.arc(cx, cy, 38 * sc, 0, Math.PI * 2);
    sctx.arc(cx + 34 * sc, cy - 14 * sc, 46 * sc, 0, Math.PI * 2);
    sctx.arc(cx + 72 * sc, cy + 2 * sc, 35 * sc, 0, Math.PI * 2);
    sctx.fill();
  };
  drawCloud(110, 610, 0.85);
  drawCloud(310, 550, 1.0);
  drawCloud(225, 705, 0.72);
  const skyTex = new THREE.CanvasTexture(skyCanvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const skyBackdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 18),
    new THREE.MeshBasicMaterial({ map: skyTex, fog: false })
  );
  skyBackdrop.position.set(0.4, 4.8, -10.5);
  group.add(skyBackdrop);

  // Sidewalk (y = 0, receives crisp stickman leg shadows!), Street Curb & Green Park Lawn
  const sidewalk = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 4.2),
    new THREE.MeshStandardMaterial({ map: makeSidewalkTexture(), roughness: 0.80, metalness: 0.02 })
  );
  sidewalk.rotation.x = -Math.PI / 2;
  sidewalk.position.set(0, 0, 0.35);
  sidewalk.receiveShadow = true;
  group.add(sidewalk);

  const lawn = new THREE.Mesh(
    new THREE.PlaneGeometry(22, 9.0),
    new THREE.MeshStandardMaterial({ color: 0x5eb52c, roughness: 0.88 })
  );
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.set(0, -0.01, -5.8);
  lawn.receiveShadow = true;
  group.add(lawn);

  // Layered rolling park hills + wooden park fence + park bench for rich 3D depth parallax (Ref 03 & 04 style!)
  const hill1 = new THREE.Mesh(
    new THREE.SphereGeometry(6.5, 32, 20),
    new THREE.MeshStandardMaterial({ color: 0x56ad28, roughness: 0.9 })
  );
  hill1.scale.set(1.5, 0.32, 0.55);
  hill1.position.set(-2.2, -0.55, -7.2);
  group.add(hill1);

  const hill2 = new THREE.Mesh(
    new THREE.SphereGeometry(7.0, 32, 20),
    new THREE.MeshStandardMaterial({ color: 0x489622, roughness: 0.92 })
  );
  hill2.scale.set(1.6, 0.36, 0.55);
  hill2.position.set(3.2, -0.45, -8.4);
  group.add(hill2);

  // Stylized wooden park fence pushed cleanly back in Z-depth (z = -2.15m) for strong depth separation
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0x8b623f, roughness: 0.82 });
  for (let fx = -4.5; fx <= 4.5; fx += 0.9) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 0.08), fenceMat);
    post.position.set(fx, 0.36, -2.15);
    post.castShadow = true;
    group.add(post);
  }
  for (const ry of [0.28, 0.54]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.055, 0.04), fenceMat);
    rail.position.set(0, ry, -2.15);
    rail.castShadow = true;
    group.add(rail);
  }

  // Stylized wooden park bench pushed cleanly back to z = -1.82m
  const benchGroup = new THREE.Group();
  benchGroup.position.set(0.48, 0, -1.82);
  const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.06, 0.38), fenceMat);
  benchSeat.position.set(0, 0.42, 0);
  benchSeat.castShadow = true;
  const benchBack = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.34, 0.05), fenceMat);
  benchBack.position.set(0, 0.66, -0.16);
  benchBack.castShadow = true;
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x262c36, metalness: 0.5, roughness: 0.5 });
  for (const lx of [-0.46, 0.46]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.34), ironMat);
    leg.position.set(lx, 0.21, 0);
    leg.castShadow = true;
    benchGroup.add(leg);
  }
  benchGroup.add(benchSeat, benchBack);
  group.add(benchGroup);

  // Foreground Asphalt Road + Yellow Stripe
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 3.0),
    new THREE.MeshStandardMaterial({ color: 0x525864, roughness: 0.84 })
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, -0.05, 3.8);
  road.receiveShadow = true;
  group.add(road);

  // 550 Instanced Stylized Swaying Grass Blades along sidewalk edge!
  const bladeGeo = new THREE.ConeGeometry(0.032, 0.28, 4);
  bladeGeo.translate(0, 0.14, 0);
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0x74d136, roughness: 0.75 });
  const grassCount = 550;
  const grassInst = new THREE.InstancedMesh(bladeGeo, bladeMat, grassCount);
  const dummy = new THREE.Object3D();
  const grassSeeds = [];
  for (let i = 0; i < grassCount; i++) {
    const gx = -5.5 + (i * 0.6180339 % 1) * 11.5;
    const gz = -1.75 - ((i * 0.381966 % 1) * 3.8);
    const gs = 0.75 + (i % 7) * 0.11;
    grassSeeds.push({ gx, gz, gs, phase: i * 0.37 });
    dummy.position.set(gx, 0, gz);
    dummy.scale.set(1, gs, 1);
    dummy.rotation.set(0, (i % 12) * 0.5, 0);
    dummy.updateMatrix();
    grassInst.setMatrixAt(i, dummy.matrix);
  }
  grassInst.computeBoundingSphere();
  group.add(grassInst);

  // Stylized 3D Park Tree (left background)
  const treeGroup = new THREE.Group();
  treeGroup.position.set(-2.15, 0, -2.05);
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.34, 2.6, 16),
    new THREE.MeshStandardMaterial({ color: 0x6d4a30, roughness: 0.88 })
  );
  trunk.position.y = 1.3;
  trunk.castShadow = true;
  treeGroup.add(trunk);

  const leafColors = [0x4ba827, 0x62c433, 0x77d941];
  const puffs = [
    [0, 2.75, 0, 0.85], [-0.55, 2.45, 0.25, 0.68], [0.58, 2.50, 0.20, 0.72],
    [-0.35, 3.15, -0.15, 0.65], [0.38, 3.10, -0.10, 0.66], [0, 2.55, 0.52, 0.62],
  ];
  puffs.forEach(([lx, ly, lz, lr], idx) => {
    const lf = new THREE.Mesh(
      new THREE.IcosahedronGeometry(lr, 2),
      new THREE.MeshStandardMaterial({ color: leafColors[idx % leafColors.length], roughness: 0.8 })
    );
    lf.position.set(lx, ly, lz);
    lf.castShadow = true;
    treeGroup.add(lf);
  });
  group.add(treeGroup);

  // Background Micro-Text Gag Sign: 3D Sidewalk Cafe Board (Cream face so #1A1413 stick arms contrast 100% cleanly!)
  const cafeSignCanvas = document.createElement('canvas');
  cafeSignCanvas.width = 384;
  cafeSignCanvas.height = 512;
  const cctx = cafeSignCanvas.getContext('2d');
  cctx.fillStyle = '#7D4E2C';
  cctx.fillRect(0, 0, 384, 512);
  cctx.fillStyle = '#F7F1E1';
  cctx.fillRect(22, 26, 340, 448);
  cctx.fillStyle = '#C9362B';
  cctx.fillRect(22, 26, 340, 104);
  cctx.fillStyle = '#FFFFFF';
  cctx.font = '900 46px "Arial Black", sans-serif';
  cctx.textAlign = 'center';
  cctx.fillText('2021 CAFE', 192, 94);
  cctx.fillStyle = '#1E232B';
  cctx.font = '900 32px "Arial Black", sans-serif';
  cctx.fillText('TODAY:', 192, 196);
  cctx.fillText('FREE AWKWARD', 192, 248);
  cctx.fillText('MEMORIES', 192, 300);
  cctx.fillStyle = '#9E3329';
  cctx.font = '900 24px "Arial Black", sans-serif';
  cctx.fillText('(NO REFUNDS)', 192, 392);
  const cafeTex = new THREE.CanvasTexture(cafeSignCanvas);
  cafeTex.colorSpace = THREE.SRGBColorSpace;

  // Place 2021 CAFE sign 1.95m behind the foreground characters (z = -1.56m) for 100% clean Z-depth separation & zero arm clipping!
  const aFrame = new THREE.Group();
  aFrame.position.set(-0.36, 0, -1.56);
  const boardFront = new THREE.Mesh(
    new THREE.BoxGeometry(0.66, 0.88, 0.04),
    new THREE.MeshStandardMaterial({ map: cafeTex, roughness: 0.7 })
  );
  boardFront.position.set(0, 0.46, 0.09);
  boardFront.rotation.x = -0.14;
  boardFront.castShadow = true;
  const boardBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.66, 0.88, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x7c4d2b, roughness: 0.8 })
  );
  boardBack.position.set(0, 0.46, -0.09);
  boardBack.rotation.x = 0.14;
  boardBack.castShadow = true;
  aFrame.add(boardFront, boardBack);
  group.add(aFrame);

  // 3 Grounded 2D Stickmen on the Sunny Sidewalk (all grounded at y = 0, casting sharp 3D leg shadows!)
  const girlStickman = new Stickman2D({
    shirtColor: '#985CE0',
    shirtShade: '#6D38B0',
    shirtHighlight: '#BE8DF7',
    hairColor: '#754626',
    hairStyle: 'bun',
    collarType: 'tee',
    rimTint: '#DDD6CE',
    worldHeight: 2.02,
    emissiveIntensity: 0.16,
  });
  girlStickman.mesh.position.set(-1.12, 0, 0.12);
  group.add(girlStickman.mesh);

  const youngHeroStickman = new Stickman2D({
    shirtColor: '#F5CB35',
    shirtShade: '#C69918',
    shirtHighlight: '#FFE47A',
    hairColor: '#7E4E2C',
    hairShade: '#4E2D15',
    hairHighlight: '#AD7950',
    collarType: 'tee',
    badgeText: '2021',
    rimTint: '#DDD6CE',
    worldHeight: 2.06,
    emissiveIntensity: 0.16,
  });
  youngHeroStickman.mesh.position.set(0.08, 0, 0.35);
  group.add(youngHeroStickman.mesh);

  const coolGuyStickman = new Stickman2D({
    variant: 'tall',
    shirtColor: '#279E8F',
    shirtShade: '#176E63',
    shirtHighlight: '#5ED1C2',
    hairColor: '#2D2420',
    collarType: 'pajama',
    hasSunglasses: true,
    rimTint: '#DDD6CE',
    worldHeight: 2.34,
    emissiveIntensity: 0.16,
  });
  coolGuyStickman.mesh.position.set(1.62, 0, 0.10);
  group.add(coolGuyStickman.mesh);

  const updateGrass = (t) => {
    for (let i = 0; i < grassCount; i++) {
      const s = grassSeeds[i];
      dummy.position.set(s.gx, 0, s.gz);
      dummy.scale.set(1, s.gs, 1);
      dummy.rotation.set(0, 0, Math.sin(t * 2.6 + s.phase) * 0.10);
      dummy.updateMatrix();
      grassInst.setMatrixAt(i, dummy.matrix);
    }
    grassInst.instanceMatrix.needsUpdate = true;
  };

  return {
    group,
    girlStickman,
    youngHeroStickman,
    coolGuyStickman,
    updateGrass,
  };
}
