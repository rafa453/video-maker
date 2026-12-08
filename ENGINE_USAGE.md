# ENGINE_USAGE.md — Episode Authoring Cheat-Sheet

Generate new photorealistic 3D + 2D stickman episodes by writing a single JSON file in `./episodes/<name>.json`. **Never modify `./engine/` files**—lighting, CC0 `.glb` props, PBR textures, HDRI, GTAO/Bloom/DoF post-processing, shadows, and FFmpeg mastering are locked inside the engine.

---

## 1. CLI Commands (Validate & Render)

```powershell
# Validate episode JSON (checks environments, anchor slots, poses, expressions, cameras)
node engine/renderPipeline.js episodes/<file>.json --validate

# Fast preview render (bypasses GTAO & Bokeh DoF)
node engine/renderPipeline.js episodes/<file>.json --quality=draft

# Fast audio-only preview (synthesizes Edge Neural TTS + auto-ducked BGM + SFX -> output/<id>_audio_preview.mp3)
node engine/renderPipeline.js episodes/<file>.json --audio-only

# Fast audio remux (rebuilds mastered audio & swaps track on existing MP4 via -c:v copy)
node engine/renderPipeline.js episodes/<file>.json --remux-audio

# Full photorealistic production render (1080x1920 @ 30fps, -14.0 LUFS MP4)
node engine/renderPipeline.js episodes/<file>.json
```

---

## 2. Episode JSON Schema

```json
{
  "id": "ep02_example",
  "title": "Episode Title",
  "outputFile": "output/ep02_example.mp4",
  "renderQuality": "high",
  "fps": 30,
  "durationSec": 12.0,
  "characters": {
    "hero": {
      "variant": "standard",
      "shirtColor": "#4D7AC9",
      "hairColor": "#7E4E2C",
      "hairStyle": "messy",
      "collarType": "tee",
      "badgeText": "2021",
      "hasSunglasses": false,
      "worldHeight": 2.05
    }
  },
  "shots": [
    {
      "id": "shot1",
      "environment": "bedroom",
      "startSec": 0.0,
      "endSec": 4.0,
      "transitionIn": { "type": "cut" },
      "camera": { "preset": "slow_push_in", "targetSlot": "slot_bed", "fov": 55 },
      "props": { "lampOn": true, "clockTime": "10:00 PM", "signValue": 4 },
      "cast": [
        {
          "character": "hero",
          "slot": "slot_bed",
          "pose": "lying_bed",
          "expression": "neutral",
          "mouth": "closed",
          "faceTurn": 0.0,
          "blinkAtFrames": [24, 25, 26],
          "actions": [
            { "type": "set_state", "atSec": 2.0, "expression": "wide_eyed", "mouth": "small_o" }
          ]
        }
      ]
    }
  ],
  "audio": {
    "voiceover": [
      { "id": "shot1", "startSec": 0.06, "voice": "narrator", "rate": "+3%", "pitch": "+0Hz", "text": "Spoken line (Edge Neural TTS, or pass wav)" }
    ],
    "music": { "enabled": true, "style": "comedic_pizzicato", "bpm": 112, "pauseRanges": [[5.2, 5.55]], "majorRanges": [[5.6, 8.5]] },
    "sfx": [
      { "type": "lamp_click", "atSec": 2.22, "amp": 0.34 }
    ]
  },
  "captions": [
    { "text": "It's ten PM,", "start": 0.06, "end": 0.80, "pop": false }
  ]
}
```

- **`transitionIn`**: `{ "type": "cut" }` or `{ "type": "dissolve", "durationSec": 0.266 }`
- **`character.variant`**: `"standard"` | `"tall"` | `"mini"`
- **`character.hairStyle`**: `"messy"` | `"bun"` | `"parted"` | `"headset"`
- **`character.collarType`**: `"tee"` | `"pajama"` | `"vest"`

---

## 3. Environments, Anchor Slots & Interactive Gag Props

Always place characters on fixed **Anchor Slots** so they never clip props or teleport across shots.

| Environment | Fixed Anchor Slots | Interactive `props` Keys |
| :--- | :--- | :--- |
| **`bedroom`** | `slot_bed`, `slot_left`, `slot_center`, `slot_right` | `lampOn` (bool), `lampOffAtSec` (sec), `clockTime` (`"10:00 PM"`), `clockAlert` (bool), `clockBlinkColon` (bool), `signVisible` (bool), `signTitle`, `signSubtitle`, `signValue`, `signAlert`, `brainPod` (`{ appearAtSec, buttonPressAtSec, header, idleTitle, triggeredTitle, subtitle, footer }`) |
| **`cafe`** | `slot_left`, `slot_center`, `slot_center_right`, `slot_right`, `slot_two_shot_mid`, `slot_three_shot_mid` | `signHeader` (`"2021 CAFE"`), `signLines` (array of 3 strings), `signFooter` (`"(NO REFUNDS)"`) |
| **`brainArchive`** | `slot_left`, `slot_center`, `slot_right`, `slot_console` | `screenHeader`, `screenIdleTitle`, `screenTriggeredTitle`, `screenSubtitle`, `screenFooter`, `buttonPressed` (bool), `buttonPressAtSec` (sec) |
| **`office`** | `slot_desk`, `slot_left`, `slot_center`, `slot_right` | `whiteboardTitle`, `whiteboardValue`, `whiteboardAlert` (bool), `whiteboardFlipAtSec` (sec), `whiteboardFlippedValue`, `monitorHeader`, `monitorText`, `monitorAlert` (bool), `monitorAlertAtSec` (sec), `monitorAlertHeader`, `monitorAlertText`, `lightsOn` (bool) |
| **`livingRoom`** | `slot_left`, `slot_center`, `slot_right`, `slot_two_shot_mid` | `lightsOn` (bool), `lightsOffAtSec` (sec), `signTitle`, `signValue`, `signAlert` (bool), `robotPoweredOn` (bool), `robotPowerOffAtSec` (sec) |

---

## 4. Stickman Poses, Expressions, Actions & Mouths

- **Poses (`pose`)**: `idle`, `lying_bed`, `sitting_shocked`, `sitting_slump`, `waving`, `wave_droop`, `walking`, `typing`, `facepalm`, `button_slam`, `reach_lamp`
- **Expressions (`expression`)**: `neutral`, `happy`, `cringe`, `wide_eyed`, `exhausted`, `sleeping`, `smug`
- **Mouths (`mouth`, optional)**: `closed`, `smirk`, `small_o`, `talk_open`, `happy_open`, `grit_teeth`, `frown`
- **Timed `actions[]` types**:
  - `set_state`: `{ type, atSec, untilSec?, pose?, expression?, mouth?, blush?, sweatDrop?, faceTurn?, pupilShiftX?, pupilShiftY? }`
  - `reach_lamp`: `{ type, startSec, peakSec, endSec }`
  - `jolt`: `{ type, atSec, strength? }`
  - `glance`: `{ type, startSec, durationSec, pupilShiftX, pupilShiftY, resetAtSec? }`
  - `walk_to_slot`: `{ type, toSlot, startSec, endSec, faceTurnEnd?, waveWhileWalking?, lowerArmStartFrac? }`
  - `wave_droop`: `{ type, atSec, durationSec, expression?, mouth?, blush?, sweatDrop?, pupilShiftX?, jolt? }`
  - `sigh_slump`: `{ type, inhaleStartSec, sighStartSec, durationSec, expressionAfterSec?, expressionAfter? }`

---

## 5. Camera Presets & Built-In SFX

- **Camera Presets (`camera.preset`)**:
  - `static_medium` — locked deadpan medium shot on `targetSlot`
  - `slow_push_in` — gentle dolly push-in toward `targetSlot`
  - `pull_back_reveal` — pulls back & trucks from `targetSlot` to `endTargetSlot` (supports `delayFrac`, `moveDurationFrac`)
  - `closeup_face` — tight reaction framing on `targetSlot`
  - `over_shoulder` — angled shot from `targetSlot` looking toward `endTargetSlot`
  - `orbit_arc` — 2D-stickman-safe front-facing polar sweep around `targetSlot` (`startAngleDeg` default `-24`, `endAngleDeg` default `24`, clamped to `±35°`, `radius` default `2.45`, optional `startRadius`/`endRadius`, `startHeightOffset`/`endHeightOffset`)
  - `crane_reveal` — low/tight subject framing sweeping up & wide into an establishing overview (set `reverse: true` to descend high → tight)
  - `low_angle_hero` — dramatic upward hero angle kept cleanly above desk/monitor/furniture height, looking up at `targetSlot`
  - `dutch_panic` — wide-angle tilted push-in for tense/chaotic beats (defaults `rollDeg: -11`, `handheld: 0.45`)
  - `lateral_parallax` — smooth sideways truck shot emphasizing depth separation (`truckDistance`, `direction: 1 | -1`, `distance`)
- **Universal Camera Modifiers (optional on EVERY shot's `camera`)**:
  - `handheld`: float `0.0`–`1.0` (default `0.15`; deterministic Perlin/sine position & rotation drift; set `0` for locked tripod)
  - `rollDeg`: number (default `0`; Dutch tilt / banking angle; also supports `startRollDeg` & `endRollDeg`)
  - `shake`: `{ atSec, intensity?, durationSec? }` (or array) — damped impact camera shake at global episode time `atSec`
- **Built-In SFX (`audio.sfx[].type`)**:
  `rustle`, `tick`, `tick_bright`, `lamp_click`, `eye_snap`, `button_clunk`, `shimmer`, `whoosh`, `awkward_bonk`, `cricket`, `doom_bell`, `exasperated_sigh`

---

## 6. Neural TTS Voices, Music Styles & Audio Mastering

- **Voiceover (`audio.voiceover[]`)**: If `wav` is provided and exists on disk, it is used directly; otherwise **Edge Neural TTS** synthesizes and caches `.wav` clips by `{text, voice, rate, pitch}` hash inside `./assets/audio/tts_cache/`.
  - `voice`: preset name OR any raw Edge voice ID (defaults to `narrator`):
    - `narrator` → `en-US-AndrewMultilingualNeural` (warm storytelling)
    - `hero` → `en-US-BrianNeural` (casual young male)
    - `female` → `en-US-AvaMultilingualNeural` (expressive female)
    - `operator` → `en-GB-RyanNeural` (cheeky British, default `rate: "+6%"`)
    - `boss` → `en-US-ChristopherNeural` (deadpan authority, default `pitch: "-4Hz"`)
    - `id_male` → `id-ID-ArdiNeural` | `id_female` → `id-ID-GadisNeural`
  - `rate` (optional): e.g. `"+6%"`, `"-5%"` | `pitch` (optional): e.g. `"+3Hz"`, `"-4Hz"`
  - Automatic silence trimming and **overlap guard** keep lines crisp and prevent voices from colliding.
- **Background Music (`audio.music`)**:
  - `file` (optional): path to a custom royalty-free track (e.g. `"assets/audio/bgm_track.mp3"`), auto-looped to episode duration.
  - `style` (procedural 8-bar A/B phrase with chords, bass, and soft percussion): `"comedic_pizzicato"` (default), `"lofi_night"`, `"office_tension"`.
  - Smooth FFmpeg **sidechain auto-ducking** (~10 dB under speech) respects `pauseRanges` for dead-silence comedic beats.
- **Broadcast Mastering**: Voice bus runs `highpass=80Hz` → subtle 3 kHz presence EQ → gentle `acompressor`, then mixes with ducked BGM + SFX and normalizes to **-14.0 LUFS** (`TP=-1.5`).
