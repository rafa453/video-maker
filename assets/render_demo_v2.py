import sys
import time
import json
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(r"C:\Users\rafa\Documents\MY_OWN_CODE_PROJECT\rea-video")
timeline = json.loads((root / "assets" / "timeline_v2.json").read_text(encoding="utf-8"))
TOTAL_FRAMES = int(timeline["total_frames"])

frames_dir = Path(r"C:\Users\rafa\.gemini\antigravity-cli\brain\afd68fc3-9b48-4dd7-a2d0-1cfe397b20ba\scratch\demo_v2_frames")
frames_dir.mkdir(parents=True, exist_ok=True)
for old in frames_dir.glob("frame_*.png"):
    old.unlink()

out_mp4 = root / "output" / "demo_10s_v2.mp4"
out_mp4.parent.mkdir(parents=True, exist_ok=True)
mix_wav = root / "assets" / "audio" / "mix_v2_raw.wav"

errors = []
t0 = time.time()
with sync_playwright() as p:
    browser = p.chromium.launch(
        headless=True,
        args=["--use-gl=angle", "--enable-webgl", "--ignore-gpu-blocklist"]
    )
    page = browser.new_page(viewport={"width": 1080, "height": 1920}, device_scale_factor=1)
    page.on("pageerror", lambda err: errors.append(str(err)))

    page.goto("http://localhost:5173/")
    page.wait_for_load_state("networkidle")
    page.wait_for_function("window.__DEMO_READY__ === true", timeout=15000)

    for i in range(TOTAL_FRAMES):
        page.evaluate(f"window.renderFrame({i})")
        page.screenshot(path=str(frames_dir / f"frame_{i:05d}.png"), type="png")
        if (i + 1) % 50 == 0 or (i + 1) == TOTAL_FRAMES:
            elapsed = time.time() - t0
            print(f"Rendered {i+1}/{TOTAL_FRAMES} frames ({elapsed:.1f}s)", flush=True)

    browser.close()

if errors:
    print("PAGE ERRORS:", errors)
    sys.exit(1)

print(f"Stitching {TOTAL_FRAMES} frames + v2 audio mix via FFmpeg (-14.0 LUFS loudnorm)...", flush=True)
subprocess.run([
    "ffmpeg", "-y", "-v", "error",
    "-framerate", "30",
    "-i", str(frames_dir / "frame_%05d.png"),
    "-i", str(mix_wav),
    "-filter_complex", "[1:a]loudnorm=I=-14.0:TP=-1.5:LRA=9.0,aresample=44100[aout]",
    "-map", "0:v:0", "-map", "[aout]",
    "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p", "-r", "30",
    "-c:a", "aac", "-b:a", "192k", "-ac", "2",
    "-shortest", "-movflags", "+faststart",
    str(out_mp4)
], check=True)

print(f"SUCCESS: {out_mp4} ({out_mp4.stat().st_size / 1024 / 1024:.2f} MB)", flush=True)
