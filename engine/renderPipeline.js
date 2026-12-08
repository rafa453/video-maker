#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createServer as createViteServer } from 'vite';
import { chromium } from 'playwright';
import { ensureAllAssetsCached } from './prefetchAssets.js';
import { buildEpisodeAudio, MUSIC_STYLES } from './audioEngine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORKSPACE_ROOT = path.resolve(__dirname, '..');

const VALID_ENVS = {
  bedroom: ['slot_bed', 'slot_left', 'slot_center', 'slot_right'],
  cafe: ['slot_left', 'slot_center', 'slot_center_right', 'slot_right', 'slot_two_shot_mid', 'slot_three_shot_mid'],
  brainArchive: ['slot_left', 'slot_center', 'slot_right', 'slot_console'],
  office: ['slot_desk', 'slot_left', 'slot_center', 'slot_right'],
  livingRoom: ['slot_left', 'slot_center', 'slot_right', 'slot_two_shot_mid'],
};

const VALID_POSES = new Set([
  'idle', 'lying_bed', 'sitting_shocked', 'sitting_slump',
  'waving', 'wave_droop', 'walking', 'typing', 'facepalm', 'button_slam', 'reach_lamp',
]);

const VALID_EXPRESSIONS = new Set([
  'neutral', 'happy', 'cringe', 'wide_eyed', 'exhausted', 'sleeping', 'smug',
]);

const VALID_CAMERAS = new Set([
  'static_medium', 'slow_push_in', 'pull_back_reveal', 'closeup_face', 'over_shoulder',
  'orbit_arc', 'crane_reveal', 'low_angle_hero', 'dutch_panic', 'lateral_parallax',
]);

export function validateEpisode(episode) {
  const errors = [];
  if (!episode || typeof episode !== 'object') {
    return ['Episode JSON must be a valid object.'];
  }
  if (!episode.id) errors.push('Missing required field: id');
  if (!episode.durationSec || episode.durationSec <= 0) errors.push('Missing/invalid durationSec');
  if (!Array.isArray(episode.shots) || episode.shots.length === 0) {
    errors.push('Episode must contain at least one shot in shots[]');
  }
  if (episode.renderQuality && !['draft', 'high'].includes(episode.renderQuality)) {
    errors.push(`Invalid renderQuality "${episode.renderQuality}" (expected "draft" or "high")`);
  }

  const charIds = new Set(Object.keys(episode.characters || {}));

  for (const [idx, shot] of (episode.shots || []).entries()) {
    const label = `shots[${idx}] (${shot.id || 'unnamed'})`;
    if (!VALID_ENVS[shot.environment]) {
      errors.push(`${label}: unknown environment "${shot.environment}". Valid: ${Object.keys(VALID_ENVS).join(', ')}`);
      continue;
    }
    const validSlots = new Set(VALID_ENVS[shot.environment]);
    if (typeof shot.startSec !== 'number' || typeof shot.endSec !== 'number' || shot.endSec <= shot.startSec) {
      errors.push(`${label}: invalid startSec/endSec (${shot.startSec}..${shot.endSec})`);
    }
    if (shot.camera) {
      const cam = shot.camera;
      if (cam.preset && !VALID_CAMERAS.has(cam.preset)) {
        errors.push(`${label}: unknown camera preset "${cam.preset}". Valid: ${[...VALID_CAMERAS].join(', ')}`);
      }
      if (cam.targetSlot && !validSlots.has(cam.targetSlot)) {
        errors.push(`${label}: camera targetSlot "${cam.targetSlot}" is not valid in "${shot.environment}"`);
      }
      if (cam.endTargetSlot && !validSlots.has(cam.endTargetSlot)) {
        errors.push(`${label}: camera endTargetSlot "${cam.endTargetSlot}" is not valid in "${shot.environment}"`);
      }
      if (cam.handheld !== undefined && (typeof cam.handheld !== 'number' || Number.isNaN(cam.handheld) || cam.handheld < 0 || cam.handheld > 1)) {
        errors.push(`${label}: camera.handheld must be a number between 0.0 and 1.0 (got ${cam.handheld})`);
      }
      if (cam.shake !== undefined) {
        const shakes = Array.isArray(cam.shake) ? cam.shake : [cam.shake];
        for (const [sIdx, sh] of shakes.entries()) {
          if (!sh || typeof sh !== 'object' || typeof sh.atSec !== 'number' || sh.atSec < 0) {
            errors.push(`${label}: camera.shake[${sIdx}] must be an object with numeric atSec >= 0`);
            continue;
          }
          if (sh.intensity !== undefined && (typeof sh.intensity !== 'number' || sh.intensity < 0)) {
            errors.push(`${label}: camera.shake[${sIdx}].intensity must be a number >= 0`);
          }
          if (sh.durationSec !== undefined && (typeof sh.durationSec !== 'number' || sh.durationSec <= 0)) {
            errors.push(`${label}: camera.shake[${sIdx}].durationSec must be a number > 0`);
          }
        }
      }
      for (const numKey of ['rollDeg', 'startRollDeg', 'endRollDeg', 'startAngleDeg', 'endAngleDeg', 'radius', 'startRadius', 'endRadius']) {
        if (cam[numKey] !== undefined && (typeof cam[numKey] !== 'number' || !Number.isFinite(cam[numKey]))) {
          errors.push(`${label}: camera.${numKey} must be a finite number`);
        }
      }
    }

    for (const member of shot.cast || []) {
      if (!charIds.has(member.character)) {
        errors.push(`${label}: unknown character "${member.character}"`);
      }
      if (member.slot && !validSlots.has(member.slot)) {
        errors.push(`${label}: invalid slot "${member.slot}" for environment "${shot.environment}"`);
      }
      if (member.pose && !VALID_POSES.has(member.pose)) {
        errors.push(`${label}: unknown pose "${member.pose}"`);
      }
      if (member.expression && !VALID_EXPRESSIONS.has(member.expression)) {
        errors.push(`${label}: unknown expression "${member.expression}"`);
      }
      for (const act of member.actions || []) {
        if (act.type === 'walk_to_slot' && act.toSlot && !validSlots.has(act.toSlot)) {
          errors.push(`${label}: walk_to_slot target "${act.toSlot}" is not valid in "${shot.environment}"`);
        }
      }
    }
  }

  // Validate voiceover entries (prevent duplicate IDs or malformed timings)
  const voIds = new Set();
  for (const [idx, seg] of (episode.audio?.voiceover || []).entries()) {
    const label = `audio.voiceover[${idx}] (${seg.id || 'unnamed'})`;
    if (seg.id) {
      if (voIds.has(seg.id)) {
        errors.push(`${label}: duplicate voiceover id "${seg.id}"`);
      }
      voIds.add(seg.id);
    }
    if (typeof seg.startSec !== 'number' || seg.startSec < 0 || seg.startSec >= episode.durationSec) {
      errors.push(`${label}: invalid startSec (${seg.startSec})`);
    }
    if (!seg.wav && !seg.text) {
      errors.push(`${label}: must specify either "wav" or "text"`);
    }
    if (seg.rate !== undefined && !/^[+-]?\d+%$/.test(String(seg.rate))) {
      errors.push(`${label}: invalid rate "${seg.rate}" (expected e.g. "+5%" or "-5%")`);
    }
    if (seg.pitch !== undefined && !/^[+-]?\d+Hz$/.test(String(seg.pitch))) {
      errors.push(`${label}: invalid pitch "${seg.pitch}" (expected e.g. "+3Hz" or "-4Hz")`);
    }
  }
  const musicStyle = episode.audio?.music?.style;
  if (musicStyle !== undefined && !MUSIC_STYLES.includes(musicStyle)) {
    errors.push(`audio.music.style: unknown style "${musicStyle}". Valid: ${MUSIC_STYLES.join(', ')}`);
  }
  return errors;
}

async function main() {
  const args = process.argv.slice(2);
  const episodeArg = args.find((a) => !a.startsWith('--'));
  const validateOnly = args.includes('--validate');
  const audioOnly = args.includes('--audio-only');
  const remuxAudio = args.includes('--remux-audio');
  const qualityFlag = args.find((a) => a.startsWith('--quality='))?.split('=')[1];

  if (!episodeArg) {
    console.error('Usage: node engine/renderPipeline.js episodes/<file>.json [--validate] [--audio-only] [--remux-audio] [--quality=draft|high]');
    process.exit(1);
  }

  const episodeAbsPath = path.resolve(WORKSPACE_ROOT, episodeArg);
  if (!fs.existsSync(episodeAbsPath)) {
    console.error(`Episode file not found: ${episodeAbsPath}`);
    process.exit(1);
  }

  const episode = JSON.parse(fs.readFileSync(episodeAbsPath, 'utf8'));
  const validationErrors = validateEpisode(episode);
  if (validationErrors.length > 0) {
    console.error('Episode validation FAILED:');
    for (const err of validationErrors) console.error('  - ' + err);
    process.exit(1);
  }
  console.log(`Validated episode "${episode.id}" (${episode.shots.length} shots, ${episode.durationSec}s @ ${episode.fps || 30}fps).`);

  if (validateOnly) {
    console.log('Validation OK (--validate mode, skipping render).');
    process.exit(0);
  }

  const outMp4 = path.resolve(WORKSPACE_ROOT, episode.outputFile || `output/${episode.id}.mp4`);
  const workDir = path.join(WORKSPACE_ROOT, 'output', '.render_cache', episode.id);
  const mixWav = path.join(workDir, 'mix_master.wav');
  fs.mkdirSync(workDir, { recursive: true });
  fs.mkdirSync(path.dirname(outMp4), { recursive: true });

  // FAST PATH 1: --audio-only (export mastered MP3 preview in seconds, zero Three.js rendering)
  if (audioOnly) {
    const previewMp3 = path.join(WORKSPACE_ROOT, 'output', `${episode.id}_audio_preview.mp3`);
    console.log('Building mastered audio preview (--audio-only, -14.0 LUFS)...');
    const t0 = Date.now();
    await buildEpisodeAudio(episode, WORKSPACE_ROOT, previewMp3, { format: 'mp3' });
    const kb = (fs.statSync(previewMp3).size / 1024).toFixed(1);
    const sec = ((Date.now() - t0) / 1000).toFixed(1);
    console.log(`SUCCESS: ${path.relative(WORKSPACE_ROOT, previewMp3)} (${kb} KB, ${sec}s)`);
    process.exit(0);
  }

  // FAST PATH 2: --remux-audio (rebuild mastered audio and swap track onto existing MP4 with -c:v copy)
  if (remuxAudio) {
    if (!fs.existsSync(outMp4)) {
      console.error(`Cannot --remux-audio: existing video not found at ${path.relative(WORKSPACE_ROOT, outMp4)}`);
      process.exit(1);
    }
    const t0 = Date.now();
    console.log('Rebuilding mastered audio mix (--remux-audio, -14.0 LUFS)...');
    await buildEpisodeAudio(episode, WORKSPACE_ROOT, mixWav, { format: 'wav' });
    const tmpMp4 = `${outMp4}.remux_tmp.mp4`;
    console.log(`Remuxing audio onto ${path.relative(WORKSPACE_ROOT, outMp4)} (-c:v copy)...`);
    execFileSync(
      'ffmpeg',
      [
        '-y', '-v', 'error',
        '-i', outMp4,
        '-i', mixWav,
        '-map', '0:v:0', '-map', '1:a:0',
        '-c:v', 'copy',
        '-c:a', 'aac', '-b:a', '192k', '-ac', '2',
        '-shortest', '-movflags', '+faststart',
        tmpMp4,
      ],
      { stdio: 'inherit' }
    );
    fs.renameSync(tmpMp4, outMp4);
    const mb = (fs.statSync(outMp4).size / 1024 / 1024).toFixed(2);
    const sec = ((Date.now() - t0) / 1000).toFixed(1);
    console.log(`SUCCESS: ${path.relative(WORKSPACE_ROOT, outMp4)} (${mb} MB, audio remuxed in ${sec}s)`);
    process.exit(0);
  }

  const renderQuality = qualityFlag || episode.renderQuality || 'high';
  const fps = episode.fps || 30;
  const totalFrames = Math.round(episode.durationSec * fps);
  const framesDir = path.join(workDir, 'frames');

  fs.mkdirSync(framesDir, { recursive: true });
  for (const f of fs.readdirSync(framesDir)) {
    if (f.startsWith('frame_') && f.endsWith('.png')) {
      fs.unlinkSync(path.join(framesDir, f));
    }
  }

  // STEP 1: Ensure CC0 Poly Haven models, HDRIs, and PBR textures are cached locally
  await ensureAllAssetsCached({ verbose: true });

  // STEP 2: Build synchronized & mastered Voiceover + SFX + Music mix (-14.0 LUFS)
  console.log('Building mastered audio mix (Edge Neural TTS + auto-ducked BGM + SFX, -14.0 LUFS)...');
  await buildEpisodeAudio(episode, WORKSPACE_ROOT, mixWav, { format: 'wav' });
  console.log(`  Audio mix ready: ${path.relative(WORKSPACE_ROOT, mixWav)}`);

  // STEP 3: Start embedded Vite server + capture deterministic 1080x1920 @ 30fps frames via Playwright
  const viteServer = await createViteServer({
    root: WORKSPACE_ROOT,
    logLevel: 'error',
    server: { port: 5179, strictPort: false, host: '127.0.0.1' },
  });
  await viteServer.listen();
  const port = viteServer.httpServer.address().port;
  const relEpisodePath = path.relative(WORKSPACE_ROOT, episodeAbsPath).replace(/\\/g, '/');
  const stageUrl = `http://127.0.0.1:${port}/?episode=${encodeURIComponent(relEpisodePath)}&quality=${encodeURIComponent(renderQuality)}`;

  let browser;
  const pageErrors = [];
  const tStart = Date.now();
  try {
    console.log(`Launching headless Chromium (renderQuality=${renderQuality}, ${totalFrames} frames @ 1080x1920)...`);
    browser = await chromium.launch({
      headless: true,
      args: ['--use-gl=angle', '--enable-webgl', '--ignore-gpu-blocklist'],
    });
    const page = await browser.newPage({
      viewport: { width: 1080, height: 1920 },
      deviceScaleFactor: 1,
    });
    page.on('pageerror', (err) => pageErrors.push(String(err)));
    page.on('console', (msg) => {
      if (msg.type() === 'error') pageErrors.push(`console.error: ${msg.text()}`);
    });

    await page.goto(stageUrl, { waitUntil: 'networkidle', timeout: 60000 });
    await page.waitForFunction(
      () => window.__ENGINE_READY__ === true || Boolean(window.__ENGINE_ERROR__),
      { timeout: 60000 }
    );

    const bootErr = await page.evaluate(() => window.__ENGINE_ERROR__ || null);
    if (bootErr) throw new Error(`Stage boot error: ${bootErr}`);

    const report = await page.evaluate(() => window.__ENGINE_REPORT__);
    const loadedCount = report.assets.filter((a) => a.status === 'loaded').length;
    const fallbackCount = report.assets.filter((a) => a.status !== 'loaded').length;
    console.log(`  Engine ready! Assets loaded: ${loadedCount} (fallbacks: ${fallbackCount})`);
    for (const a of report.assets) {
      console.log(`    - [${a.type}] ${a.key}: ${a.status}`);
    }

    for (let i = 0; i < totalFrames; i++) {
      await page.evaluate((idx) => window.renderFrame(idx), i);
      const frameFile = path.join(framesDir, `frame_${String(i).padStart(5, '0')}.png`);
      await page.screenshot({ path: frameFile, type: 'png' });
      if ((i + 1) % 50 === 0 || i + 1 === totalFrames) {
        const sec = ((Date.now() - tStart) / 1000).toFixed(1);
        console.log(`  Rendered ${i + 1}/${totalFrames} frames (${sec}s)`);
      }
    }
  } finally {
    if (browser) await browser.close();
    await viteServer.close();
  }

  if (pageErrors.length > 0) {
    console.error('Browser errors detected during render:');
    for (const e of pageErrors) console.error('  - ' + e);
    process.exit(1);
  }

  // STEP 4: Stitch frames + pre-mastered (-14.0 LUFS) audio via FFmpeg
  console.log(`Stitching ${totalFrames} frames + mastered audio via FFmpeg...`);
  execFileSync(
    'ffmpeg',
    [
      '-y', '-v', 'error',
      '-framerate', String(fps),
      '-i', path.join(framesDir, 'frame_%05d.png'),
      '-i', mixWav,
      '-map', '0:v:0', '-map', '1:a:0',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(fps),
      '-c:a', 'aac', '-b:a', '192k', '-ac', '2',
      '-shortest', '-movflags', '+faststart',
      outMp4,
    ],
    { stdio: 'inherit' }
  );

  const mb = (fs.statSync(outMp4).size / 1024 / 1024).toFixed(2);
  console.log(`SUCCESS: ${path.relative(WORKSPACE_ROOT, outMp4)} (${mb} MB, ${totalFrames} frames, quality=${renderQuality})`);
}

main().catch((err) => {
  console.error('Render pipeline failed:', err);
  process.exit(1);
});
