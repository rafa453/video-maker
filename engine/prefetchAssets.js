import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ASSET_MANIFEST } from './assetManifest.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORKSPACE_ROOT = path.resolve(__dirname, '..');

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function pad4(buf, padByte = 0x00) {
  const rem = buf.length % 4;
  if (rem === 0) return buf;
  return Buffer.concat([buf, Buffer.alloc(4 - rem, padByte)]);
}

async function fetchJson(url) {
  const resp = await fetch(url, { headers: { 'User-Agent': 'rea-video-engine/1.0' } });
  if (!resp.ok) throw new Error(`HTTP ${resp.status} for ${url}`);
  return resp.json();
}

async function fetchBuffer(url) {
  const resp = await fetch(url, { headers: { 'User-Agent': 'rea-video-engine/1.0' } });
  if (!resp.ok) throw new Error(`HTTP ${resp.status} for ${url}`);
  return Buffer.from(await resp.arrayBuffer());
}

/**
 * Packs a Poly Haven .gltf + external .bin + image textures into a self-contained binary .glb
 */
function packGltfToGlb(gltfJson, binBuffer, imageBuffersByUri) {
  const gltf = structuredClone(gltfJson);
  const binChunks = [];
  let byteOffset = 0;

  // Primary geometry binary buffer
  const paddedGeo = pad4(binBuffer, 0x00);
  binChunks.push(paddedGeo);
  byteOffset = paddedGeo.length;

  gltf.bufferViews = gltf.bufferViews || [];
  gltf.images = gltf.images || [];

  for (const img of gltf.images) {
    if (!img.uri) continue;
    const rawUri = decodeURIComponent(img.uri);
    const imgBuf =
      imageBuffersByUri.get(rawUri) ||
      imageBuffersByUri.get(path.basename(rawUri));
    if (!imgBuf) {
      throw new Error(`Missing image buffer for glTF image URI: ${img.uri}`);
    }
    const ext = path.extname(rawUri).toLowerCase();
    const mimeType =
      ext === '.png' ? 'image/png' :
      ext === '.webp' ? 'image/webp' : 'image/jpeg';

    const bvIndex = gltf.bufferViews.length;
    gltf.bufferViews.push({
      buffer: 0,
      byteOffset,
      byteLength: imgBuf.length,
    });

    img.bufferView = bvIndex;
    img.mimeType = mimeType;
    delete img.uri;

    const paddedImg = pad4(imgBuf, 0x00);
    binChunks.push(paddedImg);
    byteOffset += paddedImg.length;
  }

  const totalBin = Buffer.concat(binChunks);
  gltf.buffers = [{ byteLength: totalBin.length }];

  const jsonBuf = pad4(Buffer.from(JSON.stringify(gltf), 'utf8'), 0x20);
  const totalLen = 12 + 8 + jsonBuf.length + 8 + totalBin.length;

  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); // 'glTF'
  header.writeUInt32LE(2, 4);          // version 2
  header.writeUInt32LE(totalLen, 8);

  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonBuf.length, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4); // 'JSON'

  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(totalBin.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4); // 'BIN\0'

  return Buffer.concat([header, jsonHeader, jsonBuf, binHeader, totalBin]);
}

async function downloadModel(key, entry) {
  const dest = path.join(WORKSPACE_ROOT, entry.localPath);
  if (fs.existsSync(dest) && fs.statSync(dest).size > 1024) {
    return { key, status: 'cached', path: entry.localPath };
  }
  ensureDir(path.dirname(dest));
  const files = await fetchJson(`https://api.polyhaven.com/files/${entry.polyhavenId}`);

  // Prefer direct .glb if Poly Haven offers one, else download .gltf + includes and pack to .glb
  const glbEntry = files.glb?.[entry.resolution]?.glb || files.glb?.['1k']?.glb;
  if (glbEntry?.url) {
    const buf = await fetchBuffer(glbEntry.url);
    fs.writeFileSync(dest, buf);
    return { key, status: 'downloaded', bytes: buf.length, path: entry.localPath };
  }

  const gltfEntry = files.gltf?.[entry.resolution]?.gltf || files.gltf?.['1k']?.gltf;
  if (!gltfEntry?.url) {
    throw new Error(`No glTF/GLB entry found on Poly Haven for ${entry.polyhavenId}`);
  }

  const gltfJson = await fetchJson(gltfEntry.url);
  const includes = gltfEntry.include || {};

  let binBuf = Buffer.alloc(0);
  const imageBuffers = new Map();

  await Promise.all(
    Object.entries(includes).map(async ([relPath, info]) => {
      const buf = await fetchBuffer(info.url);
      if (relPath.toLowerCase().endsWith('.bin')) {
        binBuf = buf;
      } else {
        imageBuffers.set(relPath, buf);
        imageBuffers.set(path.basename(relPath), buf);
      }
    })
  );

  const glbBuf = packGltfToGlb(gltfJson, binBuf, imageBuffers);
  fs.writeFileSync(dest, glbBuf);
  return { key, status: 'packed_glb', bytes: glbBuf.length, path: entry.localPath };
}

async function downloadHdri(key, entry) {
  const dest = path.join(WORKSPACE_ROOT, entry.localPath);
  if (fs.existsSync(dest) && fs.statSync(dest).size > 1024) {
    return { key, status: 'cached', path: entry.localPath };
  }
  ensureDir(path.dirname(dest));
  const files = await fetchJson(`https://api.polyhaven.com/files/${entry.polyhavenId}`);
  const hdrUrl = files.hdri?.[entry.resolution]?.hdr?.url || files.hdri?.['1k']?.hdr?.url;
  if (!hdrUrl) throw new Error(`No HDR URL found for ${entry.polyhavenId}`);
  const buf = await fetchBuffer(hdrUrl);
  fs.writeFileSync(dest, buf);
  return { key, status: 'downloaded', bytes: buf.length, path: entry.localPath };
}

function pickTextureUrl(mapNode, res) {
  if (!mapNode) return null;
  const r = mapNode[res] || mapNode['1k'] || mapNode['2k'];
  if (!r) return null;
  return r.jpg?.url || r.png?.url || null;
}

async function downloadTextureSet(key, entry) {
  const destDir = path.join(WORKSPACE_ROOT, entry.localDir);
  const diffPath = path.join(destDir, 'diff.jpg');
  const roughPath = path.join(destDir, 'rough.jpg');
  const norPath = path.join(destDir, 'nor.jpg');

  if (
    fs.existsSync(diffPath) && fs.statSync(diffPath).size > 512 &&
    fs.existsSync(roughPath) && fs.statSync(roughPath).size > 512 &&
    fs.existsSync(norPath) && fs.statSync(norPath).size > 512
  ) {
    return { key, status: 'cached', path: entry.localDir };
  }

  ensureDir(destDir);
  const files = await fetchJson(`https://api.polyhaven.com/files/${entry.polyhavenId}`);
  const diffUrl = pickTextureUrl(files.Diffuse || files.diff, entry.resolution);
  const roughUrl = pickTextureUrl(files.Rough || files.rough || files.arm, entry.resolution);
  const norUrl = pickTextureUrl(files.nor_gl || files.nor_dx, entry.resolution);

  let totalBytes = 0;
  for (const [targetPath, url] of [
    [diffPath, diffUrl],
    [roughPath, roughUrl],
    [norPath, norUrl],
  ]) {
    if (url && (!fs.existsSync(targetPath) || fs.statSync(targetPath).size <= 512)) {
      const buf = await fetchBuffer(url);
      fs.writeFileSync(targetPath, buf);
      totalBytes += buf.length;
    }
  }
  return { key, status: 'downloaded', bytes: totalBytes, path: entry.localDir };
}

export async function ensureAllAssetsCached({ verbose = true } = {}) {
  const results = { models: [], hdris: [], textures: [], warnings: [] };

  const runSafe = async (bucket, fn, key, entry) => {
    try {
      const res = await fn(key, entry);
      results[bucket].push(res);
      if (verbose) {
        const kb = res.bytes ? ` (${(res.bytes / 1024).toFixed(0)} KB)` : '';
        console.log(`  [${bucket}] ${key}: ${res.status}${kb}`);
      }
    } catch (err) {
      const msg = `[${bucket}] ${key} failed (${err.message}) — runtime will use procedural fallback.`;
      results.warnings.push(msg);
      if (verbose) console.warn(`  WARN: ${msg}`);
    }
  };

  if (verbose) console.log('Checking & caching CC0 Poly Haven assets...');

  // Download in moderate parallel batches to be polite to Poly Haven CDN
  const modelEntries = Object.entries(ASSET_MANIFEST.models);
  for (let i = 0; i < modelEntries.length; i += 4) {
    await Promise.all(
      modelEntries.slice(i, i + 4).map(([k, e]) => runSafe('models', downloadModel, k, e))
    );
  }

  await Promise.all(
    Object.entries(ASSET_MANIFEST.hdris).map(([k, e]) => runSafe('hdris', downloadHdri, k, e))
  );

  await Promise.all(
    Object.entries(ASSET_MANIFEST.textures).map(([k, e]) => runSafe('textures', downloadTextureSet, k, e))
  );

  return results;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  ensureAllAssetsCached({ verbose: true })
    .then((r) => {
      console.log(`Done! Models: ${r.models.length}, HDRIs: ${r.hdris.length}, Textures: ${r.textures.length}, Warnings: ${r.warnings.length}`);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
