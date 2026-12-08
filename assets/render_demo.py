import sys
import time
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(r"C:\Users\rafa\Documents\MY_OWN_CODE_PROJECT\rea-video")
frames_dir = Path(r"C:\Users\rafa\.gemini\antigravity-cli\brain\e39f59b1-e377-4618-a4b5-8c226d0b542a\scratch\demo_frames")
frames_dir.mkdir(parents=True, exist_ok=True)
for old in frames_dir.glob("frame_*.png"):
    old.unlink()

out_mp4 = root / "output" / "demo_10s.mp4"
out_mp4.parent.mkdir(parents=True, exist_ok=True)
mix_wav = root / "assets" / "audio" / "mix_raw.wav"

TOTAL_FRAMES = 300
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
        if (i + 1) % 50 == 0:
            elapsed = time.time() - t0
            print(f"Rendered {i+1}/{TOTAL_FRAMES} frames ({elapsed:.1f}s)")

    browser.close()

if errors:
    print("PAGE ERRORS:", errors)
    sys.exit(1)

print("Stitching 300 frames + audio mix via FFmpeg (-14.0 LUFS loudnorm)...")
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

print(f"SUCCESS: {out_mp4} ({out_mp4.stat().st_size / 1024 / 1024:.2f} MB)")
