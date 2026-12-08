import json
import math
import wave
import subprocess
from pathlib import Path
import numpy as np

root = Path(r"C:\Users\rafa\Documents\MY_OWN_CODE_PROJECT\rea-video")
aud_dir = root / "assets" / "audio"
SR = 44100
DURATION = 10.0
N = int(SR * DURATION)

raw_meta = json.loads((aud_dir / "vo_timing.json").read_text(encoding="utf-8"))

# Re-place the 4 segments cleanly with zero overlap!
# First check if shot1 has a pause we can trim slightly so shot1 fits 0.05..2.58s
def load_wav(p):
    with wave.open(str(p), "rb") as wf:
        pcm = np.frombuffer(wf.readframes(wf.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
    return pcm

def tighten_silences(pcm, words_for_shot, orig_seg_start, max_gap_s=0.09):
    # Find silent runs (<0.008 amplitude) longer than max_gap_s and shorten them while shifting subsequent words
    win = int(0.01 * SR)
    n_w = len(pcm) // win
    rms = np.array([np.sqrt(np.mean(pcm[i*win:(i+1)*win]**2)) for i in range(n_w)])
    silent = rms < 0.007
    out_chunks = []
    time_map = [] # (orig_t, new_t)
    orig_pos = 0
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
shot_starts = {
    "shot1": 0.06,
    "shot2": 2.68,
    "shot3": 5.36,
    "shot4": 8.16,
}

final_words = []
shot_Windows = {}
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
    shot_Windows[sname] = {"vo_start": round(st, 3), "vo_end": round(st + dur_s, 3)}
    print(f"{sname}: {st:.3f}s -> {st+dur_s:.3f}s (dur {dur_s:.3f}s)")
    for rw in rwords:
        final_words.append({
            "shot": sname,
            "text": rw["text"],
            "start": round(st + rw["rel_start"], 3),
            "end": round(st + rw["rel_end"], 3),
        })

# Normalize VO peak cleanly to 0.88
vo_peak = np.max(np.abs(vo_track))
if vo_peak > 0:
    vo_track = vo_track * (0.88 / vo_peak)

# Group words into 1-3 word natural caption bursts (matching STYLE_GUIDE.md 1:1!)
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
# Clamp caption overlaps so each chunk hands off cleanly
for i in range(len(captions) - 1):
    if captions[i]["end"] > captions[i+1]["start"]:
        captions[i]["end"] = captions[i+1]["start"]

# 2. Synthesize Curious Minor-Key Pizzicato + Celesta Underscore (D minor, 108 BPM)
music = np.zeros(N, dtype=np.float32)
t_arr = np.arange(N, dtype=np.float32) / SR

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
    else: # bass pad
        env = np.minimum(1.0, tt / 0.05) * np.exp(-tt * 2.2)
        sig = (0.8 * np.sin(2*np.pi*f*tt) + 0.2 * np.sin(2*np.pi*2*f*tt)) * env
    buf[i0:i0+ln] += amp * sig

beat_s = 60.0 / 112.0 # ~0.535s per beat, sneaky curious tiptoe arpeggio
# D minor sneaky progression: Dm -> Bb -> Gm -> A7
arp_notes = [
    62, 65, 69, 74,  62, 65, 70, 74,
    58, 62, 67, 70,  57, 61, 67, 69,
]
step_s = beat_s / 2.0 # eighth notes
num_steps = int(DURATION / step_s)
for st_i in range(num_steps):
    ts = st_i * step_s
    note = arp_notes[st_i % len(arp_notes)]
    # During sunny flashback (5.25..8.15s) shift brighter (+F major feel), then drop dark on 8.15s!
    if 5.25 <= ts < 8.10:
        note += 3
    add_note(music, ts, 0.35, note, amp=0.075, kind="pizz")
    if st_i % 2 == 0:
        add_note(music, ts, 0.55, note + 12, amp=0.040, kind="celesta")
    if st_i % 4 == 0:
        add_note(music, ts, 0.9, note - 12, amp=0.065, kind="bass")

# 3. Synthesize 15 Crisp Diegetic Foley & SFX Events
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
    # Band-limited soft cloth noise
    raw = rng.normal(0, 1.0, ln).astype(np.float32)
    kernel = np.ones(18, dtype=np.float32) / 18.0
    filt = np.convolve(raw, kernel, mode="same")
    env = np.sin(np.pi * tt / dur) ** 1.4
    return filt * env

def make_lamp_click():
    ln = int(0.08 * SR)
    tt = np.arange(ln, dtype=np.float32) / SR
    c1 = (np.sin(2*np.pi*2400*tt) + rng.normal(0, 0.7, ln)) * np.exp(-tt * 320.0)
    # tiny metallic secondary clink 28ms later
    c2 = np.zeros(ln, dtype=np.float32)
    off = int(0.028 * SR)
    tt2 = tt[:ln-off]
    c2[off:] = (np.sin(2*np.pi*3400*tt2) + rng.normal(0, 0.5, ln-off)) * np.exp(-tt2 * 380.0) * 0.75
    return (c1 + c2).astype(np.float32)

def make_eye_snap_zap():
    ln = int(0.18 * SR)
    tt = np.arange(ln, dtype=np.float32) / SR
    # Crisp ascending comic pop + neural shimmer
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
    # Hollow woodblock bonk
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

# Place Frame-0 Hook Foley & full 10s SFX timeline!
place_sfx(0.01, make_rustle(0.30), amp=0.18)          # Frame-0 mattress settle hook!
for ct in [0.05, 0.60, 1.15, 1.70]:
    place_sfx(ct, make_tick(ct % 1.1 > 0.3), amp=0.11) # Soft bedroom clock ticks
place_sfx(2.22, make_lamp_click(), amp=0.34)           # Lamp pull-chain CLICK on "turns off the light"!
place_sfx(2.68, make_eye_snap_zap(), amp=0.26)         # Eye-snap neural POP on Cut 2!
place_sfx(3.52, make_button_clunk(), amp=0.25)         # Brain operator hits CRINGE 2021 button!
place_sfx(5.20, make_flashback_shimmer(), amp=0.16)    # Cross-dissolve flashback chime!
place_sfx(5.65, make_whoosh(0.14), amp=0.15)           # Enthusiastic arm wave 1
place_sfx(6.02, make_whoosh(0.14), amp=0.15)           # Enthusiastic arm wave 2
place_sfx(7.08, make_awkward_bonk(), amp=0.28)         # Awkward realization BONK on "guy behind him"
place_sfx(7.42, make_cricket(), amp=0.12)              # Awkward cricket chirp 1
place_sfx(7.72, make_cricket(), amp=0.11)              # Awkward cricket chirp 2
place_sfx(8.12, make_doom_bell(), amp=0.24)            # Hard cut 3:47 AM doom chime!
for ct in [8.35, 8.68, 9.01, 9.34, 9.67]:
    place_sfx(ct, make_tick(True), amp=0.17)           # Amplified 3:47 AM insomnia clock ticks!
place_sfx(9.50, make_rustle(0.32), amp=0.18)           # Defeated pillow sink at end!

# Mix stems (music -18 dB under VO; crisp foley; stereo subtle width on music)
left = vo_track + sfx + music * 0.92
right = vo_track + sfx + np.roll(music, int(0.008 * SR)) * 0.92
stereo = np.stack([left, right], axis=1)
peak = np.max(np.abs(stereo))
if peak > 0.96:
    stereo *= (0.96 / peak)

mix_wav = aud_dir / "mix_raw.wav"
with wave.open(str(mix_wav), "wb") as wf:
    wf.setnchannels(2)
    wf.setsampwidth(2)
    wf.setframerate(SR)
    wf.writeframes((np.clip(stereo, -1.0, 1.0) * 32767).astype(np.int16).tobytes())

# Master preview with exact -14.0 LUFS loudnorm filter from STYLE_GUIDE.md
preview_mp3 = aud_dir / "mix_mastered_preview.mp3"
subprocess.run([
    "ffmpeg", "-y", "-v", "error", "-i", str(mix_wav),
    "-af", "loudnorm=I=-14.0:TP=-1.5:LRA=9.0,aresample=44100",
    "-b:a", "128k", str(preview_mp3)
], check=True)

# Verify integrated LUFS
ebur = subprocess.run(
    ["ffmpeg", "-nostats", "-i", str(preview_mp3), "-filter_complex", "ebur128=peak=true", "-f", "null", "-"],
    capture_output=True, text=True
).stderr
for line in ebur.splitlines():
    if "I:" in line and "LUFS" in line:
        print("Mastered Audio Loudness:", line.strip())

timeline = {
    "duration_sec": DURATION,
    "fps": 30,
    "total_frames": 300,
    "shots": [
        {"id": 1, "name": "bedroom_10pm_lights_out", "start": 0.00, "end": 2.667, "lamp_off_sec": 2.22},
        {"id": 2, "name": "brain_betrayal_cutaway", "start": 2.667, "end": 5.300, "button_press_sec": 3.52, "dissolve_out_start": 5.100},
        {"id": 3, "name": "flashback_2021_stranger_wave", "start": 5.300, "end": 8.133, "reveal_truck_start": 6.15, "freeze_sec": 7.08},
        {"id": 4, "name": "bedroom_347am_deadpan", "start": 8.133, "end": 10.000, "blink_sec": 9.40, "sink_sec": 9.50},
    ],
    "shot_vo_windows": shot_Windows,
    "words": final_words,
    "captions": captions,
}
(root / "assets" / "timeline.json").write_text(json.dumps(timeline, indent=2), encoding="utf-8")
print("Saved assets/timeline.json with", len(captions), "caption chunks!")
