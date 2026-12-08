import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const SR = 44100;

// Deterministic PRNG (Mulberry32) so synthesized foley is reproducible across renders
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

/**
 * Load any WAV/MP3 audio file as mono 44100 Hz Float32Array via FFmpeg pipe (handles any input sample rate/channels).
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
 * Synthesize a fallback voiceover line via Windows SpeechSynthesizer if no WAV is provided on disk.
 */
function synthesizeTtsWav(text, destWav) {
  fs.mkdirSync(path.dirname(destWav), { recursive: true });
  const safeText = text.replace(/'/g, "''");
  const psScript = `
    Add-Type -AssemblyName System.Speech;
    $s = New-Object System.Speech.Synthesis.SpeechSynthesizer;
    $s.Rate = 2;
    $s.SetOutputToWaveFile('${destWav.replace(/'/g, "''")}');
    $s.Speak('${safeText}');
    $s.Dispose();
  `;
  execFileSync('powershell', ['-NoProfile', '-Command', psScript], { stdio: 'ignore' });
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
 * Generates & mixes Voiceover + Curious Pizzicato/Celesta Music + Foley SFX for an episode.
 */
export function buildEpisodeAudio(episode, workspaceRoot, outWavPath) {
  const duration = episode.durationSec;
  const N = Math.round(SR * duration);
  const voTrack = new Float32Array(N);
  const musicTrack = new Float32Array(N);
  const sfxTrack = new Float32Array(N);
  const rng = createRng(42);

  const audioCfg = episode.audio || {};

  // 1. Voiceover Stem
  for (const seg of audioCfg.voiceover || []) {
    let wavPath = seg.wav ? path.resolve(workspaceRoot, seg.wav) : null;
    if (!wavPath || !fs.existsSync(wavPath)) {
      if (!seg.text) continue;
      wavPath = path.join(workspaceRoot, 'assets', 'audio', 'generated', `${episode.id}_${seg.id || 'vo'}.wav`);
      if (!fs.existsSync(wavPath)) {
        synthesizeTtsWav(seg.text, wavPath);
      }
    }
    let pcm = loadAudioMono44k(wavPath);
    if (seg.tightenSilences !== false) {
      pcm = tightenSilences(pcm, seg.maxGapSec ?? 0.07);
    }
    const i0 = Math.max(0, Math.floor((seg.startSec || 0) * SR));
    const ln = Math.min(pcm.length, N - i0);
    for (let k = 0; k < ln; k++) voTrack[i0 + k] += pcm[k];
  }

  let voPeak = 0;
  for (let i = 0; i < N; i++) {
    const a = Math.abs(voTrack[i]);
    if (a > voPeak) voPeak = a;
  }
  if (voPeak > 0) {
    const scale = 0.88 / voPeak;
    for (let i = 0; i < N; i++) voTrack[i] *= scale;
  }

  // 2. Curious Minor-Key Pizzicato + Celesta Underscore (STYLE_GUIDE.md Section 6.1)
  const musicCfg = audioCfg.music || { enabled: true, bpm: 112 };
  if (musicCfg.enabled !== false) {
    const midiFreq = (m) => 440.0 * Math.pow(2.0, (m - 69) / 12.0);
    const addNote = (startSec, durSec, midi, amp, kind) => {
      const i0 = Math.floor(startSec * SR);
      if (i0 >= N) return;
      const ln = Math.min(Math.floor(durSec * SR), N - i0);
      const f = midiFreq(midi);
      for (let k = 0; k < ln; k++) {
        const t = k / SR;
        let sig = 0;
        if (kind === 'pizz') {
          const env = Math.exp(-t * 11.0) * (1.0 - Math.exp(-t * 220.0));
          sig = (0.72 * Math.sin(2 * Math.PI * f * t) + 0.22 * Math.sin(4 * Math.PI * f * t) + 0.06 * Math.sin(6 * Math.PI * f * t)) * env;
        } else if (kind === 'celesta') {
          const env = Math.exp(-t * 5.2) * (1.0 - Math.exp(-t * 350.0));
          sig = (0.65 * Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(4 * Math.PI * f * t) + 0.10 * Math.sin(2 * Math.PI * 5.02 * f * t) * Math.exp(-t * 18.0)) * env;
        } else {
          const env = Math.min(1.0, t / 0.05) * Math.exp(-t * 2.2);
          sig = (0.8 * Math.sin(2 * Math.PI * f * t) + 0.2 * Math.sin(4 * Math.PI * f * t)) * env;
        }
        musicTrack[i0 + k] += amp * sig;
      }
    };

    const beatSec = 60.0 / (musicCfg.bpm || 112);
    const stepSec = beatSec / 2.0;
    const arpNotes = [62, 65, 69, 74, 62, 65, 70, 74, 58, 62, 67, 70, 57, 61, 67, 69];
    const pauseRanges = musicCfg.pauseRanges || [];
    const majorRanges = musicCfg.majorRanges || [];
    const duckAfterSec = musicCfg.duckAfterSec ?? (duration - 1.0);
    const numSteps = Math.floor(Math.max(0, duration - 0.35) / stepSec);

    for (let st = 0; st < numSteps; st++) {
      const ts = st * stepSec;
      if (pauseRanges.some(([a, b]) => ts >= a && ts < b)) continue;
      let note = arpNotes[st % arpNotes.length];
      if (majorRanges.some(([a, b]) => ts >= a && ts < b)) note += 3;
      const ampScale = ts >= duckAfterSec ? 0.65 : 1.0;
      addNote(ts, 0.35, note, 0.075 * ampScale, 'pizz');
      if (st % 2 === 0) addNote(ts, 0.55, note + 12, 0.040 * ampScale, 'celesta');
      if (st % 4 === 0) addNote(ts, 0.90, note - 12, 0.065 * ampScale, 'bass');
    }
    if (duration > 1.2) {
      addNote(Math.max(0, duration - 0.82), 0.72, 50, 0.065, 'bass');
    }
  }

  // 3. Foley & SFX Stem
  for (const ev of audioCfg.sfx || []) {
    const sig = makeSfxSignal(ev.type, rng, ev);
    const i0 = Math.max(0, Math.floor((ev.atSec || 0) * SR));
    const ln = Math.min(sig.length, N - i0);
    const amp = ev.amp ?? 0.20;
    for (let k = 0; k < ln; k++) sfxTrack[i0 + k] += amp * sig[k];
  }

  // 4. Stereo Master Mix + Smooth 85ms Ending Tail Fade-Out
  const left = new Float32Array(N);
  const right = new Float32Array(N);
  const haasShift = Math.floor(0.008 * SR);
  let peak = 1e-5;
  for (let i = 0; i < N; i++) {
    const mR = musicTrack[(i - haasShift + N) % N];
    const l = voTrack[i] + sfxTrack[i] + musicTrack[i] * 0.92;
    const r = voTrack[i] + sfxTrack[i] + mR * 0.92;
    left[i] = l;
    right[i] = r;
    if (Math.abs(l) > peak) peak = Math.abs(l);
    if (Math.abs(r) > peak) peak = Math.abs(r);
  }

  const fadeN = Math.min(N, Math.floor(0.085 * SR));
  for (let k = 0; k < fadeN; k++) {
    const g = 1.0 - k / fadeN;
    left[N - fadeN + k] *= g;
    right[N - fadeN + k] *= g;
  }

  if (peak > 0.96) {
    const sc = 0.96 / peak;
    for (let i = 0; i < N; i++) {
      left[i] *= sc;
      right[i] *= sc;
    }
  }

  writeStereoWav16(outWavPath, left, right);
  return { outWavPath, durationSec: duration, sampleRate: SR };
}
