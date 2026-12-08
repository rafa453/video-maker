import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ASSET_MANIFEST } from './assetManifest.js';

/**
 * Cached Photorealistic Asset Loader (.glb, .hdr via RGBELoader + PMREMGenerator, PBR textures)
 * Every load includes graceful procedural fallbacks so episodes never crash if a single asset fails.
 */
export class AssetLoader {
  constructor(renderer) {
    this.renderer = renderer;
    this.gltfLoader = new GLTFLoader();
    this.rgbeLoader = new RGBELoader();
    this.textureLoader = new THREE.TextureLoader();
    this.pmremGenerator = new THREE.PMREMGenerator(renderer);
    this.pmremGenerator.compileEquirectangularShader();

    this.maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    this.modelCache = new Map();
    this.hdriCache = new Map();
    this.pbrCache = new Map();
    this.statusLog = [];
  }

  _url(localPath) {
    return '/' + localPath.replace(/^\/+/, '');
  }

  /**
   * Load & normalize a cached CC0 .glb model (aligned to ground y = 0, centered X/Z).
   * Returns a cloned Group ready to place in any environment, or calls fallbackBuilder() on error.
   */
  async loadModel(key, options = {}) {
    const {
      targetHeight = null,
      targetWidth = null,
      targetDepth = null,
      scaleMultiplier = 1.0,
      castShadow = true,
      receiveShadow = true,
      fallbackBuilder = null,
    } = options;

    const entry = ASSET_MANIFEST.models[key];
    if (!entry) {
      return this._useFallback('model', key, 'Unknown manifest key', fallbackBuilder);
    }

    try {
      let baseScene = this.modelCache.get(key);
      if (!baseScene) {
        const gltf = await this.gltfLoader.loadAsync(this._url(entry.localPath));
        baseScene = gltf.scene;
        this.modelCache.set(key, baseScene);
        this.statusLog.push({ type: 'model', key, status: 'loaded', path: entry.localPath });
      }

      const clone = baseScene.clone(true);
      clone.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = castShadow;
          child.receiveShadow = receiveShadow;
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          for (const mat of mats) {
            if (!mat) continue;
            if (mat.map) mat.map.anisotropy = this.maxAnisotropy;
            if (mat.normalMap) mat.normalMap.anisotropy = this.maxAnisotropy;
            if (mat.roughnessMap) mat.roughnessMap.anisotropy = this.maxAnisotropy;
          }
        }
      });

      // Normalize bounding box: scale to requested metric dimension and ground at y = 0
      const box = new THREE.Box3().setFromObject(clone);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());

      let scale = 1.0;
      if (targetHeight && size.y > 0.0001) {
        scale = targetHeight / size.y;
      } else if (targetWidth && size.x > 0.0001) {
        scale = targetWidth / size.x;
      } else if (targetDepth && size.z > 0.0001) {
        scale = targetDepth / size.z;
      }
      scale *= scaleMultiplier;

      const wrapper = new THREE.Group();
      wrapper.name = `glb_${key}`;
      clone.scale.setScalar(scale);
      clone.position.set(
        -center.x * scale,
        -box.min.y * scale,
        -center.z * scale
      );
      wrapper.add(clone);
      wrapper.userData.assetKey = key;
      wrapper.userData.isFallback = false;
      return wrapper;
    } catch (err) {
      return this._useFallback('model', key, err.message, fallbackBuilder);
    }
  }

  /**
   * Load & prefilter a cached CC0 .hdr environment map using RGBELoader + PMREMGenerator.
   */
  async loadHdri(key) {
    if (this.hdriCache.has(key)) {
      return this.hdriCache.get(key);
    }

    const entry = ASSET_MANIFEST.hdris[key];
    if (!entry) {
      return this._fallbackHdri(key, 'Unknown HDRI key');
    }

    try {
      const hdrTexture = await this.rgbeLoader.loadAsync(this._url(entry.localPath));
      hdrTexture.mapping = THREE.EquirectangularReflectionMapping;
      const pmremRT = this.pmremGenerator.fromEquirectangular(hdrTexture);
      hdrTexture.dispose();

      const envMap = pmremRT.texture;
      this.hdriCache.set(key, envMap);
      this.statusLog.push({ type: 'hdri', key, status: 'loaded', path: entry.localPath });
      return envMap;
    } catch (err) {
      return this._fallbackHdri(key, err.message);
    }
  }

  _fallbackHdri(key, reason) {
    console.warn(`[AssetLoader] HDRI "${key}" fallback (${reason})`);
    this.statusLog.push({ type: 'hdri', key, status: 'fallback', reason });
    const room = new RoomEnvironment();
    const envMap = this.pmremGenerator.fromScene(room, 0.04).texture;
    room.dispose();
    this.hdriCache.set(key, envMap);
    return envMap;
  }

  /**
   * Load cached CC0 PBR texture set (diff albedo + rough roughness + nor OpenGL normal map)
   * and return a configured THREE.MeshStandardMaterial.
   */
  async loadPbrMaterial(key, options = {}) {
    const {
      repeat = [1, 1],
      color = 0xffffff,
      roughness = 1.0,
      metalness = 0.0,
      normalScale = 0.85,
      side = THREE.FrontSide,
      fallbackColor = 0x808080,
    } = options;

    const entry = ASSET_MANIFEST.textures[key];
    if (!entry) {
      this.statusLog.push({ type: 'texture', key, status: 'fallback', reason: 'Unknown texture key' });
      return new THREE.MeshStandardMaterial({ color: fallbackColor, roughness: 0.8, metalness, side });
    }

    try {
      let rawMaps = this.pbrCache.get(key);
      if (!rawMaps) {
        const base = this._url(entry.localDir);
        const [diff, rough, nor] = await Promise.all([
          this.textureLoader.loadAsync(`${base}/diff.jpg`).catch(() => null),
          this.textureLoader.loadAsync(`${base}/rough.jpg`).catch(() => null),
          this.textureLoader.loadAsync(`${base}/nor.jpg`).catch(() => null),
        ]);
        rawMaps = { diff, rough, nor };
        this.pbrCache.set(key, rawMaps);
        this.statusLog.push({
          type: 'texture',
          key,
          status: diff ? 'loaded' : 'partial_fallback',
          maps: { diff: Boolean(diff), rough: Boolean(rough), nor: Boolean(nor) },
        });
      }

      const prepTex = (src, isColor) => {
        if (!src) return null;
        const tex = src.clone();
        tex.needsUpdate = true;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repeat[0], repeat[1]);
        tex.anisotropy = this.maxAnisotropy;
        tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        return tex;
      };

      const map = prepTex(rawMaps.diff, true);
      const roughnessMap = prepTex(rawMaps.rough, false);
      const normalMap = prepTex(rawMaps.nor, false);

      return new THREE.MeshStandardMaterial({
        color: map ? color : fallbackColor,
        map: map || undefined,
        roughnessMap: roughnessMap || undefined,
        normalMap: normalMap || undefined,
        normalScale: new THREE.Vector2(normalScale, normalScale),
        roughness: roughnessMap ? roughness : Math.min(0.92, roughness * 0.85),
        metalness,
        side,
      });
    } catch (err) {
      console.warn(`[AssetLoader] PBR "${key}" fallback (${err.message})`);
      this.statusLog.push({ type: 'texture', key, status: 'fallback', reason: err.message });
      return new THREE.MeshStandardMaterial({ color: fallbackColor, roughness: 0.82, metalness, side });
    }
  }

  _useFallback(type, key, reason, fallbackBuilder) {
    console.warn(`[AssetLoader] ${type} "${key}" fallback (${reason})`);
    this.statusLog.push({ type, key, status: 'fallback', reason });
    const fb = fallbackBuilder ? fallbackBuilder() : new THREE.Group();
    fb.userData.assetKey = key;
    fb.userData.isFallback = true;
    return fb;
  }

  getSummary() {
    return this.statusLog;
  }

  dispose() {
    this.pmremGenerator.dispose();
  }
}
