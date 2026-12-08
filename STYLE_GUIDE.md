# STYLE_GUIDE.md — 1:1 Technical & Creative Blueprint (3D World + 2D Stickman Shorts)

> **Purpose:** Machine-readable, zero-ambiguity production specification reverse-engineered from all 7 reference YouTube Shorts in `./references/` (and visual forensics in `./contact-sheets/`). Follow these exact parameters to replicate the visual look, 2D-in-3D character integration, camera direction, narrative pacing, burned-in captions, and audio mastering purely in **Three.js (`r186`) + Canvas2D + Playwright + FFmpeg** without Blender.

---

## 0. Reference Corpus Summary (Forensic Baseline)

| ID | Reference Title | Source Res | FPS | Duration | Shots (`rea-video`) | Median Shot | Camera Moving % | Mastered Loudness |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `01` | *Why Astronauts Can't Flush in Space* | `720x1280` | 30 | `61.3s` | 19 | `2.13s` | `65.3%` | `-14.1 LUFS` |
| `02` | *The Prisoner Who Tunneled Into a Bank* | `720x1280` | 30 | `55.4s` | 12 | `3.88s` | `79.3%` | `-14.1 LUFS` |
| `03` | *The Instinct That Makes You Crash* | `720x1280` | 30 | `59.5s` | 19 | `2.77s` | `72.4%` | `-14.0 LUFS` |
| `04` | *Why Drivers Started Filming The Road* | `720x1280` | 30 | `62.3s` | 19 | `2.73s` | `61.7%` | `-14.0 LUFS` |
| `05` | *How One Cart Stopped an Entire Army* | `720x1280` | 30 | `66.9s` | 10 | `3.17s` | `75.3%` | `-14.1 LUFS` |
| `06` | *How Mine Salting Worked* | `720x1280` | 30 | `61.1s` | 25 | `1.93s` | `72.7%` | `-14.0 LUFS` |
| `07` | *The Strangest Tree of World War I* | `1080x1920` | 30 | `66.7s` | 12 | `4.06s` | `78.9%` | `-14.0 LUFS` |

**Core Visual Identity:** Stylized, clean mid-poly 3D PBR diorama environments (`MeshStandardMaterial`, crisp shadows, volumetric light shafts, readable background gag signage) populated by **hand-drawn-style 2D cartoon stickman characters** living directly inside the 3D depth buffer—casting real 3D shadows onto floors/walls, sitting inside 3D vehicles, diving into 3D holes, and interacting with 3D props.

---

## 1. Render Engine & Frame Pipeline Constants (Three.js `r186`)

```yaml
delivery:
  width: 1080
  height: 1920
  aspect_ratio: 0.5625          # 9:16 vertical
  fps: 30                       # Deterministic stepped clock: t = frameIndex / 30.0
  duration_target_sec: [55, 67] # Ideal sweet spot: 58.0s - 64.0s
  pixel_ratio: 1                # Exact 1:1 1080x1920 viewport capture in headless Chromium

renderer:
  class: THREE.WebGLRenderer
  antialias: true
  powerPreference: "high-performance"
  outputColorSpace: THREE.SRGBColorSpace
  toneMapping: THREE.ACESFilmicToneMapping
  toneMappingExposure: 1.08     # Slightly punchy midtones without blowing out white stickman heads
  shadowMap_enabled: true
  shadowMap_type: THREE.PCFSoftShadowMap
```

### Mandatory Safe Zones (`1080x1920`)
- **Top UI Buffer (`Y: 0–160px`):** Keep critical faces/text out; reserved for sky, ceilings, overhanging tree branches, or top of large props.
- **Primary Action & Character Stage (`Y: 220–1280px`, `X: 90–990px`):** Stickman heads and key 3D mechanism reveals must sit cleanly in this window.
- **Burned-In Caption Lock Line (`Y_center: 1351px`, band `Y: 1295–1410px`):** Reserved exclusively for the 1–3 word burned-in subtitles (`70.36%` from top). Never place small readable background prop text along `Y: 1290–1420px` where captions will occlude it.
- **Bottom YouTube Shorts UI Zone (`Y: 1480–1920px`):** Floor foreground, road asphalt, grass blades, stickman lower legs/shadows; no vital story text here.

---

## 2. 3D Environment, Prop Geometry & Lighting Specifications

### 2.1 3D Modeling & Material Aesthetic ("Stylized Mid-Poly Diorama")
1. **Geometry Complexity:**
   - Clean architectural blocks, beveled edges (`bevelSize: 0.015–0.03m`), smooth cylinders (`24–32` radial segments), and stylized hero props.
   - **Never use raw noisy photogrammetry or gritty high-frequency normal maps.** Surfaces read as clean painted metal, matte drywall, warm timber planks, smooth wet mud, or crisp checkerboard tiles.
   - **Terrain Dual-Mesh Trick (for puddles/craters, ref `07`):** Combine an undulating vertex-displaced ground `PlaneGeometry` (`roughness: 0.82`, `metalness: 0.04`) with a flat specular water `PlaneGeometry` (`roughness: 0.06`, `metalness: 0.15`, color `#5C768D`) intersecting the low craters so puddles automatically reflect the sky dome.
   - **Foliage & Grass (ref `03`, `04`, `05`):** Use `THREE.InstancedMesh` tapered grass blades (`3–5` vertices per blade, gradient `#4F9E24` base to `#8BE03C` tip) with subtle vertex/instance wind sway (`sin(t * 2.4 + x * 0.7) * 0.06`), and clustered icosphere/rounded leaf clumps on stylized grooved tree trunks.
2. **Signature 3D Cutaway & Exploded-Diagram Mechanics (refs `01`, `02`, `05`, `07`):**
   - At least once per video (typically during the Act 5 *"You see..."* explanation at `38s–58s`), transform the 3D set into a **physical visual diagram**:
     - **Ant-Farm Earth Cross-Section (`02`, `07`):** Slice the terrain with a vertical front clipping plane, showing stratified soil bands (`#C68E4E` topsoil, `#D9B36C` sand, `#8C5828` clay, dark `#231912` contour divider lines) and lit underground tunnels (`PointLight` `#FFA43B`).
     - **Exploded Mechanical Shell (`05`, `07`):** Animate outer 3D casing slabs sliding radially outward (`easeOutCubic` over `0.6s`) to expose internal steel tubes, hoses, gunpowder charges, or hidden compartments.
3. **Mandatory Background Micro-Text Gag Props:**
   - Every environment must include **1–3 dry-humor readable diegetic labels/signs** rendered onto `CanvasTexture` decals on 3D props:
     - Examples from references: `"NEW GUY"` shirt tag & `"MEGA SIP"` juice pouch (`01`), `"NO FLUSHING TONIGHT"` & `"GUIDO"` console (`01`), `"DAYS SINCE LAST CRASH: 7"` & `"DON'T HIT THIS TREE"` neon arrow (`03`), `"WHPLSH"` license plate & `"2 DAYS SINCE DALE'S LAST NECK INJURY"` desk plaque (`04`), `"CANDLES 40 LBS"` & `"SURE THING MINE — EST. 1899"` (`06`).

### 2.2 Master Three.js Lighting Rig

Every scene uses a **4-layer motivated lighting setup** (per `shot-director` rule: *every light has a visible or implied physical source*):

```javascript
// 1. Hemisphere Sky/Ground Fill (prevents pitch-black crushed shadows)
const hemiLight = new THREE.HemisphereLight(palette.hemiSky, palette.hemiGround, 0.65);
scene.add(hemiLight);

// 2. Primary Motivated Key Light (Sun, Moon, Overhead Cabin Lamp, or Bunk Window)
const keyLight = new THREE.DirectionalLight(palette.keyColor, palette.keyIntensity); // 1.8 - 2.6
keyLight.position.set(6, 11, 7); // ~35°-50° azimuth, 45°-60° elevation
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 0.5;
keyLight.shadow.camera.far = 45;
// Keep shadow frustum tight around active stage (+/- 8m) for razor-sharp stickman leg shadows:
keyLight.shadow.camera.left = -8;
keyLight.shadow.camera.right = 8;
keyLight.shadow.camera.top = 10;
keyLight.shadow.camera.bottom = -6;
keyLight.shadow.bias = -0.0004;
keyLight.shadow.normalBias = 0.015;
scene.add(keyLight);

// 3. Cool/Warm Separation Rim Light (opposite azimuth, back-top)
const rimLight = new THREE.DirectionalLight(palette.rimColor, 0.75);
rimLight.position.set(-6, 5, -7);
scene.add(rimLight);

// 4. Practical Point Lights + Volumetric Light Shafts (when indoors/underground/night)
// Use THREE.PointLight(color, intensity: 2.5-5.0, distance: 12, decay: 1.8)
// Pair windows/ceiling lamps with a translucent additive ConeGeometry beam:
//   color: #FFF3D6, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false
```

### 2.3 Verified Biome Color & Fog Palettes (Exact Sampled Hex Values)

| Biome / Mood | Sky / Background | Fog (`FogExp2` or Linear) | Key Light (`Color` @ `Int`) | Hemi (`Sky` / `Ground`) | Primary Environment Surfaces | Accent / Emissive |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **A. Sci-Fi Cabin & Orbit** (`01`) | Space `#05070E`, Cabin `#2B313D` | `FogExp2(#0B1020, 0.012)` | `#F4F8FF` @ `2.1` | `#9CC4FF` / `#1D222C` | Checker tile `#F2F4F7` & `#14171C`, Hull `#3A4252`, Wood trim `#7A4222` | Earth glow `#6FE3FF`, Screen `#2AF598`, Alert `#E62E2D`, Stripe `#F2791A` |
| **B. Prison / Bank Vault** (`02`) | Day cell `#D8D5CE`, Night `#1E2448` | `Fog(#22284A, 8, 32)` | Day `#FFF7E8` @ `2.2`, Night `#7C96FF` @ `1.1` | `#B8C6E8` / `#3D2330` | Lower wall `#6B94B3`, Upper brick `#DDD9D0`, Maroon floor `#5C2A3E`, Brass `#D4AF37`, Steel `#8E97A4` | Tunnel glow `#FFB347`, Cash `#85BB65`, Blue vault `#1E439C` |
| **C. Sunny Rural Highway** (`03`, `04`) | Zenith `#3A7CE8`, Horizon `#C8DCF2` | `Fog(#CFE0F2, 22, 95)` | `#FFF8E7` @ `2.5` | `#87CEFA` / `#4B6E2A` | Asphalt `#555B66`, Lane line `#F2C935`, Grass `#5DAE2B`–`#8BE03C`, Wheat `#C9B458` | Neon sign `#FF2E3B`, Sheriff green `#2E6F40`, Rage eye `#FF2A1A` |
| **D. Overcast Rain / Night** (`04`) | Rain `#4A6B82`, Night `#0B1536` | `FogExp2(#5B788C, 0.024)` | Rain `#BFD6E6` @ `1.4`, Headlight `#FFFBE6` @ `4.0` | `#7A99B0` / `#222B35` | Wet road `#374452`, Car interior `#6E747C`, Maroon seat `#7D1E38` | Brake bar `#FF1E26`, Dashcam REC `#FF2222`, Lambo `#6EEB2C` |
| **E. Fortress & Battlefield** (`05`) | Zenith `#1D63D8`, Horizon `#9CC2F5` | `Fog(#B3CEF2, 30, 130)` | `#FFF4DC` @ `2.4` | `#7FB3FF` / `#4A6B2C` | Stone wall `#9A968C`, Wood cart `#D6A154`, Dirt path `#8A795D`, Hills `#3F8C2E` | Royal banner `#1E44B8`, Armor gold `#E5B82E`, Fuse spark `#FFE66D` |
| **F. Underground Mine** (`06`) | Rock `#3B2616` | `FogExp2(#24160C, 0.042)` | Lantern `#FFB85C` @ `2.8` (PointLights) | `#8C5E35` / `#1C120A` | Sandstone `#A87442`, Dark timber `#4E3119`, Crate `#B88B4A`, Steel rail `#68707A` | Gold vein `#FFD738`, Dynamite `#D92B26`, Spotlight `#FFF1C9` |
| **G. WWI Sunset Trench** (`07`) | Zenith `#2D5BC4`, Sunset `#F5D29C` | `Fog(#D9BA96, 18, 85)` | `#FFD599` @ `2.3` (low 18° elevation) | `#8AA8E0` / `#523624` | Wet mud `#6B442B`, Puddle `#7D93B0`, Sandbag `#C29B61`, Bark `#B5895A`, Steel core `#7B8596` | Sniper glint `#66FFFF`, Bunker bulb `#FFA73B` |

### 2.4 Post-Processing Stack
Keep post-processing restrained so the crisp 2D stickman ink lines never blur:
1. **Selective Bloom (`UnrealBloomPass`):** `threshold: 0.88`, `strength: 0.35`, `radius: 0.3` — triggers **only** on emissive surfaces (`color > 1.0` or pure bright screens, fuse sparks, glowing anime rage/sniper eyes, stars, headlights), never on the `#FFFFFF` stickman face (keep stickman face diffuse un-bloomed at `0.94` linear / below bloom threshold, or render stickmen without emissive boost).
2. **Subtle Edge Vignette (Optional ShaderPass):** `offset: 1.05`, `darkness: 0.22` in dark mine/night/bunker scenes (`01` night, `02` cell night, `06` mine). Zero chromatic aberration, zero heavy film grain, zero full-screen depth-of-field blur (use deep focus across 95% of shots).

---

## 3. 2D Stickman Character Specification & 3D Integration

### 3.1 Canonical Proportions (Normalized to Head Height `1.0 H`)

Measured directly from `1080x1920` character crops (`./contact-sheets/00_STICKMAN_ANATOMY_COMPARISON.jpg`):

| Component | Standard Adult Rig | Tall / Aristocrat Variant (`06`) | Short / Stout Variant (`02`, `06`) | Pixel Size in Medium Shot (`1080x1920`) |
| :--- | :---: | :---: | :---: | :---: |
| **Head Height (`H`)** | `1.00 H` | `1.00 H` | `1.00 H` | `215 px` |
| **Head Width (`W_head`)** | `1.22 H` (`1.18–1.25 H`) | `1.22 H` | `1.24 H` | `262 px` |
| **Head Silhouette** | Slightly flattened mochi-oval (fuller lower cheeks) | Same oval + tall hat (`+0.85 H`) | Slightly rounder cheeks | — |
| **Torso Height** | `1.12 H` | `1.08 H` | `0.98 H` | `240 px` |
| **Torso Width** | `0.76 H` (top) → `0.82 H` (lower belly) | `0.72 H` | `0.84 H` | `165–176 px` |
| **Torso Shape** | Rounded vertical capsule / bean (`rx = 38%`) | Slimmer tailored capsule | Plump bean capsule | — |
| **Upper-to-Ground Leg Length** | `1.10 H` | `1.75 H` (comedic long legs) | `0.82 H` | `236 px` |
| **Leg Hip Spacing** | `0.34 H` (`~42%` of torso width) | `0.34 H` | `0.36 H` | `73 px` |
| **Arm Length (Shoulder → Wrist)** | `0.92 H` | `0.95 H` | `0.82 H` | `198 px` |
| **Total Character Height (no hat)** | **`3.22 H`** (`~1.75m` in 3D world) | **`3.83 H`** (`~2.08m` + hat) | **`2.80 H`** (`~1.52m`) | `~690 px` (`36%` of frame height) |

### 3.2 Exact Line Weights, Ink Colors & 2D Cel-Rim Shading

- **Primary Ink / Limb Color:** Warm Charcoal-Espresso `#1A1413` (never flat `#000000` except in silhouette; reads softer and richer against 3D PBR lighting).
- **Weighted Calligraphic Head Outline:**
  - Upper crown & temples: `0.042 H` (`~9 px` at `H = 215px`).
  - Lower jaw & chin arc: `0.080 H` (`~17 px` at `H = 215px`) — draw the outer head contour slightly offset downward by `+0.02 H` with thicker stroke weight to create the signature **heavy inked chin shadow**.
- **Torso Outline:** `0.045 H` (`~10 px` at `H = 215px`), round joins and caps.
- **Stick Arms & Stick Legs:**
  - Pure `#1A1413` smooth quadratic/cubic Bezier strokes (`lineCap = 'round'`, `lineJoin = 'round'`), thickness **`0.060 H` (`~13 px`)**.
  - **Hands:** Solid `#1A1413` circular ball/mitten nubs at wrist endpoints, diameter **`0.135 H` (`~29 px`, `2.25×` arm stroke width)**. When holding props, the prop layer sits between the torso and the circular black hand nub.
  - **Feet:** Short rounded L-bend foot kick-outs at the bottom of each leg, length **`0.095 H` (`~20 px`)**, angled outward `±15°` flat along the floor line.
- **Mandatory 2D Inner Rim Shading (Crucial for 1:1 Look!):**
  - **Face Fill:** Base `#FEFEFE` with a crescent inner shadow band (`width: 0.075 H`, soft blur `0.03 H`) hugging the **bottom and lower-side perimeter** just inside the dark head outline:
    - Cool / daylight scenes: `#D5CFE0` → `#C6BED4` (subtle cool lavender-grey cel shadow).
    - Warm / torchlit scenes: `#E3D9CF` → `#CFC1B4`.
  - **Clothing Capsule Fill:** Base flat color + darker right/bottom crescent rim band (`-18%` lightness, `+8%` saturation) + thin crisp left-edge vertical highlight band (`+18%` lightness, width `0.04 H`, inset `0.03 H` from left outline).

### 3.3 Facial Expression & Multi-Angle Turnaround System

Draw characters procedurally on a high-resolution `512x1024` (or `1024x1536` for close-ups) offscreen HTML5 `<canvas>` (`CanvasTexture` with `SRGBColorSpace`):

1. **Multi-Angle Views (`viewAngle` state):**
   - `front` (`0°` to `±20°`): Symmetrical face, centered collar/buttons/tie.
   - `threeQuarter` (`±20°` to `±65°`): Shift facial features, collar, buttons, and hairline horizontally by `±0.16 H` across the oval head/capsule; far-side arm attaches behind the torso silhouette (`renderOrder` / painter's order behind torso), near-side arm draws over torso.
   - `profile` (`±65°` to `±115°`, e.g. seated drivers in `04`, tree observer in `07`): Eyes & mouth hugging the leading edge of the head oval (`+0.28 H`), bent seated stick legs on pedals/seat.
   - `back` (`115°` to `180°`, e.g. dynamite throw in `06`, diving into hole in `02`): Full back-of-hair cap covering upper `55%` of head oval, no facial features, back coat seam/collar detail.
2. **Core Expression Presets:**
   - `smug_default`: Thick floating curved eyebrows (`0.035 H` stroke), horizontal flat upper eyelid bar over dark half-disk pupils, slight wry grin with teeth grid or small curved smirk.
   - `happy_laugh`: Arched closed crescent eyes (`^ ^`), raised eyebrows, open dark mouth `#2A1215` with tongue arc `#B84A4E` or white upper teeth bar.
   - `shock_panic`: Wide circular white eyes (`radius 0.11 H`, `#1A1413` `4px` ring) with tiny pinprick center pupils (`radius 0.022 H`), high arched eyebrows, open oval `O` mouth or clenched vertical-grid teeth (`4×2` tooth grid inside rounded rectangle), plus floating cyan sweat-drop (`#7CE8FF` fill, `#1A1413` outline) at temple.
   - `skeptical_deadpan`: One flat brow, one raised brow, half-lidded eyes shifted left/right (eye-roll), flat horizontal line mouth (`—`).
   - `furious_anime_cutin` (used once at peak comedic rage/focus, refs `03` @ `30s`, `07` @ `42s`): Furrowed V-brows, glowing emissive red (`#FF2A1A`) or cyan (`#55FFFF`) eyes with 4-point star flare and crackling 2D lightning bolts around head.

### 3.4 Animation Framerate & Motion Cadence (Measured at `0.033s` / 30 FPS)

Forensic inspection of the 18-frame `30fps_cadence` strips proves a **Hybrid 30 FPS Transform + Stepped Expression System**:
- **Continuous 30 FPS (`every frame = 33.3ms`):**
  - 3D camera movement (dolly, truck, crane, orbit).
  - Whole-character 3D position (`x, y, z`), walk-cycle bob (`abs(sin(t * 9.0)) * 0.06m`), and **squash-and-stretch** on impacts/actions (`scale.set(1 + s, 1 - s, 1)` where `s = 0.08 * exp(-6 * dt) * cos(18 * dt)`).
  - Bezier stick-arm & stick-leg IK endpoints (hands smoothly reach, point, stuff cash, steer wheels, and recoil at full 30 FPS with `easeOutBack` overshoot on fast gestures!).
  - Subtle idle breathing when standing still (`torsoScaleY = 1 + 0.015 * sin(t * 3.2)`, slight arm sway).
- **Stepped / Snappy Holds (`on 2s–4s`, `67ms–133ms` instant swaps, zero morph-blending):**
  - **Eye blinks:** Hold closed horizontal line (`— —`) for exactly **`2` or `3` frames (`67–100ms`)** every `2.2–3.8s` or right on a head turn.
  - **Facial expression & mouth viseme swaps:** Instant single-frame sprite/canvas state switch synced to dialogue syllable bursts (`closed` → `small_open` → `wide_grin` → `teeth_clench`), held `3–5` frames per syllable.
  - **2D Comic Accents:** Sweat drops, `?!` marks, motion smear arcs (white crescent arc on axe/toilet-paper/slap for `3` frames), and cup-noodle steam wisps.

### 3.5 Exact Three.js 3D Spatial Integration & Shadow-Casting Recipe

**CRITICAL:** Stickmen are **NOT** 2D post-processing overlays and **NOT** `THREE.Sprite` (which always rotates fully spherical and cannot cast accurate grounded perspective shadows or sit inside tilted vehicles). Each stickman is an **upright `THREE.Mesh` (`PlaneGeometry`) grounded at `y = 0` (foot-tip pivot) inside the 3D scene**:

```javascript
function createStickmanMesh(canvas) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;

  // 1.1m wide x 2.2m tall plane; translate geometry up by +1.1m so local (0,0,0) = exact foot contact on 3D floor
  const width = 1.15, height = 2.30;
  const geometry = new THREE.PlaneGeometry(width, height);
  geometry.translate(0, height / 2, 0);

  // Use MeshStandardMaterial with high roughness & subtle emissive self-fill so the white face stays crisp
  // while still reacting naturally to scene lighting color (warm torchlight vs cool night cabin) and receiving 3D shadows!
  const material = new THREE.MeshStandardMaterial({
    map: texture,
    alphaTest: 0.5,          // Hard alpha cutout: writes cleanly to 3D depth buffer!
    transparent: false,      // Keep false with alphaTest so depth sorting with 3D car doors/holes/props is 100% glitch-free
    roughness: 0.92,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  // MANDATORY: Custom alpha-tested depth material so thin stick legs & capsule body cast exact 3D shadows!
  mesh.customDepthMaterial = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: texture,
    alphaTest: 0.5,
  });

  return { mesh, texture };
}

// Per-frame Cylindrical Y-Axis Billboarding (keeps feet planted on 3D floor while facing camera horizontally):
function orientStickmanToCamera(stickmanMesh, camera, maxPitchRad = 0.22) {
  const dx = camera.position.x - stickmanMesh.position.x;
  const dz = camera.position.z - stickmanMesh.position.z;
  stickmanMesh.rotation.set(0, Math.atan2(dx, dz), 0);
  // Note: For overhead / steep high-angle shots (>35° pitch), tilt X slightly toward camera (clamped to maxPitchRad)
  // so the character never foreshortens into a paper-thin sliver.
}
```

---

## 4. Camera & Shot-Director Rules (9:16 Vertical Directing)

Follow `shot-director` principles: **every camera move is sealed (explicit start frame, end frame, speed, and fixed anchor); frame 0 is always a composed poster shot, never black.**

### 4.1 Lens / FOV Buckets (`THREE.PerspectiveCamera` vertical FOV)
Remember Three.js `PerspectiveCamera.fov` is **vertical FOV**—on a tall `9:16` frame, vertical FOV must be wider than on `16:9` to preserve horizontal breathing room:
- **Standard Narrative Medium / Two-Shot:** `fov = 52°–58°` (equivalent to ~32–35mm horizontal feel on 9:16).
- **Tight Interior / Vehicle Cockpit / Dashcam / High-Energy Action:** `fov = 64°–74°` (creates strong depth parallax in cramped prison cells, spaceships, mines, and car cabins).
- **Cutaway Diagram / Side-Truck / Compression Telephoto:** `fov = 34°–42°` (keeps underground ant-farm tunnels and architectural cross-sections clean and orthographic-leaning).

### 4.2 Camera Movement Vocabulary & Speeds
- **70%–79% of frames have active camera motion**, moving at a controlled median speed of **`4%–8%` of frame width per second** (`easeInOutCubic` or `easeOutQuad`, never robotic linear drift when starting/stopping within a shot).
- **Top 6 Signature Moves Used Across All 7 References:**
  1. **Slow Dolly Push-In (`1.0m → 0.72m` distance over `2.5–4.0s`):** Tightens tension on a character reaction, console readout, or suspect clue (`01`, `02`, `06`).
  2. **Vertical Pedestal / Crane Reveal (9:16 Power Move!):** Camera rises or descends vertically (`Δy = 2m → -4m`) from above ground down through sliced earth into an underground tunnel/bunker (`02` @ `29s`, `07` @ `28s` & `54s`), or cranes up from a stickman to reveal an approaching army/blimp (`05`, `07`).
  3. **Projectile / Spark Follow-Track (Macro Action Insert):** Camera locks rigidly `0.4m` behind a flying bullet/gold-shot (`06` @ `2s`, `07` @ `43.6s`) or tracks along a burning fuse rope (`05` @ `52s`) at high speed while the 3D tunnel/battlefield blurs past.
  4. **Vehicle / Interior Rigid Mount:** Camera mounted inside the 3D car dashboard/passenger seat (`03` @ `26s`, `04` @ `0s`, `6s`, `52s`)—the vehicle cabin & stickman stay locked in frame while the 3D highway, trees, and oncoming cars rush past outside the windshield.
  5. **Lateral Cutaway Truck:** Camera slides horizontally parallel to a sliced 3D cross-section (`02` @ `4s` prison-to-bank tunnel).
  6. **Locked Static Comedy Deadpan Shot (`20%–30%` of shots):** Zero camera movement when a punchline lands (e.g., cellmate eating cup noodles staring silently in `02`, tow-truck guy watching from a lawn chair in `03`, quiet driver pointing calmly at his dashcam in `04`). *Stillness makes the comedic reaction land.*

### 4.3 Cut Rhythm & Transition Matrix
- **Shot Count per ~60s Short:** `12–22` distinct shots (`average shot length: 2.8s–4.6s`, `median: 2.1s–3.8s`; rapid action/montage bursts drop to `0.8s–1.4s`).
- **Transitions:**
  - **Hard Cuts (`~75%`):** Default cut between angles, landed precisely on a spoken plosive, punchline word, or foley impact.
  - **Short Cross-Dissolves (`~18%`, `8–15 frames = 0.27s–0.50s`):** Used **exclusively** to signal passage of time (*"That night..."*, *"The next morning..."*, *"The next week..."*) or montage ellipsis (`01` @ `14s`, `04` @ `50s`, `05` @ `6s`).
  - **Whip-Zoom / Object Wipe (`~7%`, `6–12 frames`):** Fast dolly-through-window/porthole/pipe into the next space (`01` @ `40s` down the waste hose into space; `04` passing car foreground wipe).

---

## 5. Scriptwriting, Pacing & Burned-In Caption Blueprint

### 5.1 The 5-Act 60-Second Storytelling Formula

Every single reference script follows this exact **curiosity-gap + escalating absurdity + mechanical twist** structure (`185–215 words` total, `185–205 WPM`, `11–16 words` per sentence):

| Act | Time Window | Story Job | Exact Formula & Reference Examples |
| :--- | :---: | :--- | :--- |
| **1. Paradox Hook** | `0.0s – 3.5s` (`10–14 words`) | Open mid-action on Frame 0 with a concrete physical act that violates common sense. **Zero throat-clearing.** | • *"If you flush the toilet on a spaceship, you'll never make it back to Earth."* (`01`)<br>• *"He dug a tunnel under his prison cell, yet it didn't lead out to freedom."* (`02`)<br>• *"He loaded the shotgun with gold and fired it into the walls of the mine."* (`06`) |
| **2. The Rule & Stakes** | `3.5s – 16.0s` | Bridge immediately with **`"You see,"`** or **`"But why?"`** to establish the constraint/danger. | Explain the world rule in plain 5th-grade concrete nouns (no abstract jargon yet). Include 1 dry character reaction or skeptic quip (*"Are we fighting them, or grating cheese?"*). |
| **3. Escalation & Gags** | `16.0s – 38.0s` | The protagonist doubles down; things spiral or look completely doomed/baffling. | Time jumps (*"That night,"*, *"The next week,"*, *"Eventually,"*). Add **acted 1-line character dialogue** (*"Clean," says the guard*, *"Yeah, I've got a really weak neck"*). |
| **4. The Ultimate Test** | `38.0s – 48.0s` | Suspense peak—guards raid the cell, army charges shoulder-to-shoulder, sniper fires 20 rounds into the tree. | Shorten shot durations (`1.0s–2.2s`). Hold half a beat before the reveal. |
| **5. Mechanism Reveal & Button** | `48.0s – 62.0s` | **`"You see..."` / `"Well, it's called..."`** — show the 3D cutaway/physics reveal and end on an ironic punchline button. | Show *how* it physically works (3D exploded steel tree, ice crystals mimicking stars, lunchbox cash split, dashcam footage, 10ft gold vein). Hard-stop right on the final punchline word (`0.2s` tail). |

### 5.2 Burned-In Caption / Subtitle Specification (`1080x1920` Exact Pixels)

Measured directly from native `1080x1920` frames (`./contact-sheets/00_CAPTION_TYPOGRAPHY_1080P.jpg`):

```yaml
captions:
  enabled: true
  words_per_chunk: [1, 3]          # Strictly 1 to 3 words at a time (e.g. "He cut", "You see,", "into the rock.", "armored steel")
  chunk_duration_sec: [0.18, 0.65] # Tight word-level sync to voiceover onset; zero lingering during pauses
  casing: "sentence_case"          # Natural capitalization + punctuation ("You see,", "It's a", "toilet.", "Earth.") — NEVER all-caps shouting
  position_x_px: 540               # Dead-center horizontally (textAlign: "center")
  position_y_center_px: 1351       # 70.36% from top (569px above bottom edge) — rock-solid fixed Y baseline
  max_lines: 1                     # Single line 98% of the time (max width <= 860px)
  font_family: "'Archivo Black', 'Inter', 'Arial Black', sans-serif"
  font_weight: 900
  font_size_px: 66                 # Yields exact 52px white glyph cap/x-height on 1080x1920
  letter_spacing_px: -1.5          # Tight heavy grotesque tracking (-0.025em)
  fill_color: "#FFFFFF"
  stroke_color: "#000000"
  stroke_width_px: 16              # Centered Canvas2D stroke -> 8px solid black outer border (lineJoin: "round", miterLimit: 2)
  drop_shadow:
    color: "rgba(0, 0, 0, 0.65)"
    offset_x_px: 0
    offset_y_px: 6
    blur_px: 14
  entrance_animation: "hard_cut"   # Crisp instant word-chunk replacement (optional 2-frame 1.06 -> 1.00 micro-pop on punchwords only)
```

---

## 6. Audio Architecture & FFmpeg Mastering Specification

### 6.1 Three-Stem Audio Mix Hierarchy
1. **Voiceover Stem (`vocals`):**
   - **Tone & Delivery:** Energetic, wry, conversational North American storyteller voice—fast, crisp diction (`185–205 WPM`), amused disbelief on absurd beats, authoritative clarity on `"You see..."` reveals.
   - **Silence Trimming:** Strip dead air between sentences down to **`0.12s–0.22s`** (`0.35s` max only right before the Act 5 twist). Voice active across `57%–72%` of total video frames.
   - **Diegetic Character Dialogue Filter:** When a voice comes over a spaceship radio, phone call, or megaphone (`01` *"You're drifting off course!"*, `04` *"Sir, this is your fifth neck injury"*), apply a bandpass filter (`highpass=f=380, lowpass=f=3100, acrusher=bits=12:mix=0.25`) bracketed by a `40ms` radio squelch click.
2. **Background Music Stem (`music`):**
   - **Mood & Instrumentation:** Light, curious, mischievous minor-key underscore—pizzicato strings, celesta, marimba, electric piano arpeggios, or subtle ticking percussion over a warm low pad (`96–112 BPM`). Never bombastic epic trailer brass, never distracting vocal lyrics.
   - **Mix Level:** Mixed low and steady at **`-17 dB` to `-20 dB` below Voiceover** (`~ -24 to -27 LUFS` stem loudness) as one continuous bed across cuts, stopping or resolving cleanly on the final frame.
3. **Sound Effects & Foley Stem (`sfx`):**
   - **Density:** **`30–40` discrete SFX events per 60s Short** (`~1 SFX every 1.5s–2.0s`).
   - **Mandatory Frame-0 Hook Foley (`t = 0.00s–0.40s`):** Every Short must fire an immediate tactile physical sound in the first half-second (toilet flush swoosh, shovel clink, tire screech + crash thud, wood drill ratchet, shotgun cock + blast, handsaw rasp).
   - **Layering:** Literal cartoon-crisp foley on every character interaction (footsteps, cloth rustle, button click, slap smack, cash rustle, fuse sizzle, crystalline chimes, wood splinters), mixed at **`-6 dB` to `-12 dB` relative to Voiceover** (loud impacts like gunshots/crashes briefly peak at `-3 dBFS` in `0.15s` breath gaps between words so they never mask speech intelligibility).

### 6.2 Final FFmpeg Stitching & `-14.0 LUFS` Mastering Command

All 7 reference videos are mastered to **exactly `-14.0 LUFS` (`±0.1 LU`)**, stereo `44100 Hz` AAC + `30 fps` H.264 `yuv420p`. Use this exact command to stitch Playwright-rendered `1080x1920` PNG frames (`frame_%05d.png`) with the mixed audio (`mix_raw.wav`):

```powershell
ffmpeg -y `
  -framerate 30 -i "./output/frames/frame_%05d.png" `
  -i "./output/audio/mix_raw.wav" `
  -filter_complex "[1:a]loudnorm=I=-14.0:TP=-1.5:LRA=9.0,aresample=44100[aout]" `
  -map 0:v:0 -map "[aout]" `
  -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p -r 30 `
  -c:a aac -b:a 192k -ac 2 `
  -shortest -movflags +faststart `
  "./output/final_short_1080x1920.mp4"
```

---

## 7. Pre-Render Checklist for Autonomous Agents

Before rendering a new Short in this workspace, verify every box:
- [ ] **Resolution & Clock:** `1080x1920` (`9:16`), deterministic `dt = 1/30` stepped render loop (never `requestAnimationFrame` wall-clock timing during frame capture).
- [ ] **Frame-0 Poster Rule:** Frame `00000` opens mid-action on a brightly lit, clearly composed 3D + 2D character shot with an immediate foley sound—never a fade from black.
- [ ] **Stickman 1:1 Fidelity:** `#1A1413` warm charcoal ink, `1.22:1` oval white head with heavy chin stroke (`0.08 H`) + soft inner lower-rim cel shadow (`#D5CFE0` / `#E3D9CF`), clothed rounded capsule torso (`1.12 H`), Bezier stick limbs (`0.06 H`), circular ball hands (`0.135 H`), L-stub feet (`0.095 H`).
- [ ] **3D Depth & Shadows:** Stickmen use `PlaneGeometry` grounded at `y = 0` with `alphaTest: 0.5` AND `customDepthMaterial` (`RGBADepthPacking`, `alphaTest: 0.5`) so they cast sharp `PCFSoftShadowMap` leg/body shadows onto 3D floors and occlude properly behind 3D props/vehicles.
- [ ] **Hybrid Cadence:** Smooth 30 FPS camera + character transforms/Bezier IK + squash-and-stretch paired with stepped `2–4` frame holds on blinks and mouth/expression swaps.
- [ ] **3D Visual Diagram Beat:** Includes at least one physical 3D cutaway (ant-farm earth slice) or exploded-view mechanical reveal during the *"You see..."* explanation, plus `1–3` dry-humor readable micro-text background props.
- [ ] **Captions:** `1–3` words per burst, sentence case with punctuation, `Archivo Black` / `Inter 900` `66px` (`52px` cap/x-height), locked at `X = 540px, Y = 1351px`, `#FFFFFF` fill + `16px` `#000000` round-join stroke + `6px/14px` drop shadow.
- [ ] **Audio Master:** `185–205 WPM` trimmed voiceover, low curious minor-key underscore (`-18 dB` under VO), `30–40` crisp foley hits, mastered via `loudnorm=I=-14.0:TP=-1.5`.

---

## Photorealistic 3D Pipeline (Blender-like Three.js)

> **LOCKED ENGINE SPECIFICATION:** All episodes rendered through `./engine/` MUST enforce these four photorealistic Three.js rendering standards while keeping the 2D hand-inked stickman characters razor-sharp, high-contrast, and cleanly grounded in 3D space. Lightweight models generate episode JSON files in `./episodes/` only and must never bypass or alter these core engine rules.

### 1. CC0 `.glb` Assets (No Crude Primitives)
- Replace boxy primitive hero props (bed, bedside lamp, nightstand, alarm clock, outdoor cafe table & chairs, park bench, street lamps, trees, planters, street props, archive consoles) with genuine royalty-free **CC0 `.glb` models** sourced from **Poly Haven** (`https://api.polyhaven.com`) or equivalent CC0 repositories.
- Pack/cache all downloaded `.glb` files locally in `./assets/models/` (`bed.glb`, `nightstand.glb`, `lamp.glb`, `clock.glb`, `cafe_table_set.glb`, `park_bench.glb`, `street_lamp.glb`, `tree.glb`, `planter_box.glb`, `fire_hydrant.glb`, `console_desk.glb`, `console_panel.glb`).
- Cached assets are **never re-downloaded** once present on disk. Every loaded model enables `castShadow = true` and `receiveShadow = true` across all child meshes and is normalized to real-world metric dimensions (`meters`) with ground contact aligned to `y = 0`.
- `assetLoader.js` provides graceful procedural fallbacks only if a specific network download fails so renders never crash offline.

### 2. PBR Textures & HDRI Lighting
- Download and cache free CC0 `.hdr` environment maps in `./assets/hdri/`:
  - `indoor_warm.hdr` (warm interior practical bounce)
  - `indoor_night.hdr` (moonlit cool night ambience)
  - `outdoor_day.hdr` (clear sunny outdoor daylight/cafe IBL)
- Download and cache CC0 PBR texture sets (`diff` albedo in `THREE.SRGBColorSpace`, `rough` roughness and `nor` OpenGL normal maps in `THREE.NoColorSpace`) in `./assets/textures/`:
  - `wood_floor/` (bedroom flooring)
  - `plaster_wall/` (architectural room walls)
  - `fabric/` (bedding/duvet/rug/upholstery)
  - `asphalt/` and `sidewalk/` (road and cafe pavement)
- Load HDRIs via `RGBELoader` (Three.js `r186`) + `PMREMGenerator.fromEquirectangular(...)` and bind prefiltered cubemaps to `scene.environment` with calibrated `scene.environmentIntensity`.
- Apply full PBR maps (`map`, `roughnessMap`, `normalMap`) via `THREE.MeshStandardMaterial` with max anisotropy enabled on architectural surfaces.

### 3. Cinematic Tone Mapping & Soft Shadows
- Configure `THREE.WebGLRenderer` with:
  - `toneMapping = THREE.ACESFilmicToneMapping`
  - Calibrated `toneMappingExposure` (`1.04`–`1.12` per biome mood; never clipping stickman `#FEFEFE` faces)
  - `outputColorSpace = THREE.SRGBColorSpace`
  - `shadowMap.enabled = true`
  - `shadowMap.type = THREE.PCFSoftShadowMap`
- Calibrate physical light intensities and falloff (`decay: 2`, tight shadow frustums, `2048x2048` key shadow maps, `shadow.bias = -0.0004`, `shadow.normalBias = 0.015`, practical lamp `PointLight` + volumetric moonlight shaft + HDRI IBL fill).

### 4. Post-Processing Stack (Configurable)
- Route final rendering through `EffectComposer` (HalfFloat HDR render target) with the following ordered pass chain:
  1. `RenderPass` — linear HDR scene render.
  2. `GTAOPass` (Ground-Truth Ambient Occlusion, `OUTPUT.Default`) — realistic contact shadows in room corners and where furniture/props meet the floor. Exclude 2D stickman cutout planes from the AO normal/depth override so rectangular borders never halo.
  3. `UnrealBloomPass` — subtle selective glow (`threshold: 0.90`, `strength: 0.24`, `radius: 0.28`) triggering on practical bedside lamps, LED alarm clock digits, moonlight window highlights, and Brain Archive monitors without blooming stickman faces.
  4. `BokehPass` — subtle Depth of Field dynamically focused on the active 2D stickman anchor slot depth plane (`focus = camera.position.distanceTo(activeAnchorPos)`, `aperture: 0.00018`, `maxblur: 0.0038`) so distant 3D backdrops receive gentle camera blur while 2D stickmen stay razor-sharp.
  5. Subtle Edge Vignette (`ShaderPass(VignetteShader)`) — calibrated darker in night/bedroom shots (`darkness: 0.26`) and near-neutral in bright daytime cafe shots (`darkness: 0.10`).
  6. `OutputPass` — single ACES Filmic tone-mapping & sRGB output transform.
- **2D-on-3D Contrast Lock:** Stickman characters use crisp `#1A1413` warm charcoal ink, `alphaTest: 0.48`, grounded `customDepthMaterial` shadow casting, and calibrated self-fill (`emissiveIntensity: 0.18–0.36`) so 2D cartoon line art pops cleanly against photorealistic 3D PBR lighting and shadows.
- **Configurable Quality Tiers (`renderQuality: "draft" | "high"`):**
  - `"draft"`: Fast preview mode — bypasses heavy `GTAOPass` and `BokehPass` while retaining ACES Filmic tone mapping, PBR/HDRI lighting, soft shadows, and subtle bloom/vignette.
  - `"high"`: Production render mode — enables the full photorealistic stack (`GTAOPass` + `UnrealBloomPass` + `BokehPass` + Vignette + `OutputPass`).
