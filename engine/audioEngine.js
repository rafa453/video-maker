import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const SR = 44100;

export const VOICE_PRESETS = {
  narrator: { voice: 'en-US-AndrewMultilingualNeural', rate: '+0%', pitch: '+0Hz' },
  hero: { voice: 'en-US-BrianNeural', rate: '+0%', pitch: '+0Hz' },
  female: { voice: 'en-US-AvaMultilingualNeural', rate: '+0%', pitch: '+0Hz' },
  operator: { voice: 'en-GB-RyanNeural', rate: '+6%', pitch: '+0Hz' },
  boss: { voice: 'en-US-ChristopherNeural', rate: '+0%', pitch: '-4Hz' },
  id_male: { voice: 'id-ID-ArdiNeural', rate: '+0%', pitch: '+0Hz' },
  id_female: { voice: 'id-ID-GadisNeural', rate: '+0%', pitch: '+0Hz' },
};

export const MUSIC_STYLES = ['comedic_pizzicato', 'lofi_night', 'office_tension'];

// Deterministic PRNG (Mulberry32) so synthesized foley & music are reproducible across renders
function createRng(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randn(rng) {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function convolveBox(arr, winSize) {
  const out = new Float32Array(arr.length);
  const half = Math.floor(winSize / 2);
  let sum = 0;
  for (let i = 0; i < arr.length; i++) {
    const addIdx = i + half;
    const remIdx = i - half - 1;
    if (addIdx < arr.length) sum += arr[addIdx];
    if (remIdx >= 0) sum -= arr[remIdx];
    const count = Math.min(arr.length - 1, i + half) - Math.max(0, i - half) + 1;
    out[i] = sum / Math.max(1, count);
  }
  return out;
}

function midiFreq(m) {
  return 440.0 * Math.pow(2.0, (m - 69) / 12.0);
}

/**
 * Load any WAV/MP3/OGG audio file as mono 44100 Hz Float32Array via FFmpeg pipe.
 */
function loadAudioMono44k(filePath) {
  const raw = execFileSync(
    'ffmpeg',
    ['-v', 'error', '-i', filePath, '-f', 'f32le', '-acodec', 'pcm_f32le', '-ac', '1', '-ar', String(SR), 'pipe:1'],
    { maxBuffer: 64 * 1024 * 1024 }
  );
  return new Float32Array(raw.buffer, raw.byteOffset, Math.floor(raw.byteLength / 4));
}

/**
 * Load any audio file as stereo 44100 Hz { left, right } Float32Arrays via FFmpeg pipe.
 */
function loadAudioStereo44k(filePath) {
  const raw = execFileSync(
    'ffmpeg',
    ['-v', 'error', '-i', filePath, '-f', 'f32le', '-acodec', 'pcm_f32le', '-ac', '2', '-ar', String(SR), 'pipe:1'],
    { maxBuffer: 128 * 1024 * 1024 }
  );
  const interleaved = new Float32Array(raw.buffer, raw.byteOffset, Math.floor(raw.byteLength / 4));
  const frames = Math.floor(interleaved.length / 2);
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    left[i] = interleaved[i * 2];
    right[i] = interleaved[i * 2 + 1];
  }
  return { left, right };
}

/**
 * Resolve voice preset or raw Edge voice ID, plus rate and pitch defaults.
 */
export function resolveVoiceConfig(seg) {
  const voiceKey = seg.voice || 'narrator';
  const preset = VOICE_PRESETS[voiceKey];
  if (preset) {
    return {
      preset: voiceKey,
      voice: preset.voice,
      rate: seg.rate || preset.rate || '+0%',
      pitch: seg.pitch || preset.pitch || '+0Hz',
    };
  }
  return {
    preset: null,
    voice: String(voiceKey),
    rate: seg.rate || '+0%',
    pitch: seg.pitch || '+0Hz',
  };
}

/**
 * Synthesize a voiceover line using Microsoft Edge Neural TTS (`edge-tts` CLI),
 * converting the resulting MP3 into a 44.1 kHz mono 16-bit PCM WAV cache file.
 */
async function synthesizeEdgeTtsWav({ text, voice, rate, pitch }, destWav, maxRetries = 3) {
  fs.mkdirSync(path.dirname(destWav), { recursive: true });
  let lastErr = null;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    const tmpMp3 = `${destWav}.${process.pid}.${attempt}.${Math.random().toString(36).slice(2, 7)}.mp3`;
    try {
      await execFileAsync(
        'edge-tts',
        [
          `--voice=${voice}`,
          `--rate=${rate}`,
          `--pitch=${pitch}`,
          `--text=${text}`,
          `--write-media=${tmpMp3}`,
        ],
        { timeout: 45000, maxBuffer: 4 * 1024 * 1024 }
      );
      if (!fs.existsSync(tmpMp3) || fs.statSync(tmpMp3).size === 0) {
        throw new Error(`edge-tts produced empty audio for "${text}" (${voice})`);
      }
      await execFileAsync(
        'ffmpeg',
        ['-y', '-v', 'error', '-i', tmpMp3, '-ac', '1', '-ar', String(SR), '-c:a', 'pcm_s16le', destWav],
        { timeout: 30000 }
      );
      if (!fs.existsSync(destWav) || fs.statSync(destWav).size <= 44) {
        throw new Error(`FFmpeg WAV conversion produced empty audio for "${text}"`);
      }
      return;
    } catch (err) {
      lastErr = err;
      if (attempt < maxRetries) {
        const delayMs = attempt * 700;
        await new Promise((r) => setTimeout(r, delayMs));
      }
    } finally {
      if (fs.existsSync(tmpMp3)) {
        try {
          fs.unlinkSync(tmpMp3);
        } catch {
          // ignore cleanup error
        }
      }
    }
  }
  throw lastErr;
}

async function runWithConcurrency(items, limit, worker) {
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
}

/**
 * Tighten internal silences > maxGapSec down to maxGapSec (STYLE_GUIDE.md Section 6.1).
 */
function tightenSilences(pcm, maxGapSec = 0.07) {
  const win = Math.floor(0.01 * SR);
  const nW = Math.floor(pcm.length / win);
  const silent = new Uint8Array(nW);
  for (let i = 0; i < nW; i++) {
    let sumSq = 0;
    const base = i * win;
    for (let k = 0; k < win; k++) {
      const v = pcm[base + k];
      sumSq += v * v;
    }
    silent[i] = Math.sqrt(sumSq / win) < 0.007 ? 1 : 0;
  }

  const maxWins = Math.floor(maxGapSec / 0.01);
  const chunks = [];
  let totalLen = 0;
  let i = 0;
  while (i < nW) {
    if (silent[i]) {
      let j = i;
      while (j < nW && silent[j]) j++;
      const keep = Math.min(j - i, maxWins);
      const sub = pcm.subarray(i * win, (i + keep) * win);
      chunks.push(sub);
      totalLen += sub.length;
      i = j;
    } else {
      const sub = pcm.subarray(i * win, (i + 1) * win);
      chunks.push(sub);
      totalLen += sub.length;
      i++;
    }
  }
  const rem = pcm.subarray(nW * win);
  if (rem.length) {
    chunks.push(rem);
    totalLen += rem.length;
  }

  const out = new Float32Array(totalLen);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return out;
}

/**
 * Trim dead leading and trailing silence from a voiceover clip while preserving a tiny natural pad.
 */
function trimEdgeSilence(pcm, threshold = 0.006, padSec = 0.02) {
  let first = 0;
  while (first < pcm.length && Math.abs(pcm[first]) < threshold) first++;
  let last = pcm.length - 1;
  while (last > first && Math.abs(pcm[last]) < threshold) last--;
  if (first >= last) return new Float32Array(0);
  const pad = Math.floor(padSec * SR);
  const start = Math.max(0, first - pad);
  const end = Math.min(pcm.length, last + 1 + pad);
  return pcm.subarray(start, end);
}

/**
 * Gently level a voiceover clip by RMS so different neural voices sit at consistent loudness.
 */
function levelVoiceClip(pcm, targetRms = 0.16, maxPeak = 0.90) {
  let sumSq = 0;
  let peak = 1e-6;
  for (let i = 0; i < pcm.length; i++) {
    const v = pcm[i];
    sumSq += v * v;
    const a = Math.abs(v);
    if (a > peak) peak = a;
  }
  const rms = Math.sqrt(sumSq / Math.max(1, pcm.length));
  if (rms < 1e-5) return pcm;
  const gain = Math.min(maxPeak / peak, Math.max(0.5, Math.min(2.2, targetRms / rms)));
  const out = new Float32Array(pcm.length);
  for (let i = 0; i < pcm.length; i++) out[i] = pcm[i] * gain;
  return out;
}

/**
 * Apply smooth fade-out / fade-in envelopes for pauseRanges and duckAfterSec on stereo music buffers.
 */
function applyMusicEnvelopes(left, right, musicCfg, duration) {
  const N = left.length;
  const pauseRanges = musicCfg.pauseRanges || [];
  const duckAfterSec = musicCfg.duckAfterSec ?? (duration - 1.0);
  const fadeSamples = Math.floor(0.035 * SR);

  for (const [startSec, endSec] of pauseRanges) {
    const a = Math.max(0, Math.floor(startSec * SR));
    const b = Math.min(N, Math.floor(endSec * SR));
    if (b <= a) continue;
    // Fade out into pause
    const foStart = Math.max(0, a - fadeSamples);
    for (let i = foStart; i < a; i++) {
      const g = (a - i) / Math.max(1, a - foStart);
      left[i] *= g;
      right[i] *= g;
    }
    // Silence inside pause
    for (let i = a; i < b; i++) {
      left[i] = 0;
      right[i] = 0;
    }
    // Fade back in after pause
    const fiEnd = Math.min(N, b + fadeSamples);
    for (let i = b; i < fiEnd; i++) {
      const g = (i - b) / Math.max(1, fiEnd - b);
      left[i] *= g;
      right[i] *= g;
    }
  }

  if (duckAfterSec < duration) {
    const dStart = Math.max(0, Math.floor(duckAfterSec * SR));
    const ramp = Math.floor(0.25 * SR);
    for (let i = dStart; i < N; i++) {
      const frac = Math.min(1.0, (i - dStart) / Math.max(1, ramp));
      const g = 1.0 - 0.35 * frac;
      left[i] *= g;
      right[i] *= g;
    }
  }
}

/**
 * Generate procedural 8-bar A/B stereo background music for the requested style.
 * Styles: "comedic_pizzicato" (default), "lofi_night", "office_tension"
 */
function generateProceduralMusic(musicCfg, duration, rng) {
  const N = Math.round(SR * duration);
  const left = new Float32Array(N);
  const right = new Float32Array(N);
  const style = MUSIC_STYLES.includes(musicCfg.style) ? musicCfg.style : 'comedic_pizzicato';

  const defaultBpm = style === 'lofi_night' ? 84 : style === 'office_tension' ? 104 : 112;
  const bpm = musicCfg.bpm || defaultBpm;
  const beatSec = 60.0 / bpm;
  const stepSec = beatSec / 2.0; // 8th-note grid (8 steps per 4/4 bar, 64 steps per 8-bar section)
  const majorRanges = musicCfg.majorRanges || [];

  const addStereoVoice = (startSec, durSec, midi, amp, kind, pan = 0.0) => {
    const i0 = Math.floor(startSec * SR);
    if (i0 < 0 || i0 >= N) return;
    const ln = Math.min(Math.floor(durSec * SR), N - i0);
    if (ln <= 0) return;
    const f = midiFreq(midi);
    const gL = amp * Math.cos(((pan + 1) * Math.PI) / 4);
    const gR = amp * Math.sin(((pan + 1) * Math.PI) / 4);

    for (let k = 0; k < ln; k++) {
      const t = k / SR;
      let sig = 0;
      if (kind === 'pizz') {
        const env = Math.exp(-t * 9.5) * (1.0 - Math.exp(-t * 260.0));
        sig =
          (0.66 * Math.sin(2 * Math.PI * f * t) +
            0.24 * Math.sin(4 * Math.PI * f * t) * Math.exp(-t * 4.0) +
            0.10 * Math.sin(6 * Math.PI * f * t) * Math.exp(-t * 10.0)) *
          env;
      } else if (kind === 'celesta') {
        const env = Math.exp(-t * 4.8) * (1.0 - Math.exp(-t * 380.0));
        sig =
          (0.62 * Math.sin(2 * Math.PI * f * t) +
            0.26 * Math.sin(4 * Math.PI * f * t) +
            0.12 * Math.sin(2 * Math.PI * 5.01 * f * t) * Math.exp(-t * 16.0)) *
          env;
      } else if (kind === 'rhodes') {
        const trem = 0.90 + 0.10 * Math.sin(2 * Math.PI * 4.2 * t);
        const attack = 1.0 - Math.exp(-t * 95.0);
        const decay = Math.exp(-t * 1.45);
        const tine = 0.14 * Math.sin(2 * Math.PI * 4.0 * f * t) * Math.exp(-t * 18.0);
        sig = (0.72 * Math.sin(2 * Math.PI * f * t) + 0.18 * Math.sin(4 * Math.PI * f * t) + tine) * attack * decay * trem;
      } else if (kind === 'pad') {
        const fadeIn = Math.min(1.0, t / 0.14);
        const fadeOut = Math.min(1.0, (durSec - t) / 0.16);
        const env = Math.max(0, fadeIn * fadeOut);
        sig =
          (0.70 * Math.sin(2 * Math.PI * f * t) +
            0.20 * Math.sin(2 * Math.PI * f * 1.003 * t) +
            0.10 * Math.sin(4 * Math.PI * f * t)) *
          env;
      } else if (kind === 'muted_pluck') {
        const env = Math.exp(-t * 15.0) * (1.0 - Math.exp(-t * 320.0));
        sig = (0.75 * Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(6 * Math.PI * f * t) * Math.exp(-t * 14.0)) * env;
      } else {
        // warm upright / sub bass
        const env = (1.0 - Math.exp(-t * 85.0)) * Math.exp(-t * 2.8);
        sig = (0.82 * Math.sin(2 * Math.PI * f * t) + 0.18 * Math.sin(4 * Math.PI * f * t) * Math.exp(-t * 4.0)) * env;
      }
      left[i0 + k] += sig * gL;
      right[i0 + k] += sig * gR;
    }
  };

  const addPerc = (startSec, kind, amp, pan = 0.0) => {
    const i0 = Math.floor(startSec * SR);
    if (i0 < 0 || i0 >= N) return;
    const gL = amp * Math.cos(((pan + 1) * Math.PI) / 4);
    const gR = amp * Math.sin(((pan + 1) * Math.PI) / 4);

    if (kind === 'kick') {
      const ln = Math.min(Math.floor(0.14 * SR), N - i0);
      let ph = 0;
      for (let k = 0; k < ln; k++) {
        const t = k / SR;
        const freq = 48 + 92 * Math.exp(-t * 38.0);
        ph += (2 * Math.PI * freq) / SR;
        const v = Math.sin(ph) * Math.exp(-t * 22.0);
        left[i0 + k] += v * gL;
        right[i0 + k] += v * gR;
      }
    } else if (kind === 'rim') {
      const ln = Math.min(Math.floor(0.045 * SR), N - i0);
      for (let k = 0; k < ln; k++) {
        const t = k / SR;
        const v = (0.65 * Math.sin(2 * Math.PI * 1040 * t) + 0.35 * randn(rng)) * Math.exp(-t * 165.0);
        left[i0 + k] += v * gL;
        right[i0 + k] += v * gR;
      }
    } else if (kind === 'shaker') {
      const ln = Math.min(Math.floor(0.055 * SR), N - i0);
      let prev = 0;
      for (let k = 0; k < ln; k++) {
        const t = k / SR;
        const n = randn(rng);
        const hp = n - 0.82 * prev;
        prev = n;
        const env = Math.sin((Math.PI * k) / ln) * Math.exp(-t * 45.0);
        const v = hp * env * 0.45;
        left[i0 + k] += v * gL;
        right[i0 + k] += v * gR;
      }
    } else if (kind === 'brush_snare') {
      const ln = Math.min(Math.floor(0.13 * SR), N - i0);
      let prev = 0;
      for (let k = 0; k < ln; k++) {
        const t = k / SR;
        const n = randn(rng);
        const bp = n - 0.65 * prev;
        prev = n;
        const body = 0.25 * Math.sin(2 * Math.PI * 190 * t) * Math.exp(-t * 42.0);
        const v = (body + 0.45 * bp * Math.exp(-t * 24.0)) * (1.0 - Math.exp(-t * 400.0));
        left[i0 + k] += v * gL;
        right[i0 + k] += v * gR;
      }
    }
  };

  // 8-bar chord progressions (A section & B section) per style
  const progressions = {
    comedic_pizzicato: {
      A: [
        { bass: 50, chord: [62, 65, 69, 72], arp: [62, 65, 69, 74, 72, 69, 65, 69] }, // Dm7
        { bass: 43, chord: [58, 62, 65, 67], arp: [58, 62, 67, 70, 67, 65, 62, 65] }, // Gm7
        { bass: 48, chord: [60, 64, 67, 70], arp: [60, 64, 67, 72, 70, 67, 64, 67] }, // C7
        { bass: 41, chord: [60, 65, 69, 72], arp: [65, 69, 72, 76, 72, 69, 65, 64] }, // Fmaj7
        { bass: 46, chord: [58, 62, 65, 69], arp: [58, 62, 65, 70, 69, 65, 62, 65] }, // Bbmaj7
        { bass: 43, chord: [58, 62, 65, 67], arp: [62, 67, 70, 74, 70, 67, 65, 62] }, // Gm7
        { bass: 45, chord: [61, 64, 67, 69], arp: [61, 64, 69, 73, 69, 67, 64, 61] }, // A7
        { bass: 50, chord: [62, 65, 69, 72], arp: [62, 65, 69, 74, 69, 65, 62, 64] }, // Dm7
      ],
      B: [
        { bass: 41, chord: [60, 65, 69, 72], arp: [65, 69, 72, 77, 76, 72, 69, 72] }, // Fmaj7
        { bass: 48, chord: [60, 64, 67, 72], arp: [64, 67, 72, 76, 72, 67, 64, 67] }, // C
        { bass: 50, chord: [62, 65, 69, 72], arp: [62, 69, 72, 74, 72, 69, 65, 69] }, // Dm7
        { bass: 45, chord: [60, 64, 69, 72], arp: [64, 69, 72, 76, 72, 69, 64, 67] }, // Am7
        { bass: 46, chord: [58, 62, 65, 69], arp: [62, 65, 70, 74, 70, 69, 65, 62] }, // Bbmaj7
        { bass: 43, chord: [58, 62, 65, 67], arp: [58, 65, 67, 70, 67, 65, 62, 58] }, // Gm7
        { bass: 45, chord: [62, 64, 69, 71], arp: [64, 69, 74, 76, 74, 69, 64, 62] }, // Asus4
        { bass: 45, chord: [61, 64, 67, 69], arp: [61, 67, 69, 73, 76, 73, 69, 64] }, // A7 turnaround
      ],
    },
    lofi_night: {
      A: [
        { bass: 50, chord: [60, 64, 65, 69], melody: [74, 0, 72, 0, 69, 0, 0, 72] }, // Dm9
        { bass: 43, chord: [59, 62, 64, 69], melody: [71, 0, 0, 69, 67, 0, 64, 0] }, // G13
        { bass: 48, chord: [59, 62, 64, 67], melody: [71, 0, 72, 0, 74, 0, 71, 0] }, // Cmaj9
        { bass: 45, chord: [60, 64, 67, 71], melody: [72, 0, 69, 0, 67, 0, 0, 0] }, // Am9
        { bass: 50, chord: [60, 64, 65, 69], melody: [74, 0, 76, 0, 72, 0, 69, 0] }, // Dm9
        { bass: 43, chord: [59, 62, 65, 68], melody: [71, 0, 69, 0, 65, 0, 64, 0] }, // G7b9
        { bass: 48, chord: [59, 62, 64, 67], melody: [67, 0, 71, 0, 72, 0, 0, 0] }, // Cmaj9
        { bass: 45, chord: [61, 64, 67, 70], melody: [69, 0, 67, 0, 64, 0, 61, 0] }, // A7b9
      ],
      B: [
        { bass: 41, chord: [60, 64, 67, 69], melody: [76, 0, 74, 0, 72, 0, 69, 0] }, // Fmaj9
        { bass: 40, chord: [59, 62, 67, 71], melody: [74, 0, 71, 0, 67, 0, 0, 71] }, // Em7
        { bass: 50, chord: [60, 64, 65, 69], melody: [72, 0, 69, 0, 65, 0, 69, 0] }, // Dm9
        { bass: 48, chord: [59, 62, 64, 67], melody: [71, 0, 74, 0, 72, 0, 0, 0] }, // Cmaj9
        { bass: 46, chord: [58, 62, 65, 69], melody: [74, 0, 70, 0, 69, 0, 65, 0] }, // Bbmaj7
        { bass: 45, chord: [60, 64, 67, 71], melody: [72, 0, 69, 0, 67, 0, 64, 0] }, // Am9
        { bass: 43, chord: [59, 62, 65, 69], melody: [71, 0, 74, 0, 72, 0, 71, 0] }, // G9
        { bass: 45, chord: [61, 64, 67, 69], melody: [73, 0, 69, 0, 67, 0, 64, 0] }, // A7
      ],
    },
    office_tension: {
      A: [
        { bass: 40, chord: [59, 64, 67], pulse: [64, 67, 71, 67, 64, 67, 71, 72] }, // Em
        { bass: 48, chord: [60, 64, 67], pulse: [60, 64, 67, 64, 60, 64, 67, 71] }, // C
        { bass: 45, chord: [60, 64, 69], pulse: [64, 69, 72, 69, 64, 69, 71, 69] }, // Am
        { bass: 47, chord: [59, 63, 66, 69], pulse: [63, 66, 71, 66, 63, 66, 69, 66] }, // B7
        { bass: 40, chord: [59, 64, 67], pulse: [64, 67, 71, 74, 71, 67, 64, 67] }, // Em
        { bass: 43, chord: [59, 62, 67], pulse: [62, 67, 71, 67, 62, 67, 71, 74] }, // G
        { bass: 42, chord: [60, 66, 69], pulse: [66, 69, 72, 69, 66, 69, 72, 69] }, // F#dim
        { bass: 47, chord: [59, 63, 66, 69], pulse: [63, 66, 69, 71, 69, 66, 63, 59] }, // B7
      ],
      B: [
        { bass: 45, chord: [60, 64, 69], pulse: [69, 72, 76, 72, 69, 72, 74, 72] }, // Am
        { bass: 40, chord: [59, 64, 67], pulse: [67, 71, 76, 71, 67, 71, 74, 71] }, // Em
        { bass: 47, chord: [59, 63, 66, 69], pulse: [66, 71, 75, 71, 66, 71, 73, 71] }, // B7
        { bass: 40, chord: [59, 64, 67], pulse: [64, 67, 71, 76, 71, 67, 64, 67] }, // Em
        { bass: 48, chord: [60, 64, 67], pulse: [67, 72, 76, 72, 67, 72, 74, 72] }, // C
        { bass: 45, chord: [60, 64, 69], pulse: [64, 69, 72, 76, 72, 69, 64, 69] }, // Am
        { bass: 47, chord: [59, 64, 66, 71], pulse: [64, 66, 71, 76, 71, 66, 64, 66] }, // Bsus4
        { bass: 47, chord: [59, 63, 66, 69], pulse: [63, 66, 71, 75, 71, 69, 66, 63] }, // B7
      ],
    },
  };

  const prog = progressions[style];
  const numSteps = Math.floor(Math.max(0, duration - 0.25) / stepSec);

  for (let st = 0; st < numSteps; st++) {
    const ts = st * stepSec;
    const barIdx = Math.floor(st / 8);
    const stepInBar = st % 8;
    const isSectionB = Math.floor(barIdx / 8) % 2 === 1;
    const barData = (isSectionB ? prog.B : prog.A)[barIdx % 8];
    const isMajorLift = majorRanges.some(([a, b]) => ts >= a && ts < b);
    const shift = isMajorLift ? 3 : 0;

    if (style === 'comedic_pizzicato') {
      // Bar downbeat: warm chord pad + bass root
      if (stepInBar === 0) {
        barData.chord.forEach((n, idx) => {
          const pan = -0.35 + (idx / Math.max(1, barData.chord.length - 1)) * 0.7;
          addStereoVoice(ts, beatSec * 3.8, n + shift, 0.032, 'pad', pan);
        });
        addStereoVoice(ts, beatSec * 1.8, barData.bass + shift, 0.13, 'bass', 0.0);
        addPerc(ts, 'kick', 0.11, 0.0);
      }
      // Beat 3 bass fifth/octave bounce
      if (stepInBar === 4) {
        const bassNote = isSectionB ? barData.bass + 12 : barData.bass + 7;
        addStereoVoice(ts, beatSec * 1.4, bassNote + shift, 0.10, 'bass', 0.0);
        addPerc(ts, 'kick', 0.07, 0.0);
      }
      // Playful pizzicato arpeggio
      const arpNote = barData.arp[stepInBar] + shift;
      const accent = stepInBar % 2 === 0 ? 1.0 : 0.72;
      const panPizz = stepInBar % 2 === 0 ? -0.22 : 0.22;
      addStereoVoice(ts, 0.34, arpNote, 0.095 * accent, 'pizz', panPizz);

      // Celesta sparkle (sparser in A, lively counter-melody in B)
      if ((!isSectionB && (stepInBar === 0 || stepInBar === 4)) || (isSectionB && (stepInBar === 0 || stepInBar === 3 || stepInBar === 6))) {
        addStereoVoice(ts, 0.58, arpNote + 12, isSectionB ? 0.062 : 0.048, 'celesta', isSectionB ? 0.32 : -0.28);
      }

      // Soft percussion (rim on beats 2 & 4, light shaker on offbeats)
      if (stepInBar === 2 || stepInBar === 6) {
        addPerc(ts, 'rim', 0.065, 0.18);
      }
      if (stepInBar % 2 === 1) {
        addPerc(ts, 'shaker', isSectionB ? 0.075 : 0.055, -0.25);
      }
    } else if (style === 'lofi_night') {
      // Slight lo-fi swing on offbeat 8th notes
      const swingOffset = stepInBar % 2 === 1 ? stepSec * 0.14 : 0;
      const tPlay = ts + swingOffset;

      if (stepInBar === 0) {
        barData.chord.forEach((n, idx) => {
          const pan = -0.45 + (idx / Math.max(1, barData.chord.length - 1)) * 0.9;
          addStereoVoice(tPlay + idx * 0.018, beatSec * 3.7, n + shift, 0.068, 'rhodes', pan);
        });
        addStereoVoice(tPlay, beatSec * 2.2, barData.bass + shift, 0.15, 'bass', 0.0);
        addPerc(tPlay, 'kick', 0.14, 0.0);
      }
      if (stepInBar === 5) {
        addStereoVoice(tPlay, beatSec * 1.4, barData.bass + shift, 0.10, 'bass', 0.0);
        addPerc(tPlay, 'kick', 0.09, 0.0);
      }
      if (stepInBar === 2 || stepInBar === 6) {
        addPerc(tPlay, 'brush_snare', 0.095, 0.08);
      }
      if (stepInBar % 2 === 1 || isSectionB) {
        addPerc(tPlay, 'shaker', 0.055, -0.30);
      }
      const mel = barData.melody[stepInBar];
      if (mel > 0) {
        addStereoVoice(tPlay, beatSec * 1.1, mel + shift, isSectionB ? 0.065 : 0.048, 'celesta', 0.25);
      }
    } else {
      // office_tension
      if (stepInBar === 0) {
        barData.chord.forEach((n, idx) => {
          const pan = -0.35 + (idx / Math.max(1, barData.chord.length - 1)) * 0.7;
          addStereoVoice(ts, beatSec * 3.6, n + shift, 0.028, 'pad', pan);
        });
        addStereoVoice(ts, beatSec * 1.4, barData.bass + shift, 0.13, 'bass', 0.0);
        addPerc(ts, 'kick', 0.11, 0.0);
      }
      if (stepInBar === 3 || stepInBar === 6) {
        addStereoVoice(ts, beatSec * 0.8, barData.bass + shift, 0.095, 'bass', 0.0);
      }
      const pNote = barData.pulse[stepInBar] + shift;
      const accent = stepInBar % 2 === 0 ? 1.0 : 0.65;
      addStereoVoice(ts, 0.24, pNote, 0.09 * accent, 'muted_pluck', stepInBar % 2 === 0 ? -0.25 : 0.25);

      if (isSectionB && (stepInBar === 0 || stepInBar === 4)) {
        addStereoVoice(ts, 0.45, pNote + 12, 0.055, 'celesta', 0.30);
      }
      if (stepInBar === 2 || stepInBar === 6) {
        addPerc(ts, 'rim', 0.085, 0.22);
      }
      addPerc(ts, 'shaker', stepInBar % 2 === 0 ? 0.05 : 0.035, -0.20);
    }
  }

  // Final cadence resolve note
  if (duration > 1.2) {
    const finalBass = style === 'office_tension' ? 40 : 50;
    addStereoVoice(Math.max(0, duration - 0.85), 0.75, finalBass, 0.11, 'bass', 0.0);
  }

  // Normalize procedural BGM to a clean consistent target peak (~0.30) before pause/duck envelopes
  let peak = 1e-6;
  for (let i = 0; i < N; i++) {
    const a = Math.max(Math.abs(left[i]), Math.abs(right[i]));
    if (a > peak) peak = a;
  }
  const targetPeak = musicCfg.volume ?? 0.30;
  const scale = targetPeak / peak;
  for (let i = 0; i < N; i++) {
    left[i] *= scale;
    right[i] *= scale;
  }

  applyMusicEnvelopes(left, right, musicCfg, duration);
  return { left, right, style, bpm };
}

/**
 * Load a user-provided BGM audio file (MP3/WAV/OGG), loop seamlessly to episode duration,
 * level it, and apply pauseRanges / duckAfterSec envelopes.
 */
function buildFileMusic(filePath, musicCfg, duration) {
  const N = Math.round(SR * duration);
  const src = loadAudioStereo44k(filePath);
  const left = new Float32Array(N);
  const right = new Float32Array(N);
  if (src.left.length === 0) return { left, right };

  const srcLen = src.left.length;
  const xfade = Math.min(Math.floor(0.05 * SR), Math.floor(srcLen / 4));
  for (let i = 0; i < N; i++) {
    const pos = i % srcLen;
    left[i] = src.left[pos];
    right[i] = src.right[pos];
    // Smooth loop seam if looping
    if (i >= srcLen && pos < xfade) {
      const g = pos / xfade;
      left[i] *= g;
      right[i] *= g;
    }
  }

  let peak = 1e-6;
  for (let i = 0; i < N; i++) {
    const a = Math.max(Math.abs(left[i]), Math.abs(right[i]));
    if (a > peak) peak = a;
  }
  const targetPeak = musicCfg.volume ?? 0.30;
  const scale = targetPeak / peak;
  for (let i = 0; i < N; i++) {
    left[i] *= scale;
    right[i] *= scale;
  }

  applyMusicEnvelopes(left, right, musicCfg, duration);
  return { left, right };
}

function makeSfxSignal(type, rng, opts = {}) {
  const dur = opts.durationSec;
  switch (type) {
    case 'tick':
    case 'tick_bright': {
      const bright = type === 'tick_bright' || Boolean(opts.bright);
      const ln = Math.floor(0.035 * SR);
      const out = new Float32Array(ln);
      const f0 = bright ? 1650.0 : 1220.0;
      for (let i = 0; i < ln; i++) {
        const t = i / SR;
        const noise = randn(rng) * 0.35 * Math.exp(-t * 280.0);
        const tone = Math.sin(2 * Math.PI * f0 * t) * Math.exp(-t * 190.0);
        out[i] = 0.65 * tone + 0.35 * noise;
      }
      return out;
    }
    case 'rustle': {
      const d = dur ?? 0.28;
      const ln = Math.floor(d * SR);
      const raw = new Float32Array(ln);
      for (let i = 0; i < ln; i++) raw[i] = randn(rng);
      const filt = convolveBox(raw, 18);
      for (let i = 0; i < ln; i++) {
        const t = i / SR;
        filt[i] *= Math.pow(Math.sin((Math.PI * t) / d), 1.4);
      }
      return filt;
    }
    case 'lamp_click': {
      const ln = Math.floor(0.08 * SR);
      const out = new Float32Array(ln);
      const off = Math.floor(0.028 * SR);
      for (let i = 0; i < ln; i++) {
        const t = i / SR;
        let v = (Math.sin(2 * Math.PI * 2400 * t) + randn(rng) * 0.7) * Math.exp(-t * 320.0);
        if (i >= off) {
          const t2 = (i - off) / SR;
          v += (Math.sin(2 * Math.PI * 3400 * t2) + randn(rng) * 0.5) * Math.exp(-t2 * 380.0) * 0.75;
        }
        out[i] = v;
      }
      return out;
    }
    case 'eye_snap': {
      const ln = Math.floor(0.18 * SR);
      const out = new Float32Array(ln);
      let phase = 0;
      for (let i = 0; i < ln; i++) {
        const t = i / SR;
        const freq = 320.0 + 1500.0 * Math.pow(t / 0.18, 0.6);
        phase += (2 * Math.PI * freq) / SR;
        const env = (1.0 - Math.exp(-t * 300.0)) * Math.exp(-t * 18.0);
        out[i] = (0.7 * Math.sin(phase) + 0.3 * Math.sin(2.01 * phase)) * env;
      }
      return out;
    }
    case 'button_clunk': {
      const ln = Math.floor(0.16 * SR);
      const out = new Float32Array(ln);
      for (let i = 0; i < ln; i++) {
        const t = i / SR;
        const beep = Math.sin(2 * Math.PI * 880 * t) * Math.exp(-t * 28.0);
        const thud = Math.sin(2 * Math.PI * 160 * t) * Math.exp(-t * 55.0);
        out[i] = 0.55 * beep + 0.65 * thud;
      }
      return out;
    }
    case 'shimmer': {
      const ln = Math.floor(0.36 * SR);
      const out = new Float32Array(ln);
      for (let i = 0; i < ln; i++) {
        const t = i / SR;
        const env = Math.sin((Math.PI * t) / 0.36);
        const sig =
          (Math.sin(2 * Math.PI * 1046.5 * t) +
            0.7 * Math.sin(2 * Math.PI * 1318.5 * t) +
            0.5 * Math.sin(2 * Math.PI * 1568.0 * t) +
            0.4 * Math.sin(2 * Math.PI * 2093.0 * t)) *
          0.25;
        out[i] = sig * env;
      }
      return out;
    }
    case 'whoosh': {
      const d = dur ?? 0.14;
      const ln = Math.floor(d * SR);
      const raw = new Float32Array(ln);
      for (let i = 0; i < ln; i++) raw[i] = randn(rng);
      const filt = convolveBox(raw, 10);
      for (let i = 0; i < ln; i++) {
        const t = i / SR;
        filt[i] *= Math.pow(Math.sin((Math.PI * t) / d), 1.6);
      }
      return filt;
    }
    case 'awkward_bonk': {
      const ln = Math.floor(0.14 * SR);
      const out = new Float32Array(ln);
      for (let i = 0; i < ln; i++) {
        const t = i / SR;
        out[i] =
          Math.sin(2 * Math.PI * 510 * t) * Math.exp(-t * 42.0) +
          0.4 * Math.sin(2 * Math.PI * 790 * t) * Math.exp(-t * 75.0);
      }
      return out;
    }
    case 'cricket': {
      const ln = Math.floor(0.16 * SR);
      const out = new Float32Array(ln);
      for (let i = 0; i < ln; i++) {
        const t = i / SR;
        const pulse = Math.sin(2 * Math.PI * 28 * t) > 0 ? 1.0 : 0.0;
        out[i] = Math.sin(2 * Math.PI * 4350 * t) * pulse * Math.sin((Math.PI * t) / 0.16);
      }
      return out;
    }
    case 'doom_bell': {
      const ln = Math.floor(0.65 * SR);
      const out = new Float32Array(ln);
      for (let i = 0; i < ln; i++) {
        const t = i / SR;
        const env = Math.exp(-t * 4.8);
        out[i] =
          (0.6 * Math.sin(2 * Math.PI * 146.8 * t) +
            0.35 * Math.sin(2 * Math.PI * 293.6 * t) +
            0.2 * Math.sin(2 * Math.PI * 440.0 * t) * Math.exp(-t * 9.0)) *
          env;
      }
      return out;
    }
    case 'exasperated_sigh': {
      const d = dur ?? 0.68;
      const ln = Math.floor(d * SR);
      const white = new Float32Array(ln);
      for (let i = 0; i < ln; i++) white[i] = randn(rng);
      const low = convolveBox(white, 28);
      const mid = convolveBox(white, 9);
      const out = new Float32Array(ln);
      let ph = 0;
      let peak = 1e-5;
      for (let i = 0; i < ln; i++) {
        const t = i / SR;
        const f0 = 158.0 - 52.0 * Math.min(1.0, t / 0.38);
        ph += (2 * Math.PI * f0) / SR;
        const vEnv = Math.pow(Math.max(0.0, Math.sin(Math.PI * Math.min(1.0, t / 0.36))), 1.3) * Math.exp(-t * 3.8);
        const glottal = (0.65 * Math.sin(ph) + 0.25 * Math.sin(2 * ph) + 0.10 * Math.sin(3 * ph)) * vEnv;
        const breathEnv =
          (1.0 - Math.exp(-t * 38.0)) *
          Math.exp(-Math.max(0, t - 0.14) * 3.6) *
          (1.0 - Math.pow(t / d, 3));
        const v = 0.34 * glottal + 0.52 * (mid[i] - low[i]) * breathEnv + 0.24 * low[i] * breathEnv;
        out[i] = v;
        if (Math.abs(v) > peak) peak = Math.abs(v);
      }
      for (let i = 0; i < ln; i++) out[i] /= peak;
      return out;
    }
    default:
      return new Float32Array(0);
  }
}

function applyTailFadeOut(left, right, fadeSec = 0.085) {
  const N = left.length;
  const fadeN = Math.min(N, Math.floor(fadeSec * SR));
  for (let k = 0; k < fadeN; k++) {
    const g = 1.0 - k / fadeN;
    left[N - fadeN + k] *= g;
    if (right && right !== left) right[N - fadeN + k] *= g;
  }
}

function writeStereoWav16(destPath, left, right) {
  const n = left.length;
  const dataBytes = n * 4;
  const buf = Buffer.alloc(44 + dataBytes);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(2, 22); // stereo
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataBytes, 40);

  let off = 44;
  for (let i = 0; i < n; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, right[i]));
    buf.writeInt16LE(Math.round(l * 32767), off);
    buf.writeInt16LE(Math.round(r * 32767), off + 2);
    off += 4;
  }
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.writeFileSync(destPath, buf);
}

/**
 * Generates & masters multi-character Edge Neural TTS Voiceover + 8-bar A/B Music (or custom file)
 * + Foley SFX with FFmpeg voice polish, smooth sidechain auto-ducking, and -14.0 LUFS finalization.
 */
export async function buildEpisodeAudio(episode, workspaceRoot, outAudioPath, opts = {}) {
  const duration = episode.durationSec;
  const N = Math.round(SR * duration);
  const voTrack = new Float32Array(N);
  const sfxTrack = new Float32Array(N);
  const rng = createRng(42);
  const audioCfg = episode.audio || {};

  // 1. Voiceover Stem (Edge Neural TTS with hash cache + silence trim + overlap guard)
  const rawVoList = Array.isArray(audioCfg.voiceover) ? audioCfg.voiceover : [];
  const sortedVo = rawVoList
    .map((seg, idx) => ({ seg, idx }))
    .sort((a, b) => (a.seg.startSec || 0) - (b.seg.startSec || 0) || a.idx - b.idx);

  const seenVoKeys = new Set();
  const resolvedVoItems = [];
  const ttsCacheDir = path.join(workspaceRoot, 'assets', 'audio', 'tts_cache');
  const pendingSynth = [];

  for (const { seg, idx } of sortedVo) {
    const dedupKey = `${seg.id || ''}|${seg.startSec || 0}|${seg.wav || ''}|${seg.text || ''}`;
    if (seenVoKeys.has(dedupKey)) {
      console.warn(`  [VO dedup] Skipping duplicate voiceover entry "${seg.id || idx}" at ${seg.startSec || 0}s`);
      continue;
    }
    seenVoKeys.add(dedupKey);

    let wavPath = seg.wav ? path.resolve(workspaceRoot, seg.wav) : null;
    if (!wavPath || !fs.existsSync(wavPath)) {
      if (!seg.text) continue;
      const vCfg = resolveVoiceConfig(seg);
      const cacheKey = crypto
        .createHash('sha256')
        .update(JSON.stringify({ text: String(seg.text), voice: vCfg.voice, rate: vCfg.rate, pitch: vCfg.pitch }))
        .digest('hex')
        .slice(0, 16);
      wavPath = path.join(ttsCacheDir, `${cacheKey}.wav`);
      if (!fs.existsSync(wavPath) || fs.statSync(wavPath).size <= 44) {
        pendingSynth.push({
          id: seg.id || `vo_${idx}`,
          text: String(seg.text),
          voice: vCfg.voice,
          rate: vCfg.rate,
          pitch: vCfg.pitch,
          destWav: wavPath,
        });
      }
    }
    resolvedVoItems.push({ seg, idx, wavPath });
  }

  if (pendingSynth.length > 0) {
    console.log(`  [Edge TTS] Synthesizing ${pendingSynth.length} voiceover clip(s) into assets/audio/tts_cache/...`);
    await runWithConcurrency(pendingSynth, 2, async (job) => {
      await synthesizeEdgeTtsWav(job, job.destWav);
      console.log(`    - ${job.id}: ${job.voice} (rate=${job.rate}, pitch=${job.pitch})`);
    });
  } else if (resolvedVoItems.length > 0) {
    console.log(`  [Edge TTS] All ${resolvedVoItems.length} voiceover clip(s) loaded from cache/WAV.`);
  }

  const minGapSec = 0.12;
  let prevEndSec = -Infinity;

  for (const { seg, idx, wavPath } of resolvedVoItems) {
    let pcm = loadAudioMono44k(wavPath);
    if (seg.tightenSilences !== false) {
      pcm = tightenSilences(pcm, seg.maxGapSec ?? 0.07);
    }
    pcm = trimEdgeSilence(pcm, 0.006, 0.02);
    if (pcm.length === 0) continue;

    pcm = levelVoiceClip(pcm, 0.16, 0.90);

    const clipDurSec = pcm.length / SR;
    const requestedStartSec = Math.max(0, seg.startSec || 0);
    let effectiveStartSec = requestedStartSec;
    if (effectiveStartSec < prevEndSec + minGapSec) {
      effectiveStartSec = prevEndSec + minGapSec;
      console.warn(
        `  [VO overlap guard] Shifted "${seg.id || `vo_${idx}`}" from ${requestedStartSec.toFixed(2)}s -> ${effectiveStartSec.toFixed(2)}s (prev ended at ${prevEndSec.toFixed(2)}s, clip dur ${clipDurSec.toFixed(2)}s)`
      );
    }

    const i0 = Math.max(0, Math.floor(effectiveStartSec * SR));
    if (i0 >= N) continue;
    const ln = Math.min(pcm.length, N - i0);
    for (let k = 0; k < ln; k++) voTrack[i0 + k] += pcm[k];
    prevEndSec = effectiveStartSec + ln / SR;
  }

  let voPeak = 0;
  for (let i = 0; i < N; i++) {
    const a = Math.abs(voTrack[i]);
    if (a > voPeak) voPeak = a;
  }
  if (voPeak > 0) {
    const scale = 0.86 / voPeak;
    for (let i = 0; i < N; i++) voTrack[i] *= scale;
  }

  // 2. Background Music Stem (custom file OR upgraded 8-bar A/B procedural generator)
  const musicCfg = audioCfg.music || { enabled: true, style: 'comedic_pizzicato', bpm: 112 };
  let musicL = new Float32Array(N);
  let musicR = new Float32Array(N);
  if (musicCfg.enabled !== false) {
    const customFile = musicCfg.file ? path.resolve(workspaceRoot, musicCfg.file) : null;
    if (customFile && fs.existsSync(customFile)) {
      console.log(`  [Music] Using custom track: ${path.relative(workspaceRoot, customFile)}`);
      const res = buildFileMusic(customFile, musicCfg, duration);
      musicL = res.left;
      musicR = res.right;
    } else {
      if (musicCfg.file) {
        console.warn(`  [Music] Custom track not found (${musicCfg.file}), falling back to procedural generator.`);
      }
      const res = generateProceduralMusic(musicCfg, duration, rng);
      musicL = res.left;
      musicR = res.right;
      console.log(`  [Music] Generated 8-bar A/B "${res.style}" underscore @ ${res.bpm} BPM.`);
    }
  }

  // 3. Foley & SFX Stem
  for (const ev of audioCfg.sfx || []) {
    let sig;
    if (ev.file) {
      const sfxFile = path.resolve(workspaceRoot, ev.file);
      sig = fs.existsSync(sfxFile) ? loadAudioMono44k(sfxFile) : new Float32Array(0);
    } else {
      sig = makeSfxSignal(ev.type, rng, ev);
    }
    const i0 = Math.max(0, Math.floor((ev.atSec || 0) * SR));
    const ln = Math.min(sig.length, N - i0);
    const amp = ev.amp ?? 0.22;
    for (let k = 0; k < ln; k++) sfxTrack[i0 + k] += amp * sig[k];
  }

  // Smooth 85ms ending tail fade-out on all 3 stems
  applyTailFadeOut(voTrack, voTrack, 0.085);
  applyTailFadeOut(musicL, musicR, 0.085);
  applyTailFadeOut(sfxTrack, sfxTrack, 0.085);

  // 4. Write temporary stems & run FFmpeg Broadcast Voice Polish + Auto-Ducking + -14.0 LUFS Master
  const outDir = path.dirname(outAudioPath);
  fs.mkdirSync(outDir, { recursive: true });
  const stemTag = `${episode.id || 'ep'}_${process.pid}`;
  const voStemWav = path.join(outDir, `.${stemTag}_stem_vo.wav`);
  const bgmStemWav = path.join(outDir, `.${stemTag}_stem_bgm.wav`);
  const sfxStemWav = path.join(outDir, `.${stemTag}_stem_sfx.wav`);

  writeStereoWav16(voStemWav, voTrack, voTrack);
  writeStereoWav16(bgmStemWav, musicL, musicR);
  writeStereoWav16(sfxStemWav, sfxTrack, sfxTrack);

  const format = opts.format || (path.extname(outAudioPath).toLowerCase() === '.mp3' ? 'mp3' : 'wav');
  const filterComplex = [
    // Broadcast voice mastering chain: 80Hz highpass, subtle 3kHz presence EQ, gentle compression
    '[0:a]highpass=f=80,equalizer=f=3000:width_type=q:w=1.2:g=2.5,acompressor=threshold=-18dB:ratio=3:attack=8:release=120:makeup=2dB,asplit=2[vo_mix][vo_sc]',
    // Smooth ~10 dB auto-ducking on BGM driven by voiceover bus
    '[1:a][vo_sc]sidechaincompress=threshold=0.02:ratio=5:attack=20:release=280:level_sc=1.4:makeup=1[bgm_ducked]',
    // Sum VO + ducked BGM + crisp SFX without amix gain division, then finalize at -14.0 LUFS
    '[vo_mix][bgm_ducked][2:a]amix=inputs=3:duration=first:dropout_transition=0:normalize=0,loudnorm=I=-14.0:TP=-1.5:LRA=9.0,aresample=44100[aout]',
  ].join(';');

  const codecArgs =
    format === 'mp3'
      ? ['-c:a', 'libmp3lame', '-b:a', '192k', '-ac', '2', '-ar', String(SR)]
      : ['-c:a', 'pcm_s16le', '-ac', '2', '-ar', String(SR)];

  try {
    execFileSync(
      'ffmpeg',
      [
        '-y', '-v', 'error',
        '-i', voStemWav,
        '-i', bgmStemWav,
        '-i', sfxStemWav,
        '-filter_complex', filterComplex,
        '-map', '[aout]',
        ...codecArgs,
        outAudioPath,
      ],
      { stdio: 'inherit' }
    );
  } finally {
    if (!opts.keepStems) {
      for (const f of [voStemWav, bgmStemWav, sfxStemWav]) {
        if (fs.existsSync(f)) {
          try {
            fs.unlinkSync(f);
          } catch {
            // ignore cleanup error
          }
        }
      }
    }
  }

  return { outAudioPath, durationSec: duration, sampleRate: SR, format };
}
