import * as THREE from 'three';
import { createPhotorealRenderer, RENDER_WIDTH, RENDER_HEIGHT } from './renderer.js';
import { AssetLoader } from './assetLoader.js';
import { StickmanRig } from './stickmanRig.js';
import { createEnvironmentByName } from './environments/index.js';
import { applyCameraPreset } from './cameraPresets.js';

/**
 * Data-Driven Photorealistic Stage Runtime
 * Reads an episode JSON via ?episode=episodes/<file>.json (default: episodes/ep01_demo.json),
 * loads only the referenced 3D environments + cached CC0 assets, and exposes deterministic:
 *   window.renderAtTime(t)
 *   window.renderFrame(frameIdx)
 *   window.__ENGINE_READY__ = true
 *   window.__ENGINE_REPORT__ = { assets, episodeId, renderQuality, totalFrames }
 */

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const easeOutCubic = (x) => 1 - Math.pow(1 - clamp01(x), 3);
const easeInOutCubic = (x) => {
  const u = clamp01(x);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
};
const easeOutBack = (x) => {
  const u = clamp01(x);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
};

async function bootStage() {
  const params = new URLSearchParams(window.location.search);
  const episodePath = params.get('episode') || 'episodes/ep01_demo.json';
  const qualityOverride = params.get('quality');

  const epResp = await fetch('/' + episodePath.replace(/^\/+/, ''));
  if (!epResp.ok) {
    throw new Error(`Failed to fetch episode JSON at /${episodePath} (HTTP ${epResp.status})`);
  }
  const episode = await epResp.json();

  const FPS = episode.fps || 30;
  const renderQuality = qualityOverride || episode.renderQuality || 'high';

  const webglCanvas = document.getElementById('webgl-canvas');
  const dissolveCanvas = document.getElementById('dissolve-canvas');
  const dissolveCtx = dissolveCanvas.getContext('2d');
  const hudCanvas = document.getElementById('hud-canvas');
  const hudCtx = hudCanvas.getContext('2d');

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, RENDER_WIDTH / RENDER_HEIGHT, 0.1, 120);

  const rendererApi = createPhotorealRenderer({
    canvas: webglCanvas,
    scene,
    camera,
    width: RENDER_WIDTH,
    height: RENDER_HEIGHT,
    renderQuality,
  });

  const assetLoader = new AssetLoader(rendererApi.renderer);

  // Build only the environments used in this episode
  const usedEnvNames = [...new Set(episode.shots.map((s) => s.environment))];
  const environments = {};
  for (const envName of usedEnvNames) {
    const envObj = await createEnvironmentByName(envName, assetLoader);
    envObj.group.visible = false;
    scene.add(envObj.group);
    environments[envName] = envObj;
  }

  // Instantiate all named characters declared in episode.characters
  const characterLayer = new THREE.Group();
  characterLayer.name = 'characters';
  scene.add(characterLayer);

  const rigs = {};
  for (const [charId, charDef] of Object.entries(episode.characters || {})) {
    const rig = new StickmanRig({ id: charId, ...charDef });
    rig.mesh.visible = false;
    characterLayer.add(rig.mesh);
    rigs[charId] = rig;
  }

  function isSpeakingAt(t) {
    for (const w of episode.words || []) {
      if (t >= w.start && t <= w.end) {
        const frame = Math.floor(t * FPS);
        return Math.floor(frame / 3) % 2 === 0;
      }
    }
    return false;
  }

  /**
   * Evaluate a single shot at global time t (seconds)
   */
  function evaluateShot(shot, t) {
    const env = environments[shot.environment];
    for (const [name, eObj] of Object.entries(environments)) {
      eObj.group.visible = name === shot.environment;
    }
    for (const rig of Object.values(rigs)) {
      rig.mesh.visible = false;
    }

    const shotDur = Math.max(0.001, shot.endSec - shot.startSec);
    const localT = Math.max(0, t - shot.startSec);
    const shotProgress = clamp01(localT / shotDur);
    const frame = Math.floor(t * FPS);

    // 1. Apply camera preset + universal modifiers (handheld, rollDeg, shake)
    const focusPoint = applyCameraPreset(camera, shot.camera || {}, env.anchors, shotProgress, {
      t,
      localT,
      shotDuration: shotDur,
      shotStartSec: shot.startSec,
    });
    rendererApi.setFocusOnWorldPoint(focusPoint);

    // 2. Compute dynamic environment prop state (lamp toggle, pull chain, brain pod, etc.)
    const props = { ...(shot.props || {}) };
    if (props.lampOffAtSec !== undefined) {
      props.lampOn = t < props.lampOffAtSec;
      const offT = props.lampOffAtSec;
      props.pullChainTug = t >= offT - 0.10 && t <= offT + 0.08
        ? Math.sin(((t - (offT - 0.10)) / 0.18) * Math.PI)
        : 0;
      props.pullChainSwing = t >= offT
        ? Math.sin((t - offT) * 14) * Math.exp(-(t - offT) * 3.5) * 0.25
        : 0;
    }

    if (props.brainPod) {
      const bp = props.brainPod;
      const appearAt = bp.appearAtSec ?? (shot.startSec + 0.16);
      const dtAppear = t - appearAt;
      const podScale = dtAppear >= 0 ? easeOutBack(dtAppear / 0.38) * (bp.scale ?? 0.92) : 0.0001;
      const btnTime = bp.buttonPressAtSec ?? (appearAt + 0.70);
      const btnHit = t >= btnTime;
      const slamProg = t >= btnTime - 0.20 && t < btnTime
        ? clamp01((t - (btnTime - 0.20)) / 0.20)
        : (btnHit ? 1.0 : 0);

      props.brainPodVisible = dtAppear >= -0.04;
      props.thoughtTrailVisible = dtAppear >= -0.04;
      props.brainPodScale = podScale;
      props.brainButtonPressed = btnHit;
      props.brainHeader = bp.header;
      props.brainIdleTitle = bp.idleTitle;
      props.brainTriggeredTitle = bp.triggeredTitle;
      props.brainSubtitle = bp.subtitle;
      props.brainFooter = bp.footer;
      props.brainOperatorState = {
        pose: 'button_slam',
        expression: 'smug',
        t: localT,
        mouth: isSpeakingAt(t) ? 'talk_open' : 'smirk',
        blink: frame >= 118 && frame <= 119,
        faceTurn: 0.24,
        poseParams: {
          slam: slamProg,
          smear: t >= btnTime - 0.08 && t <= btnTime + 0.02,
        },
      };
    }

    if (props.buttonPressAtSec !== undefined) {
      props.buttonPressed = t >= props.buttonPressAtSec;
    }

    env.applyMood(scene, rendererApi, props, t, camera);
    env.update(t);

    // 3. Evaluate cast characters anchored to collision-free environment slots
    for (const member of shot.cast || []) {
      const rig = rigs[member.character];
      if (!rig) continue;
      rig.mesh.visible = true;

      const baseAnchor = env.anchors[member.slot] || env.anchors.slot_center || { x: 0, y: 0, z: 0 };
      let posX = baseAnchor.x + (member.offset?.x ?? 0);
      let posY = baseAnchor.y + (member.offset?.y ?? 0);
      let posZ = baseAnchor.z + (member.offset?.z ?? 0);
      let scaleX = 1.0;
      let scaleY = 1.0;

      let pose = member.pose || 'idle';
      let expression = member.expression || 'neutral';
      let mouth = member.mouth;
      let faceTurn = member.faceTurn ?? 0;
      let pupilShiftX = member.pupilShiftX ?? 0;
      let pupilShiftY = member.pupilShiftY ?? 0;
      let sweatDrop = member.sweatDrop;
      let sweatDropOffsetY = member.sweatDropOffsetY ?? 0;
      let blush = member.blush;
      let rimTint = member.rimTint;
      const poseParams = { ...(member.poseParams || {}) };

      // Dynamic rim tint adaptation for bedroom lamp on/off
      if (shot.environment === 'bedroom' && !rimTint) {
        rimTint = props.lampOn ? '#DFD4C8' : '#C8C2DC';
      }

      // Process declarative timed actions on this character
      for (const act of member.actions || []) {
        if (act.type === 'reach_lamp') {
          let reach = 0;
          if (t >= act.startSec && t < act.peakSec) {
            reach = easeInOutCubic((t - act.startSec) / Math.max(0.05, act.peakSec - act.startSec));
          } else if (t >= act.peakSec) {
            reach = 1 - easeOutCubic((t - act.peakSec) / Math.max(0.05, act.endSec - act.peakSec));
          }
          if (reach > 0.001) {
            pose = 'reach_lamp';
            poseParams.reach = reach;
            poseParams.tug = props.pullChainTug || 0;
            faceTurn = reach * 0.22;
          }
          if (t >= act.peakSec) {
            poseParams.headSinkY = easeOutCubic((t - act.peakSec) / 0.38) * 0.08;
          }
        } else if (act.type === 'jolt') {
          if (t >= act.atSec) {
            const dt = t - act.atSec;
            const s = (act.strength ?? 0.085) * Math.exp(-6.5 * dt) * Math.cos(20 * dt);
            scaleX = 1 - s;
            scaleY = 1 + s;
          }
        } else if (act.type === 'glance') {
          if (t >= act.startSec && (act.resetAtSec === undefined || t < act.resetAtSec)) {
            const g = easeOutCubic((t - act.startSec) / Math.max(0.05, act.durationSec ?? 0.3));
            pupilShiftX = (act.pupilShiftX ?? 0) * g;
            pupilShiftY = (act.pupilShiftY ?? 0) * g;
          } else if (act.resetAtSec !== undefined && t >= act.resetAtSec) {
            pupilShiftX = 0;
            pupilShiftY = 0;
          }
        } else if (act.type === 'walk_to_slot') {
          const targetAnchor = env.anchors[act.toSlot];
          if (targetAnchor) {
            const walkU = t >= act.startSec
              ? easeInOutCubic((t - act.startSec) / Math.max(0.05, act.endSec - act.startSec))
              : 0;
            posX = THREE.MathUtils.lerp(posX, targetAnchor.x, walkU);
            posY = THREE.MathUtils.lerp(posY, targetAnchor.y, walkU);
            posZ = THREE.MathUtils.lerp(posZ, targetAnchor.z, walkU);

            if (act.faceTurnEnd !== undefined) {
              faceTurn = THREE.MathUtils.lerp(faceTurn, act.faceTurnEnd, walkU);
            }

            const isWalking = t >= act.startSec && t <= act.endSec;
            const lowerStart = act.lowerArmStartFrac ?? 0.45;
            const lowerU = clamp01((walkU - lowerStart) / Math.max(0.05, 1 - lowerStart));
            if (isWalking) {
              pose = 'walking';
              poseParams.walkAmp = 0.80;
              poseParams.waveWhileWalking = Boolean(act.waveWhileWalking);
              poseParams.lowerArm = lowerU;
            } else if (walkU >= 1.0 && act.waveWhileWalking) {
              pose = 'waving';
              poseParams.lowerArm = 1.0; // Arm cleanly lowered next to neighbor
            }
          }
        } else if (act.type === 'wave_droop') {
          if (t >= act.atSec) {
            const dt = t - act.atSec;
            const droop = easeOutCubic(dt / Math.max(0.1, act.durationSec ?? 0.85));
            pose = 'wave_droop';
            poseParams.droop = droop;
            if (act.expression) expression = act.expression;
            if (act.mouth) mouth = act.mouth;
            if (act.blush !== undefined) blush = act.blush;
            if (act.sweatDrop !== undefined) sweatDrop = act.sweatDrop;
            sweatDropOffsetY = clamp01(dt / 0.9);
            if (act.pupilShiftX !== undefined) pupilShiftX = act.pupilShiftX;
            if (act.jolt) {
              const s = 0.075 * Math.exp(-7 * dt) * Math.cos(22 * dt);
              scaleX = 1 + s;
              scaleY = 1 - s;
            }
          }
        } else if (act.type === 'sigh_slump') {
          const inhaleStart = act.inhaleStartSec ?? (act.sighStartSec - 0.16);
          const sighStart = act.sighStartSec;
          const inhale = t >= inhaleStart && t < sighStart
            ? Math.sin(((t - inhaleStart) / Math.max(0.05, sighStart - inhaleStart)) * Math.PI) * 0.035
            : 0;
          const sink = t >= sighStart
            ? easeInOutCubic((t - sighStart) / Math.max(0.1, act.durationSec ?? 0.56))
            : 0;

          posY += 0.06 + inhale - sink * 0.10;
          scaleX = 1 + sink * 0.04;
          scaleY = 1 - sink * 0.04 + inhale * 0.5;
          pose = 'sitting_slump';
          poseParams.sink = sink;
          sweatDrop = true;
          sweatDropOffsetY = 0.45 + sink * 0.35;

          if (t >= sighStart && t <= sighStart + 0.48) {
            mouth = 'small_o';
          }
          if (act.expressionAfterSec && t >= act.expressionAfterSec && act.expressionAfter) {
            expression = act.expressionAfter;
          }
        } else if (act.type === 'set_state') {
          const inWindow = t >= act.atSec && (act.untilSec === undefined || t <= act.untilSec);
          if (inWindow) {
            if (act.pose) pose = act.pose;
            if (act.poseParams) Object.assign(poseParams, act.poseParams);
            if (act.expression) expression = act.expression;
            if (act.mouth) mouth = act.mouth;
            if (act.sweatDrop !== undefined) sweatDrop = act.sweatDrop;
            if (act.blush !== undefined) blush = act.blush;
            if (act.faceTurn !== undefined) faceTurn = act.faceTurn;
            if (act.pupilShiftX !== undefined) pupilShiftX = act.pupilShiftX;
            if (act.pupilShiftY !== undefined) pupilShiftY = act.pupilShiftY;
          }
        }
      }

      if (sweatDrop && member.sweatSlideFromSec !== undefined && t >= member.sweatSlideFromSec) {
        sweatDropOffsetY = clamp01((t - member.sweatSlideFromSec) / 1.8);
      }

      const blink = Array.isArray(member.blinkAtFrames) && member.blinkAtFrames.includes(frame);

      rig.mesh.position.set(posX, posY, posZ);
      rig.mesh.scale.set(scaleX, scaleY, 1);
      rig.applyState({
        pose,
        expression,
        t: localT,
        poseParams,
        mouth,
        blink,
        faceTurn,
        pupilShiftX,
        pupilShiftY,
        sweatDrop,
        sweatDropOffsetY,
        blush,
        rimTint,
        emissiveIntensity: member.emissiveIntensity,
      });
      rig.orientToCamera(camera, member.maxPitch ?? 0.14);
    }
  }

  /**
   * Word-wrap caption text into at most 2 balanced lines (~18-22 chars per line)
   * and auto-scale font size so stroked text ALWAYS stays within 90px safe horizontal margins.
   */
  function layoutCaption(ctx, rawText, popScale) {
    const SAFE_MARGIN_X = 90;
    const BASE_FONT_SIZE = 66;
    const MIN_FONT_SIZE = 40;
    const MAX_CHARS_PER_LINE = 22;
    const text = String(rawText || '').trim().replace(/\s+/g, ' ');
    if (!text) return { lines: [], fontSize: BASE_FONT_SIZE, lineWidth: 16 };

    const maxPixelWidth = (RENDER_WIDTH - SAFE_MARGIN_X * 2) / Math.max(1.0, popScale) - 24;
    const setFont = (size) => {
      ctx.font = `900 ${size}px "Arial Black", "Inter", sans-serif`;
    };

    setFont(BASE_FONT_SIZE);
    const words = text.split(' ');
    let lines = [text];

    // Wrap to 2 balanced lines if text exceeds ~18-22 chars or exceeds safe pixel width
    if (words.length > 1 && (text.length > MAX_CHARS_PER_LINE || ctx.measureText(text).width > maxPixelWidth)) {
      let bestSplit = null;
      let bestScore = Infinity;
      for (let i = 1; i < words.length; i++) {
        const l1 = words.slice(0, i).join(' ');
        const l2 = words.slice(i).join(' ');
        const w1 = ctx.measureText(l1).width;
        const w2 = ctx.measureText(l2).width;
        const maxW = Math.max(w1, w2);
        const charOverflow = Math.max(0, l1.length - MAX_CHARS_PER_LINE) + Math.max(0, l2.length - MAX_CHARS_PER_LINE);
        const score = maxW + charOverflow * 18 + Math.abs(w1 - w2) * 0.12;
        if (score < bestScore) {
          bestScore = score;
          bestSplit = [l1, l2];
        }
      }
      if (bestSplit) lines = bestSplit;
    }

    // Auto-scale font size downward if any line still exceeds the 90px safe horizontal margin
    let fontSize = BASE_FONT_SIZE;
    while (fontSize > MIN_FONT_SIZE) {
      setFont(fontSize);
      const widest = Math.max(...lines.map((ln) => ctx.measureText(ln).width));
      if (widest <= maxPixelWidth) break;
      fontSize -= 2;
    }
    setFont(fontSize);
    const lineWidth = Math.max(10, Math.round(16 * (fontSize / BASE_FONT_SIZE)));
    return { lines, fontSize, lineWidth };
  }

  /**
   * Draw locked STYLE_GUIDE.md Section 5.2 burned-in captions onto 1080x1920 HUD canvas.
   */
  function drawCaptionsAt(t) {
    hudCtx.clearRect(0, 0, RENDER_WIDTH, RENDER_HEIGHT);

    let activeCap = null;
    for (const cap of episode.captions || []) {
      if (t >= cap.start && t < cap.end) {
        activeCap = cap;
        break;
      }
    }
    if (!activeCap) return;

    let scale = 1.0;
    const age = t - activeCap.start;
    if (activeCap.pop && age < 0.09) {
      scale = 1.0 + 0.075 * (1.0 - age / 0.09);
    }

    const { lines, fontSize, lineWidth } = layoutCaption(hudCtx, activeCap.text, scale);
    if (lines.length === 0) return;

    const lineHeight = Math.round(fontSize * 1.18);
    const startY = lines.length === 1 ? 0 : -((lines.length - 1) * lineHeight) * 0.5;

    hudCtx.save();
    hudCtx.translate(540, 1351);
    hudCtx.scale(scale, scale);

    hudCtx.font = `900 ${fontSize}px "Arial Black", "Inter", sans-serif`;
    hudCtx.textAlign = 'center';
    hudCtx.textBaseline = 'middle';
    hudCtx.lineJoin = 'round';
    hudCtx.lineCap = 'round';
    hudCtx.miterLimit = 2;

    hudCtx.save();
    hudCtx.shadowColor = 'rgba(0, 0, 0, 0.68)';
    hudCtx.shadowOffsetX = 0;
    hudCtx.shadowOffsetY = 6;
    hudCtx.shadowBlur = 14;
    hudCtx.strokeStyle = '#000000';
    hudCtx.lineWidth = lineWidth;
    lines.forEach((ln, idx) => {
      hudCtx.strokeText(ln, 0, startY + idx * lineHeight);
    });
    hudCtx.restore();

    hudCtx.strokeStyle = '#000000';
    hudCtx.lineWidth = lineWidth;
    lines.forEach((ln, idx) => {
      hudCtx.strokeText(ln, 0, startY + idx * lineHeight);
    });

    hudCtx.fillStyle = '#FFFFFF';
    lines.forEach((ln, idx) => {
      hudCtx.fillText(ln, 0, startY + idx * lineHeight);
    });

    hudCtx.restore();
  }

  function findShotIndexAt(t) {
    const shots = episode.shots;
    for (let i = 0; i < shots.length; i++) {
      if (t >= shots[i].startSec && t < shots[i].endSec) return i;
    }
    return shots.length - 1;
  }

  function renderAtTime(t) {
    const idx = findShotIndexAt(t);
    const shot = episode.shots[idx];
    const trans = shot.transitionIn;

    if (
      idx > 0 &&
      trans &&
      trans.type === 'dissolve' &&
      t >= shot.startSec &&
      t < shot.startSec + (trans.durationSec || 0.267)
    ) {
      const prevShot = episode.shots[idx - 1];
      evaluateShot(prevShot, t);
      rendererApi.render();
      dissolveCtx.clearRect(0, 0, RENDER_WIDTH, RENDER_HEIGHT);
      dissolveCtx.drawImage(webglCanvas, 0, 0);

      evaluateShot(shot, t);
      rendererApi.render();
      const alpha = 1.0 - easeInOutCubic((t - shot.startSec) / (trans.durationSec || 0.267));
      dissolveCanvas.style.opacity = alpha.toFixed(4);
    } else {
      dissolveCanvas.style.opacity = '0';
      evaluateShot(shot, t);
      rendererApi.render();
    }

    drawCaptionsAt(t);
    return true;
  }

  window.renderAtTime = renderAtTime;
  window.renderFrame = (frameIdx) => renderAtTime(frameIdx / FPS);
  window.setRenderQuality = (q) => rendererApi.setQuality(q);
  window.__ENGINE_REPORT__ = {
    episodeId: episode.id,
    renderQuality,
    fps: FPS,
    totalFrames: Math.round(episode.durationSec * FPS),
    assets: assetLoader.getSummary(),
  };

  // Render Frame 0 poster immediately (never open on black)
  renderAtTime(0);
  window.__ENGINE_READY__ = true;

  if (params.get('autoplay') === '1') {
    const timer = new THREE.Timer();
    timer.connect(document);
    rendererApi.renderer.setAnimationLoop(() => {
      timer.update();
      renderAtTime(timer.getElapsed() % episode.durationSec);
    });
  }
}

bootStage().catch((err) => {
  console.error('[StageApp] Fatal boot error:', err);
  window.__ENGINE_ERROR__ = String(err?.stack || err);
});
