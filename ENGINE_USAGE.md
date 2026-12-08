# ENGINE_USAGE.md — Episode Authoring Cheat-Sheet

Generate new photorealistic 3D + 2D stickman episodes by writing a single JSON file in `./episodes/<name>.json`. **Never modify `./engine/` files**—lighting, CC0 `.glb` props, PBR textures, HDRI, GTAO/Bloom/DoF post-processing, shadows, and FFmpeg mastering are locked inside the engine.

---

## 1. CLI Commands (Validate & Render)

```powershell
# Validate episode JSON (checks environments, anchor slots, poses, expressions, cameras)
node engine/renderPipeline.js episodes/<file>.json --validate

# Fast preview render (bypasses GTAO & Bokeh DoF)
node engine/renderPipeline.js episodes/<file>.json --quality=draft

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
      { "id": "shot1", "wav": "assets/audio/vo_shot1.wav", "startSec": 0.06, "text": "Spoken line (auto-TTS if wav omitted)" }
    ],
    "music": { "enabled": true, "bpm": 112, "pauseRanges": [[5.2, 5.55]], "majorRanges": [[5.6, 8.5]] },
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
- **Built-In SFX (`audio.sfx[].type`)**:
  `rustle`, `tick`, `tick_bright`, `lamp_click`, `eye_snap`, `button_clunk`, `shimmer`, `whoosh`, `awkward_bonk`, `cricket`, `doom_bell`, `exasperated_sigh`
