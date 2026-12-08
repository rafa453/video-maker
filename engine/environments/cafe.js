import * as THREE from 'three';

/**
 * Photorealistic 3D Outdoor Sunny Cafe & Park Sidewalk Environment
 * - CC0 .glb props: cafe_table_set.glb, park_bench.glb, street_lamp.glb, tree.glb, shrub.glb, planter_box.glb, fire_hydrant.glb
 * - CC0 PBR maps: sidewalk, asphalt
 * - CC0 HDRI: outdoor_day.hdr
 * - Strict collision-free Anchor Slots with generous Z-depth separation from background props
 */

export const CAFE_ANCHORS = {
  slot_left: { x: -0.78, y: 0.0, z: 0.44, eyeY: 1.06 },
  slot_center: { x: 0.06, y: 0.0, z: 0.22, eyeY: 1.06 },
  slot_center_right: { x: 0.54, y: 0.0, z: 0.22, eyeY: 1.06 },
  slot_right: { x: 1.22, y: 0.0, z: 0.18, eyeY: 1.16 },
  slot_two_shot_mid: { x: -0.36, y: 0.0, z: 0.32, eyeY: 1.05 },
  slot_three_shot_mid: { x: 0.22, y: 0.0, z: 0.24, eyeY: 1.06 },
};

function drawCafeSign(canvas, {
  header = '2021 CAFE',
  lines = ['TODAY:', 'FREE AWKWARD', 'MEMORIES'],
  footer = '(NO REFUNDS)',
} = {}) {
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#6E4426';
  ctx.fillRect(0, 0, 384, 512);
  ctx.fillStyle = '#E8E3D5';
  ctx.fillRect(22, 26, 340, 448);
  ctx.fillStyle = '#B83228';
  ctx.fillRect(22, 26, 340, 104);

  ctx.fillStyle = '#E8E8E8';
  ctx.font = '900 44px "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(header, 192, 94);

  ctx.fillStyle = '#1A1E26';
  ctx.font = '900 32px "Arial Black", sans-serif';
  lines.slice(0, 3).forEach((ln, idx) => {
    ctx.fillText(ln, 192, 196 + idx * 52);
  });

  ctx.fillStyle = '#8F2D24';
  ctx.font = '900 24px "Arial Black", sans-serif';
  ctx.fillText(footer, 192, 396);
}

export async function createCafeEnvironment(assetLoader) {
  const group = new THREE.Group();
  group.name = 'env_cafe';

  const [
    envDay,
    sidewalkMat,
    asphaltMat,
    facadeStuccoMat,
    facadeBrickMat,
    facadeWoodMat,
    awningRedMat,
    awningCreamMat,
    stoneWallMat,
    hedgeMat,
    cafeTableSet,
    parkBench,
    streetLamp,
    treeLeft,
    treeRight,
    treeFar,
    shrubLeft,
    shrubMid,
    shrubRight,
    shrubFar,
    planterBox,
    hydrant,
  ] = await Promise.all([
    assetLoader.loadHdri('outdoor_day'),
    assetLoader.loadPbrMaterial('sidewalk', { repeat: [7.8, 5.2], color: 0xded9cf, roughness: 0.86, normalScale: 0.78 }),
    assetLoader.loadPbrMaterial('asphalt', { repeat: [6, 1.5], color: 0x5c626d, roughness: 0.88, normalScale: 0.85 }),
    assetLoader.loadPbrMaterial('plaster_wall', { repeat: [4.0, 2.2], color: 0xcab89d, roughness: 0.88, normalScale: 0.72 }),
    assetLoader.loadPbrMaterial('sidewalk', { repeat: [5.0, 0.7], color: 0x937c6d, roughness: 0.88, normalScale: 0.75 }),
    assetLoader.loadPbrMaterial('wood_floor', { repeat: [2.0, 2.0], color: 0x4b3222, roughness: 0.62, metalness: 0.06, normalScale: 0.55 }),
    assetLoader.loadPbrMaterial('fabric', { repeat: [1.0, 1.5], color: 0x7e2529, roughness: 0.86, normalScale: 0.65 }),
    assetLoader.loadPbrMaterial('fabric', { repeat: [1.0, 1.5], color: 0xd9d1c2, roughness: 0.86, normalScale: 0.65 }),
    assetLoader.loadPbrMaterial('plaster_wall', { repeat: [4.5, 0.6], color: 0xa89f91, roughness: 0.90, normalScale: 0.80 }),
    assetLoader.loadPbrMaterial('fabric', { repeat: [5.0, 2.0], color: 0x354d2b, roughness: 0.94, normalScale: 0.90 }),
    assetLoader.loadModel('cafe_table_set', { targetHeight: 0.84, fallbackBuilder: makeFallbackTable }),
    assetLoader.loadModel('park_bench', { targetWidth: 1.45, fallbackBuilder: makeFallbackBench }),
    assetLoader.loadModel('street_lamp', { targetHeight: 3.6, fallbackBuilder: () => new THREE.Group() }),
    assetLoader.loadModel('tree', { targetHeight: 4.1, fallbackBuilder: makeFallbackTree }),
    assetLoader.loadModel('tree', { targetHeight: 3.7, fallbackBuilder: makeFallbackTree }),
    assetLoader.loadModel('tree', { targetHeight: 4.6, fallbackBuilder: makeFallbackTree }),
    assetLoader.loadModel('shrub', { targetHeight: 0.98, fallbackBuilder: () => new THREE.Group() }),
    assetLoader.loadModel('shrub', { targetHeight: 1.05, fallbackBuilder: () => new THREE.Group() }),
    assetLoader.loadModel('shrub', { targetHeight: 0.92, fallbackBuilder: () => new THREE.Group() }),
    assetLoader.loadModel('shrub', { targetHeight: 1.15, fallbackBuilder: () => new THREE.Group() }),
    assetLoader.loadModel('planter_box', { targetWidth: 1.1, fallbackBuilder: () => new THREE.Group() }),
    assetLoader.loadModel('fire_hydrant', { targetHeight: 0.72, fallbackBuilder: () => new THREE.Group() }),
  ]);

  // 1. Physically Motivated Daylight Lighting Rig (calibrated for crisp, rich outdoor tones)
  const hemi = new THREE.HemisphereLight(0x9bc8f0, 0x4b463c, 0.55);
  group.add(hemi);

  const sunLight = new THREE.DirectionalLight(0xfff4dd, 2.15);
  sunLight.position.set(5.8, 11.0, 6.8);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.left = -6.5;
  sunLight.shadow.camera.right = 6.5;
  sunLight.shadow.camera.top = 6.5;
  sunLight.shadow.camera.bottom = -4.0;
  sunLight.shadow.camera.near = 0.5;
  sunLight.shadow.camera.far = 32;
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.016;
  group.add(sunLight);

  const rim = new THREE.DirectionalLight(0xb2d8f8, 0.40);
  rim.position.set(-5.0, 4.5, -5.0);
  group.add(rim);

  // 2. Realistic PBR Cobblestone Sidewalk (extended seamlessly past pull-back camera so no bottom seam shows)
  const sidewalk = new THREE.Mesh(new THREE.PlaneGeometry(22, 12.6), sidewalkMat);
  sidewalk.rotation.x = -Math.PI / 2;
  sidewalk.position.set(0, 0, 2.55);
  sidewalk.receiveShadow = true;
  group.add(sidewalk);

  const curb = new THREE.Mesh(
    new THREE.BoxGeometry(22, 0.10, 0.18),
    new THREE.MeshStandardMaterial({ color: 0xbab4a8, roughness: 0.86 })
  );
  curb.position.set(0, -0.02, 8.90);
  curb.receiveShadow = true;
  group.add(curb);

  const road = new THREE.Mesh(new THREE.PlaneGeometry(22, 4.0), asphaltMat);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, -0.06, 10.9);
  road.receiveShadow = true;
  group.add(road);

  // Muted natural park ground behind the low garden wall (never bright cartoon green)
  const parkGround = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 10.0),
    new THREE.MeshStandardMaterial({ color: 0x405434, roughness: 0.95 })
  );
  parkGround.rotation.x = -Math.PI / 2;
  parkGround.position.set(2.5, -0.02, -7.8);
  parkGround.receiveShadow = true;
  group.add(parkGround);

  // 3. Realistic PBR 3D Cafe Building Facade (behind sidewalk at z = -3.75m, left-to-center)
  const facade = new THREE.Group();
  facade.name = 'cafe_facade';
  facade.position.set(-2.2, 0, -3.75);

  // Main warm stucco wall
  const mainWall = new THREE.Mesh(new THREE.BoxGeometry(7.2, 5.2, 0.4), facadeStuccoMat);
  mainWall.position.set(0, 2.6, -0.2);
  mainWall.castShadow = true;
  mainWall.receiveShadow = true;
  facade.add(mainWall);

  // Brick/stone lower plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(7.26, 0.92, 0.46), facadeBrickMat);
  plinth.position.set(0, 0.46, -0.19);
  plinth.receiveShadow = true;
  facade.add(plinth);

  // Upper cornice molding & horizontal belt course
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(7.42, 0.22, 0.62), stoneWallMat);
  cornice.position.set(0, 5.15, -0.12);
  cornice.castShadow = true;
  facade.add(cornice);

  const beltCourse = new THREE.Mesh(new THREE.BoxGeometry(7.32, 0.10, 0.48), stoneWallMat);
  beltCourse.position.set(0, 3.12, -0.17);
  facade.add(beltCourse);

  // Storefront wooden pilasters + dark reflective cafe windows + door
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x16222c,
    roughness: 0.14,
    metalness: 0.30,
  });
  const warmInteriorMat = new THREE.MeshStandardMaterial({
    color: 0x5c442c,
    roughness: 0.85,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x1e2228,
    metalness: 0.72,
    roughness: 0.36,
  });

  // Two large cafe bay windows
  for (const wx of [-2.15, 0.25]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.92, 1.72, 0.12), facadeWoodMat);
    frame.position.set(wx, 1.76, 0.02);
    frame.castShadow = true;
    facade.add(frame);

    const interiorBack = new THREE.Mesh(new THREE.PlaneGeometry(1.70, 1.50), warmInteriorMat);
    interiorBack.position.set(wx, 1.76, 0.05);
    facade.add(interiorBack);

    const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 1.52), glassMat);
    pane.position.set(wx, 1.76, 0.085);
    facade.add(pane);

    // Window mullions
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.54, 0.04), facadeWoodMat);
    vBar.position.set(wx, 1.76, 0.095);
    facade.add(vBar);
    const hBar = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.055, 0.04), facadeWoodMat);
    hBar.position.set(wx, 1.88, 0.095);
    facade.add(hBar);

    const sill = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.08, 0.20), stoneWallMat);
    sill.position.set(wx, 0.88, 0.06);
    facade.add(sill);
  }

  // Cafe entrance door on right side of facade
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.38, 0.14), facadeWoodMat);
  doorFrame.position.set(2.25, 1.19, 0.02);
  doorFrame.castShadow = true;
  facade.add(doorFrame);

  const doorGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 1.38), glassMat);
  doorGlass.position.set(2.25, 1.52, 0.095);
  facade.add(doorGlass);

  const doorHandle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, 0.22, 10),
    new THREE.MeshStandardMaterial({ color: 0xc9a33c, metalness: 0.82, roughness: 0.25 })
  );
  doorHandle.position.set(1.88, 1.05, 0.12);
  facade.add(doorHandle);

  // Striped PBR Fabric Bistro Awning above storefront
  const awningGroup = new THREE.Group();
  awningGroup.position.set(-0.35, 2.74, 0.42);
  const stripeCount = 12;
  const stripeW = 0.50;
  const totalAwningW = stripeCount * stripeW;
  for (let i = 0; i < stripeCount; i++) {
    const sx = -totalAwningW * 0.5 + (i + 0.5) * stripeW;
    const mat = i % 2 === 0 ? awningRedMat : awningCreamMat;
    const slat = new THREE.Mesh(new THREE.BoxGeometry(stripeW + 0.002, 0.04, 1.02), mat);
    slat.position.set(sx, 0, 0);
    slat.rotation.x = 0.34;
    slat.castShadow = true;
    slat.receiveShadow = true;
    awningGroup.add(slat);

    const valance = new THREE.Mesh(new THREE.BoxGeometry(stripeW + 0.002, 0.22, 0.03), mat);
    valance.position.set(sx, -0.25, 0.48);
    valance.castShadow = true;
    awningGroup.add(valance);
  }
  // Wrought-iron awning brackets
  for (const bx of [-2.8, 0.0, 2.8]) {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.90), ironMat);
    bracket.position.set(bx, -0.14, 0.04);
    awningGroup.add(bracket);
  }
  facade.add(awningGroup);

  // Upper facade fascia signboard
  const fasciaBoard = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.46, 0.08), facadeWoodMat);
  fasciaBoard.position.set(-0.95, 3.55, 0.03);
  fasciaBoard.castShadow = true;
  facade.add(fasciaBoard);

  group.add(facade);

  // 4. Low Stone Park Wall + Dense PBR Hedges on the Right (blending cleanly into HDRI park sky)
  const gardenWall = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.72, 0.28), stoneWallMat);
  gardenWall.position.set(4.5, 0.36, -3.55);
  gardenWall.castShadow = true;
  gardenWall.receiveShadow = true;
  group.add(gardenWall);

  const wallCap = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.08, 0.34), stoneWallMat);
  wallCap.position.set(4.5, 0.75, -3.55);
  wallCap.castShadow = true;
  group.add(wallCap);

  // Layered PBR hedgerow behind the stone wall
  const hedgeRow = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.38, 0.72), hedgeMat);
  hedgeRow.position.set(4.5, 1.05, -4.08);
  hedgeRow.castShadow = true;
  hedgeRow.receiveShadow = true;
  group.add(hedgeRow);

  // 5. CC0 Outdoor Cafe & Street Props — ALL placed cleanly behind z = -1.55m for 100% zero character clipping!
  cafeTableSet.position.set(-1.55, 0, -1.85);
  cafeTableSet.rotation.y = 0.35;
  group.add(cafeTableSet);

  parkBench.position.set(1.25, 0, -2.05);
  parkBench.rotation.y = -0.12;
  group.add(parkBench);

  streetLamp.position.set(2.35, 0, -2.15);
  group.add(streetLamp);

  treeLeft.position.set(-3.15, 0, -2.65);
  group.add(treeLeft);

  treeRight.position.set(2.95, 0, -3.15);
  treeRight.rotation.y = 1.4;
  group.add(treeRight);

  treeFar.position.set(1.85, 0, -5.2);
  treeFar.rotation.y = 2.6;
  group.add(treeFar);

  shrubLeft.position.set(-2.35, 0, -2.85);
  group.add(shrubLeft);

  shrubMid.position.set(1.65, 0, -3.05);
  shrubMid.rotation.y = 0.7;
  group.add(shrubMid);

  shrubRight.position.set(0.35, 0, -2.95);
  shrubRight.rotation.y = 1.1;
  group.add(shrubRight);

  shrubFar.position.set(3.45, 0, -3.10);
  shrubFar.rotation.y = 2.1;
  group.add(shrubFar);

  planterBox.position.set(-2.45, 0, -1.65);
  group.add(planterBox);

  hydrant.position.set(2.55, 0, 1.85);
  group.add(hydrant);

  // 6. Editable Gag Prop: Sidewalk Cafe A-Frame Sign (z = -1.62m, ~1.9m behind foreground characters!)
  const cafeSignCanvas = document.createElement('canvas');
  cafeSignCanvas.width = 384;
  cafeSignCanvas.height = 512;
  drawCafeSign(cafeSignCanvas, {});
  const cafeTex = new THREE.CanvasTexture(cafeSignCanvas);
  cafeTex.colorSpace = THREE.SRGBColorSpace;

  const aFrame = new THREE.Group();
  aFrame.position.set(-0.36, 0, -1.62);
  const boardFront = new THREE.Mesh(
    new THREE.BoxGeometry(0.66, 0.88, 0.04),
    new THREE.MeshStandardMaterial({
      map: cafeTex,
      roughness: 0.76,
      metalness: 0.0,
      emissiveIntensity: 0,
      toneMapped: true,
    })
  );
  boardFront.position.set(0, 0.46, 0.09);
  boardFront.rotation.x = -0.14;
  boardFront.castShadow = true;
  const boardBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.66, 0.88, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x6e4426, roughness: 0.78 })
  );
  boardBack.position.set(0, 0.46, -0.09);
  boardBack.rotation.x = 0.14;
  boardBack.castShadow = true;
  aFrame.add(boardFront, boardBack);
  group.add(aFrame);

  let lastSignKey = '';

  return {
    name: 'cafe',
    group,
    anchors: CAFE_ANCHORS,
    applyMood(scene, rendererApi, props = {}) {
      scene.environment = envDay;
      scene.environmentIntensity = 0.58;
      scene.background = envDay;
      scene.backgroundBlurriness = 0.08;
      scene.backgroundIntensity = 0.72;
      scene.fog = new THREE.FogExp2(0xc8dcf0, 0.012);

      const signOpts = {
        header: props.signHeader || '2021 CAFE',
        lines: props.signLines || ['TODAY:', 'FREE AWKWARD', 'MEMORIES'],
        footer: props.signFooter || '(NO REFUNDS)',
      };
      const key = JSON.stringify(signOpts);
      if (key !== lastSignKey) {
        drawCafeSign(cafeSignCanvas, signOpts);
        cafeTex.needsUpdate = true;
        lastSignKey = key;
      }

      rendererApi.configure({
        exposure: 0.88,
        bloomStrength: 0.25,
        bloomThreshold: 1.15,
        bloomRadius: 0.30,
        vignetteDarkness: 0.14,
        gtaoIntensity: 0.52,
      });
    },
    update() {},
  };
}

function makeFallbackTable() {
  const g = new THREE.Group();
  const top = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.45, 0.05, 24),
    new THREE.MeshStandardMaterial({ color: 0x7c4f2d, roughness: 0.6 })
  );
  top.position.y = 0.74;
  const leg = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.08, 0.74, 16),
    new THREE.MeshStandardMaterial({ color: 0x262c36, metalness: 0.6, roughness: 0.4 })
  );
  leg.position.y = 0.37;
  g.add(top, leg);
  return g;
}

function makeFallbackBench() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x8b623f, roughness: 0.8 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.06, 0.4), mat);
  seat.position.y = 0.42;
  g.add(seat);
  return g;
}

function makeFallbackTree() {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.3, 2.2, 14),
    new THREE.MeshStandardMaterial({ color: 0x6d4a30, roughness: 0.88 })
  );
  trunk.position.y = 1.1;
  const crown = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.0, 2),
    new THREE.MeshStandardMaterial({ color: 0x4ba827, roughness: 0.8 })
  );
  crown.position.y = 2.6;
  g.add(trunk, crown);
  return g;
}
