import json
import wave
import subprocess
from pathlib import Path
import numpy as np

root = Path(r"C:\Users\rafa\Documents\MY_OWN_CODE_PROJECT\rea-video")
aud_dir = root / "assets" / "audio"
SR = 44100
DURATION = 10.867  # 326 frames @ 30fps (adds +0.36s pause before flashback + 0.50s extended ending sigh!)
TOTAL_FRAMES = 326
N = int(round(SR * DURATION))

raw_meta = json.loads((aud_dir / "vo_timing.json").read_text(encoding="utf-8"))

def load_wav(p):
    with wave.open(str(p), "rb") as wf:
        pcm = np.frombuffer(wf.readframes(wf.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
    return pcm

def tighten_silences(pcm, words_for_shot, orig_seg_start, max_gap_s=0.07):
    win = int(0.01 * SR)
    n_w = len(pcm) // win
    rms = np.array([np.sqrt(np.mean(pcm[i*win:(i+1)*win]**2)) for i in range(n_w)])
    silent = rms < 0.007
    out_chunks = []
    time_map = []
    new_pos = 0
    i = 0
    max_wins = int(max_gap_s / 0.01)
    while i < n_w:
        if silent[i]:
            j = i
            while j < n_w and silent[j]:
                j += 1
            run_len = j - i
            keep = min(run_len, max_wins)
            s0 = i * win
            s_keep = (i + keep) * win
            s1 = j * win
            out_chunks.append(pcm[s0:s_keep])
            time_map.append((s0 / SR, new_pos / SR))
            new_pos += (s_keep - s0)
            time_map.append((s1 / SR, new_pos / SR))
            i = j
        else:
            s0 = i * win
            s1 = (i + 1) * win
            out_chunks.append(pcm[s0:s1])
            time_map.append((s0 / SR, new_pos / SR))
            new_pos += win
            i += 1
    rem = pcm[n_w * win:]
    if len(rem):
        out_chunks.append(rem)
    new_pcm = np.concatenate(out_chunks)

    def remap_t(rel_t):
        for k in range(len(time_map) - 1):
            t0, nt0 = time_map[k]
            t1, nt1 = time_map[k+1]
            if t0 <= rel_t <= t1:
                if t1 == t0:
                    return nt0
                frac = (rel_t - t0) / (t1 - t0)
                return nt0 + frac * (nt1 - nt0)
        if time_map:
            return time_map[-1][1] + max(0.0, rel_t - time_map[-1][0])
        return rel_t

    remapped_words = []
    for w in words_for_shot:
        rs = remap_t(w["start"] - orig_seg_start)
        re = remap_t(w["end"] - orig_seg_start)
        remapped_words.append({"text": w["text"], "rel_start": rs, "rel_end": max(rs + 0.11, re)})
    return new_pcm, remapped_words

vo_track = np.zeros(N, dtype=np.float32)
# Exact v2 shot VO timings:
# shot2 VO ends at ~5.19s -> 0.36s pause (5.19s..5.55s) before flashback dissolve at 5.55s!
# shot3 VO runs 5.76s..8.13s -> hard cut at 8.50s!
# shot4 VO runs 8.54s..9.88s -> full exasperated sigh 9.96s..10.62s + quiet settle to 10.867s!
shot_starts = {
    "shot1": 0.06,
    "shot2": 2.68,
    "shot3": 5.76,
    "shot4": 8.54,
}

final_words = []
shot_windows = {}
for seg in raw_meta["segments"]:
    sname = seg["name"]
    pcm = load_wav(seg["wav"])
    s_words = [w for w in raw_meta["words"] if w["shot"] == sname]
    tpcm, rwords = tighten_silences(pcm, s_words, seg["start"], max_gap_s=0.07)
    st = shot_starts[sname]
    idx0 = int(st * SR)
    idx1 = min(N, idx0 + len(tpcm))
    vo_track[idx0:idx1] += tpcm[:idx1 - idx0]
    dur_s = len(tpcm) / SR
    shot_windows[sname] = {"vo_start": round(st, 3), "vo_end": round(st + dur_s, 3)}
    print(f"{sname}: {st:.3f}s -> {st+dur_s:.3f}s (dur {dur_s:.3f}s)")
    for rw in rwords:
        final_words.append({
            "shot": sname,
            "text": rw["text"],
            "start": round(st + rw["rel_start"], 3),
            "end": round(st + rw["rel_end"], 3),
        })

vo_peak = np.max(np.abs(vo_track))
if vo_peak > 0:
    vo_track = vo_track * (0.88 / vo_peak)

caption_groups_spec = [
    ("shot1", ["It's ten PM,"]),
    ("shot1", ["he's exhausted,"]),
    ("shot1", ["and he turns"]),
    ("shot1", ["off the light."]),
    ("shot2", ["Then his brain"]),
    ("shot2", ["whispers:"]),
    ("shot2", ["remember waving"]),
    ("shot2", ["back at"]),
    ("shot2", ["a stranger?"]),
    ("shot3", ["Five years ago,"]),
    ("shot3", ["when she was"]),
    ("shot3", ["waving at"]),
    ("shot3", ["the guy"]),
    ("shot3", ["behind him."]),
    ("shot4", ["Now nobody's"]),
    ("shot4", ["sleeping"]),
    ("shot4", ["tonight."]),
]

captions = []
w_cursor = 0
for sname, grp_list in caption_groups_spec:
    phrase = grp_list[0]
    n_toks = len(phrase.split())
    matched = final_words[w_cursor:w_cursor + n_toks]
    w_cursor += n_toks
    if matched:
        c_start = matched[0]["start"]
        c_end = matched[-1]["end"] + 0.06
        captions.append({
            "shot": sname,
            "text": phrase,
            "start": round(c_start, 3),
            "end": round(c_end, 3),
            "pop": phrase in ("whispers:", "behind him.", "tonight.")
        })
for i in range(len(captions) - 1):
    if captions[i]["end"] > captions[i+1]["start"]:
        captions[i]["end"] = captions[i+1]["start"]

# 2. Curious Minor-Key Pizzicato + Celesta Underscore (pauses briefly during the 0.35s dread beat & fades cleanly at 10.75s!)
music = np.zeros(N, dtype=np.float32)

def midi_freq(m):
    return 440.0 * (2.0 ** ((m - 69) / 12.0))

def add_note(buf, start_s, dur_s, midi, amp=0.15, kind="pizz"):
    i0 = int(start_s * SR)
    if i0 >= N:
        return
    ln = min(int(dur_s * SR), N - i0)
    tt = np.arange(ln, dtype=np.float32) / SR
    f = midi_freq(midi)
    if kind == "pizz":
        env = np.exp(-tt * 11.0) * (1.0 - np.exp(-tt * 220.0))
        sig = (0.72 * np.sin(2*np.pi*f*tt) + 0.22 * np.sin(2*np.pi*2*f*tt) + 0.06 * np.sin(2*np.pi*3*f*tt)) * env
    elif kind == "celesta":
        env = np.exp(-tt * 5.2) * (1.0 - np.exp(-tt * 350.0))
        sig = (0.65 * np.sin(2*np.pi*f*tt) + 0.25 * np.sin(2*np.pi*2*f*tt) + 0.10 * np.sin(2*np.pi*5.02*f*tt) * np.exp(-tt*18.0)) * env
    else:
        env = np.minimum(1.0, tt / 0.05) * np.exp(-tt * 2.2)
        sig = (0.8 * np.sin(2*np.pi*f*tt) + 0.2 * np.sin(2*np.pi*2*f*tt)) * env
    buf[i0:i0+ln] += amp * sig

beat_s = 60.0 / 112.0
arp_notes = [
    62, 65, 69, 74,  62, 65, 70, 74,
    58, 62, 67, 70,  57, 61, 67, 69,
]
step_s = beat_s / 2.0
num_steps = int((DURATION - 0.35) / step_s)
for st_i in range(num_steps):
    ts = st_i * step_s
    # Leave a dramatic musical breath during the 0.35s comedic dread pause (5.20s..5.55s) so the pause lands hard!
    if 5.20 <= ts < 5.55:
        continue
    note = arp_notes[st_i % len(arp_notes)]
    if 5.58 <= ts < 8.48:
        note += 3
    amp_scale = 0.65 if ts >= 9.90 else 1.0
    add_note(music, ts, 0.35, note, amp=0.075 * amp_scale, kind="pizz")
    if st_i % 2 == 0:
        add_note(music, ts, 0.55, note + 12, amp=0.040 * amp_scale, kind="celesta")
    if st_i % 4 == 0:
        add_note(music, ts, 0.9, note - 12, amp=0.065 * amp_scale, kind="bass")

# Final resolved low D minor pluck at 10.10s fading naturally
add_note(music, 10.05, 0.72, 50, amp=0.065, kind="bass")

# 3. Foley & Expressive Exasperated Ending Sigh
sfx = np.zeros(N, dtype=np.float32)
rng = np.random.default_rng(42)

def place_sfx(start_s, sig, amp=1.0):
    i0 = max(0, int(start_s * SR))
    if i0 >= N:
        return
    ln = min(len(sig), N - i0)
    sfx[i0:i0+ln] += amp * sig[:ln]

def make_tick(bright=False):
    ln = int(0.035 * SR)
    tt = np.arange(ln, dtype=np.float32) / SR
    f0 = 1650.0 if bright else 1220.0
    noise = rng.normal(0, 0.35, ln).astype(np.float32) * np.exp(-tt * 280.0)
    tone = np.sin(2*np.pi*f0*tt) * np.exp(-tt * 190.0)
    return (0.65 * tone + 0.35 * noise)

def make_rustle(dur=0.28):
    ln = int(dur * SR)
    tt = np.arange(ln, dtype=np.float32) / SR
    raw = rng.normal(0, 1.0, ln).astype(np.float32)
    kernel = np.ones(18, dtype=np.float32) / 18.0
    filt = np.convolve(raw, kernel, mode="same")
    env = np.sin(np.pi * tt / dur) ** 1.4
    return filt * env

def make_lamp_click():
    ln = int(0.08 * SR)
    tt = np.arange(ln, dtype=np.float32) / SR
    c1 = (np.sin(2*np.pi*2400*tt) + rng.normal(0, 0.7, ln)) * np.exp(-tt * 320.0)
    c2 = np.zeros(ln, dtype=np.float32)
    off = int(0.028 * SR)
    tt2 = tt[:ln-off]
    c2[off:] = (np.sin(2*np.pi*3400*tt2) + rng.normal(0, 0.5, ln-off)) * np.exp(-tt2 * 380.0) * 0.75
    return (c1 + c2).astype(np.float32)

def make_eye_snap_zap():
    ln = int(0.18 * SR)
    tt = np.arange(ln, dtype=np.float32) / SR
    freq = 320.0 + 1500.0 * (tt / 0.18) ** 0.6
    phase = 2 * np.pi * np.cumsum(freq) / SR
    env = (1.0 - np.exp(-tt * 300.0)) * np.exp(-tt * 18.0)
    return (0.7 * np.sin(phase) + 0.3 * np.sin(2.01 * phase)).astype(np.float32) * env

def make_button_clunk():
    ln = int(0.16 * SR)
    tt = np.arange(ln, dtype=np.float32) / SR
    beep = np.sin(2*np.pi*880*tt) * np.exp(-tt * 28.0)
    thud = np.sin(2*np.pi*160*tt) * np.exp(-tt * 55.0)
    return (0.55 * beep + 0.65 * thud).astype(np.float32)

def make_flashback_shimmer():
    ln = int(0.36 * SR)
    tt = np.arange(ln, dtype=np.float32) / SR
    env = np.sin(np.pi * tt / 0.36)
    sig = (np.sin(2*np.pi*1046.5*tt) + 0.7*np.sin(2*np.pi*1318.5*tt) + 0.5*np.sin(2*np.pi*1568.0*tt) + 0.4*np.sin(2*np.pi*2093.0*tt)) * 0.25
    return (sig * env).astype(np.float32)

def make_whoosh(dur=0.14):
    ln = int(dur * SR)
    tt = np.arange(ln, dtype=np.float32) / SR
    raw = rng.normal(0, 1.0, ln).astype(np.float32)
    k = np.ones(10, dtype=np.float32) / 10.0
    filt = np.convolve(raw, k, mode="same")
    return filt * np.sin(np.pi * tt / dur) ** 1.6

def make_awkward_bonk():
    ln = int(0.14 * SR)
    tt = np.arange(ln, dtype=np.float32) / SR
    return (np.sin(2*np.pi*510*tt) * np.exp(-tt * 42.0) + 0.4 * np.sin(2*np.pi*790*tt) * np.exp(-tt * 75.0)).astype(np.float32)

def make_cricket():
    ln = int(0.16 * SR)
    tt = np.arange(ln, dtype=np.float32) / SR
    pulse = (np.sin(2*np.pi*28*tt) > 0).astype(np.float32)
    return (np.sin(2*np.pi*4350*tt) * pulse * np.sin(np.pi * tt / 0.16)).astype(np.float32)

def make_doom_bell():
    ln = int(0.65 * SR)
    tt = np.arange(ln, dtype=np.float32) / SR
    env = np.exp(-tt * 4.8)
    return (0.6*np.sin(2*np.pi*146.8*tt) + 0.35*np.sin(2*np.pi*293.6*tt) + 0.2*np.sin(2*np.pi*440.0*tt)*np.exp(-tt*9)).astype(np.float32) * env

def make_exasperated_sigh(dur=0.68):
    """Expressive defeated vocalized-breath sigh ('haaahhh...') + pillow deflate."""
    ln = int(dur * SR)
    tt = np.arange(ln, dtype=np.float32) / SR
    # Soft descending vocal cord groan at onset (158Hz -> 108Hz over first 0.32s)
    f0 = 158.0 - 52.0 * np.minimum(1.0, tt / 0.38)
    ph = 2 * np.pi * np.cumsum(f0) / SR
    voiced_env = (np.maximum(0.0, np.sin(np.pi * np.minimum(1.0, tt / 0.36))) ** 1.3) * np.exp(-tt * 3.8)
    glottal = (0.65 * np.sin(ph) + 0.25 * np.sin(2 * ph) + 0.10 * np.sin(3 * ph)) * voiced_env

    # Formant-filtered aspirated breath exhale ("hhhhhaaaahhh")
    white = rng.normal(0, 1.0, ln).astype(np.float32)
    # Two resonant vocal-tract bandpass approximations via windowed sinc / moving differences
    # Smooth breath envelope: quick inhale/attack 60ms, long 620ms tapering exhale
    breath_env = (1.0 - np.exp(-tt * 38.0)) * np.exp(-((tt - 0.14).clip(0) * 3.6)) * (1.0 - (tt / dur) ** 3)
    k_low = np.ones(28, dtype=np.float32) / 28.0
    k_mid = np.ones(9, dtype=np.float32) / 9.0
    air_mid = np.convolve(white, k_mid, mode="same") - np.convolve(white, k_low, mode="same")
    air_warm = np.convolve(white, k_low, mode="same")
    sigh = (0.34 * glottal + 0.52 * air_mid * breath_env + 0.24 * air_warm * breath_env)
    peak = np.max(np.abs(sigh))
    return (sigh / max(1e-5, peak)).astype(np.float32)

# Place all foley events on the v2 timeline!
place_sfx(0.01, make_rustle(0.30), amp=0.18)
for ct in [0.05, 0.60, 1.15, 1.70]:
    place_sfx(ct, make_tick(ct % 1.1 > 0.3), amp=0.11)
place_sfx(2.22, make_lamp_click(), amp=0.34)
place_sfx(2.68, make_eye_snap_zap(), amp=0.26)
place_sfx(3.52, make_button_clunk(), amp=0.25)

# Single tense clock tick right inside the new 0.36s comedic pause after "stranger?" (5.19s..5.55s)!
place_sfx(5.33, make_tick(True), amp=0.18)

# Flashback dissolve & Shot 3 foley (shifted by +0.38s)
place_sfx(5.55, make_flashback_shimmer(), amp=0.16)
place_sfx(6.02, make_whoosh(0.14), amp=0.15)
place_sfx(6.38, make_whoosh(0.14), amp=0.15)
place_sfx(7.46, make_awkward_bonk(), amp=0.28)
place_sfx(7.80, make_cricket(), amp=0.12)
place_sfx(8.12, make_cricket(), amp=0.11)

# Hard cut to 3:47 AM Bedroom at 8.50s + extended ending with full exasperated sigh (9.96s..10.64s)!
place_sfx(8.50, make_doom_bell(), amp=0.24)
for ct in [8.72, 9.06, 9.40, 9.74, 10.08, 10.42, 10.72]:
    place_sfx(ct, make_tick(True), amp=0.16)

# Full exasperated sigh + pillow sink playing out completely from 9.94s to 10.65s!
place_sfx(9.94, make_exasperated_sigh(0.68), amp=0.32)
place_sfx(10.02, make_rustle(0.46), amp=0.20)

# Smooth 80ms master tail fade-out at very end (10.78s..10.867s) so zero abrupt cutoff
fade_n = int(0.085 * SR)
fade_curve = np.linspace(1.0, 0.0, fade_n, dtype=np.float32)

left = vo_track + sfx + music * 0.92
right = vo_track + sfx + np.roll(music, int(0.008 * SR)) * 0.92
left[-fade_n:] *= fade_curve
right[-fade_n:] *= fade_curve

stereo = np.stack([left, right], axis=1)
peak = np.max(np.abs(stereo))
if peak > 0.96:
    stereo *= (0.96 / peak)

mix_wav = aud_dir / "mix_v2_raw.wav"
with wave.open(str(mix_wav), "wb") as wf:
    wf.setnchannels(2)
    wf.setsampwidth(2)
    wf.setframerate(SR)
    wf.writeframes((np.clip(stereo, -1.0, 1.0) * 32767).astype(np.int16).tobytes())

preview_mp3 = aud_dir / "mix_v2_preview.mp3"
subprocess.run([
    "ffmpeg", "-y", "-v", "error", "-i", str(mix_wav),
    "-af", "loudnorm=I=-14.0:TP=-1.5:LRA=9.0,aresample=44100",
    "-b:a", "128k", str(preview_mp3)
], check=True)

timeline_v2 = {
    "duration_sec": DURATION,
    "fps": 30,
    "total_frames": TOTAL_FRAMES,
    "shots": [
        {"id": 1, "name": "bedroom_10pm_lights_out", "start": 0.00, "end": 2.667, "lamp_off_sec": 2.22},
        {"id": 2, "name": "brain_betrayal_cutaway", "start": 2.667, "end": 5.567, "button_press_sec": 3.52, "pause_beat_start": 5.19, "dissolve_out_start": 5.567},
        {"id": 3, "name": "flashback_2021_stranger_wave", "start": 5.567, "end": 8.500, "dissolve_in_end": 5.833, "reveal_truck_start": 6.45, "freeze_sec": 7.46},
        {"id": 4, "name": "bedroom_347am_deadpan", "start": 8.500, "end": DURATION, "blink_sec": 9.88, "sigh_start_sec": 9.94},
    ],
    "shot_vo_windows": shot_windows,
    "words": final_words,
    "captions": captions,
}
(root / "assets" / "timeline_v2.json").write_text(json.dumps(timeline_v2, indent=2), encoding="utf-8")
print("Saved timeline_v2.json and mix_v2_raw.wav! Total frames:", TOTAL_FRAMES, "Duration:", DURATION)
