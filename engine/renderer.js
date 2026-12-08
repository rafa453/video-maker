import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export const RENDER_WIDTH = 1080;
export const RENDER_HEIGHT = 1920;

/**
 * Darkening-only Vignette Shader:
 * Subtly multiplies outer corners toward black (max 25% darkening).
 * Never blends or adds white to the frame edges.
 */
const DarkVignetteShader = {
  uniforms: {
    tDiffuse: { value: null },
    offset: { value: 0.55 },
    darkness: { value: 0.20 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float offset;
    uniform float darkness;
    varying vec2 vUv;
    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec2 centered = (vUv - vec2(0.5)) * 2.0;
      float dist = length(centered);
      float edge = smoothstep(offset, 1.45, dist);
      float darkAmt = clamp(darkness, 0.0, 0.25);
      float factor = 1.0 - darkAmt * edge;
      gl_FragColor = vec4(texel.rgb * factor, texel.a);
    }
  `,
};

/**
 * Photorealistic Blender-like Three.js Renderer + Configurable EffectComposer Stack
 *  - ACESFilmicToneMapping + PCFSoftShadowMap
 *  - GTAOPass (excluding 2D stickman cutout planes from AO override so zero box halos appear)
 *  - HDR-only UnrealBloomPass (threshold >= 1.1 so only emissive lamps/LEDs/neon rings bloom)
 *  - Subtle Darkening-only Edge Vignette (max 25% corner darkening) + OutputPass
 *  - Configurable renderQuality: "draft" | "high"
 */
export function createPhotorealRenderer({
  canvas,
  scene,
  camera,
  width = RENDER_WIDTH,
  height = RENDER_HEIGHT,
  renderQuality = 'high',
} = {}) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  });

  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  // HalfFloat HDR render target for clean linear post-processing + MSAA
  const renderTarget = new THREE.WebGLRenderTarget(width, height, {
    type: THREE.HalfFloatType,
    samples: 4,
  });

  const composer = new EffectComposer(renderer, renderTarget);
  composer.setPixelRatio(1);
  composer.setSize(width, height);

  // 1. Base Scene Pass
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  // 2. Ground-Truth Ambient Occlusion (GTAO) — realistic contact shadows in room corners & under furniture
  const gtaoPass = new GTAOPass(scene, camera, width, height);
  gtaoPass.output = GTAOPass.OUTPUT.Default;
  gtaoPass.blendIntensity = 0.56;
  gtaoPass.updateGtaoMaterial({
    radius: 0.32,
    distanceExponent: 1.5,
    thickness: 1.2,
    scale: 1.0,
    samples: 12,
    distanceFallOff: 1.0,
  });
  gtaoPass.updatePdMaterial({
    lumaPhi: 10,
    depthPhi: 2,
    normalPhi: 3,
    radius: 4,
    radiusExponent: 2,
    rings: 2,
    samples: 8,
  });

  const depthOnlyMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, depthTest: true });

  // Hide 2D alpha-tested stickman planes & volumetric beams during GTAO normal/depth override
  // so 2D stickmen never produce rectangular AO boxes while 3D rooms still get crisp contact AO.
  // Immediately after GTAO blends AO onto the 3D scene, re-render opaque alpha-cutout stickmen
  // against the 3D depth buffer so background AO (cobblestone cracks, chair slats, pillow seams)
  // NEVER bleeds onto stickman faces or bodies while 3D foreground occlusion (e.g. duvet) stays intact.
  const origGtaoRender = gtaoPass.render.bind(gtaoPass);
  gtaoPass.render = (r, writeBuffer, readBuffer, deltaTime, maskActive) => {
    const hiddenForAO = [];
    const stickmanMeshes = [];
    const nonStickmanMeshes = [];
    scene.traverse((obj) => {
      if (obj.visible && obj.userData?.excludeFromAO) {
        obj.visible = false;
        hiddenForAO.push(obj);
      }
      if (obj.isMesh && obj.visible) {
        nonStickmanMeshes.push(obj);
      }
      if (obj.isMesh && obj.userData?.isStickman) {
        stickmanMeshes.push(obj);
      }
    });

    try {
      origGtaoRender(r, writeBuffer, readBuffer, deltaTime, maskActive);
    } finally {
      for (const obj of hiddenForAO) obj.visible = true;
    }

    // Re-composite crisp opaque alpha-cutout stickmen over the AO-shaded 3D buffer using exact 3D depth
    const activeStickmen = stickmanMeshes.filter((m) => {
      let cur = m;
      while (cur) {
        if (!cur.visible) return false;
        cur = cur.parent;
      }
      return true;
    });
    if (activeStickmen.length === 0) return;

    const target = gtaoPass.renderToScreen ? null : writeBuffer;
    const savedAutoClear = r.autoClear;
    const savedBg = scene.background;
    const savedOverride = scene.overrideMaterial;
    const savedShadowAuto = r.shadowMap.autoUpdate;

    try {
      r.setRenderTarget(target);
      r.autoClear = false;
      r.shadowMap.autoUpdate = false;
      scene.background = null;

      // Pass A: Populate depth buffer of target with 3D environment only (colorWrite=false)
      r.clearDepth();
      for (const obj of hiddenForAO) obj.visible = false;
      scene.overrideMaterial = depthOnlyMat;
      r.render(scene, camera);
      scene.overrideMaterial = savedOverride;
      for (const obj of hiddenForAO) obj.visible = true;

      // Pass B: Render only visible stickman cutout meshes with depthTest=true so 3D foreground
      // objects (e.g. duvet) still occlude them while background AO is 100% replaced by solid stickmen
      for (const m of nonStickmanMeshes) m.visible = false;
      for (const obj of hiddenForAO) {
        if (!obj.userData?.isStickman) obj.visible = false;
      }
      r.render(scene, camera);
    } finally {
      scene.overrideMaterial = savedOverride;
      for (const m of nonStickmanMeshes) m.visible = true;
      for (const obj of hiddenForAO) obj.visible = true;
      scene.background = savedBg;
      r.autoClear = savedAutoClear;
      r.shadowMap.autoUpdate = savedShadowAuto;
    }
  };
  composer.addPass(gtaoPass);

  // 3. HDR-Only Selective Bloom (threshold >= 1.1 so normal white surfaces/stickmen/signs NEVER bloom)
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(width, height),
    0.28, // strength (0.25-0.35)
    0.30, // radius
    1.15  // threshold (>= 1.1 HDR-only)
  );
  composer.addPass(bloomPass);

  // 4. OutputPass (ACES Filmic tone mapping + sRGB transform applied once)
  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  // 5. Subtle Darkening-Only Edge Vignette (applied in display space, strictly darkens corners up to 25%)
  const vignettePass = new ShaderPass(DarkVignetteShader);
  vignettePass.uniforms.offset.value = 0.55;
  vignettePass.uniforms.darkness.value = 0.20;
  composer.addPass(vignettePass);

  let currentQuality = 'high';

  function setQuality(quality) {
    currentQuality = quality === 'draft' ? 'draft' : 'high';
    const isHigh = currentQuality === 'high';
    gtaoPass.enabled = isHigh;
    bloomPass.enabled = true;
    vignettePass.enabled = true;
  }

  function configure({
    exposure,
    bloomStrength,
    bloomThreshold,
    bloomRadius,
    gtaoIntensity,
    vignetteDarkness,
    vignetteOffset,
  } = {}) {
    if (exposure !== undefined) renderer.toneMappingExposure = exposure;
    if (bloomStrength !== undefined) bloomPass.strength = Math.min(0.35, Math.max(0.0, bloomStrength));
    if (bloomThreshold !== undefined) bloomPass.threshold = Math.max(1.1, bloomThreshold);
    if (bloomRadius !== undefined) bloomPass.radius = bloomRadius;
    if (gtaoIntensity !== undefined) {
      gtaoPass.blendIntensity = gtaoIntensity;
    }
    if (vignetteDarkness !== undefined) {
      vignettePass.uniforms.darkness.value = Math.min(0.25, Math.max(0.0, vignetteDarkness));
    }
    if (vignetteOffset !== undefined) {
      vignettePass.uniforms.offset.value = vignetteOffset;
    }
  }

  // Retained as a no-op for caller compatibility after removing BokehPass
  function setFocusOnWorldPoint() {}

  function render() {
    composer.render();
  }

  function dispose() {
    renderTarget.dispose();
    gtaoPass.dispose?.();
    bloomPass.dispose?.();
    composer.dispose?.();
    renderer.dispose();
  }

  setQuality(renderQuality);

  return {
    renderer,
    composer,
    passes: { renderPass, gtaoPass, bloomPass, outputPass, vignettePass },
    setQuality,
    getQuality: () => currentQuality,
    configure,
    setFocusOnWorldPoint,
    render,
    dispose,
  };
}
