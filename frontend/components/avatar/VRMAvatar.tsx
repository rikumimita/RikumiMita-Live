"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { VRM, VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import { useStore } from "@/lib/store/useStore";
import { loadMixamoAnimation } from "@/lib/vrm/loadMixamoAnimation";
import { loadVmdAnimation } from "@/lib/vrm/loadVmdAnimation";
import { ACTION_CLIP, CLIP_URLS, EMOTION_CLIP, EMOTION_EXPR, IDLE_CLIPS, VRM_MODELS } from "@/lib/vrm/manifest";
import { fetchDances, findDance, type DanceEntry } from "@/lib/vrm/dances";
import type { CameraAngle } from "@/lib/types";
import { clamp } from "@/lib/utils";
import RikumiAvatarSVG from "./RikumiAvatar";

interface Rig {
  vrm: VRM;
  mixer: THREE.AnimationMixer;
  actions: Record<string, THREE.AnimationAction>;
  danceAction: THREE.AnimationAction | null;
  clipsLoaded: boolean;
}

const deg = THREE.MathUtils.degToRad;

// every upper-body bone a dance/gesture can touch — reset to neutral in idle so poses
// (incl. contorted fingers/arms) never linger after a clip ends.
const RESET_BONES: string[] = (() => {
  const out: string[] = [
    "leftShoulder",
    "rightShoulder",
    "leftHand",
    "rightHand",
    "hips",
    "leftUpperLeg",
    "leftLowerLeg",
    "leftFoot",
    "rightUpperLeg",
    "rightLowerLeg",
    "rightFoot",
  ];
  for (const side of ["left", "right"]) {
    out.push(`${side}ThumbMetacarpal`, `${side}ThumbProximal`, `${side}ThumbDistal`);
    for (const f of ["Index", "Middle", "Ring", "Little"])
      out.push(`${side}${f}Proximal`, `${side}${f}Intermediate`, `${side}${f}Distal`);
  }
  return out;
})();

// ─────────────────────────────────────────────────────────────────────────────
// Streamer-style camera presets
//
// All camera math is in world space. The VRM is loaded so her feet are at Y=0
// and her head is at ~Y=1.4 (a typical 1.4m-tall VRM). We use the actual head
// Y from the loaded VRM for accurate framing.
//
// - `full`   → whole body fits with headroom. Camera at mid-body height,
//              looking at mid-body so head + feet are both visible.
// - `upper`  → mid-torso to head closeup.
// - `corner` → avatar appears SMALL in the bottom-right corner of the screen
//              (camera offset right + pulled back). When the dedicated
//              CornerCam overlay is enabled, the main view is hidden anyway.
// ─────────────────────────────────────────────────────────────────────────────

interface CamPreset {
  pos: (headY: number) => THREE.Vector3;
  look: (headY: number) => THREE.Vector3;
  fov: number;
}

const CAM_PRESETS: Record<CameraAngle, CamPreset> = {
  // Full body — entire avatar fits with headroom. Look at mid-body so head
  // and feet are both visible with even margins (was looking at feet = head cut off).
  full: {
    pos: (h) => new THREE.Vector3(0, h * 0.55, h * 3.0),
    look: (h) => new THREE.Vector3(0, h * 0.5, 0),
    fov: 30,
  },
  // Upper mid → head — the "talking head" cam. Frames her from mid-torso up.
  upper: {
    pos: (h) => new THREE.Vector3(0, h - 0.05, 1.7),
    look: (h) => new THREE.Vector3(0, h - 0.1, 0),
    fov: 32,
  },
  // Corner — avatar appears SMALL in the bottom-right corner of the screen.
  // Camera is pulled straight back + centered on her (so she's at the center
  // of the "full" virtual frame). We then use camera.setViewOffset() in
  // applyPreset() to render only the bottom-right quadrant of that full frame,
  // which makes her appear small in the bottom-right of the actual viewport.
  corner: {
    pos: (h) => new THREE.Vector3(0, h * 0.5, 5.5),
    look: (h) => new THREE.Vector3(0, h * 0.5, 0),
    fov: 30,
  },
};

/**
 * Renders Rikumi's actual VRM (three.js + @pixiv/three-vrm).
 *
 *  - Idle is procedural (arms down at the sides, gentle breath + sway, planted feet)
 *    so it never T-poses; gestures use retargeted FBX clips; dances use MMD .vmd.
 *    Feet stay planted in idle/gesture mode (one foot is always on the floor). During
 *    a dance both feet can leave the floor — the VMD retarget now solves 2-bone leg
 *    IK so jumps/floats are honored.
 *  - Expressions + lip-sync (mouth fully closed at rest), lifelike eyes (gaze + saccades).
 *  - Three camera presets (full / upper / corner) with smooth tween between them.
 *  - FREE CAMERA MODE: when enabled, drag to orbit, wheel to zoom, right-drag to pan.
 *  - Instant outfit swap via a preloaded rig pool + optional transform FX.
 * Falls back to the SVG rig if WebGL is unavailable.
 */
export default function VRMAvatar() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const vrmUrl = useStore((s) => s.vrmUrl);
  const engine = useRef<{ activate: (url: string) => void } | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    } catch {
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearAlpha(0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.touchAction = "none";

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(28, 16 / 9, 0.1, 50);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x665577, 1.15));
    const dir = new THREE.DirectionalLight(0xffffff, 1.15);
    dir.position.set(1, 2, 2.5);
    scene.add(dir);
    const rim = new THREE.DirectionalLight(0xa6c8ff, 0.45);
    rim.position.set(-2, 1.5, -2);
    scene.add(rim);

    const clock = new THREE.Clock();
    const lookTarget = new THREE.Object3D();
    scene.add(lookTarget);
    const _e = new THREE.Euler();

    const rigs = new Map<string, Rig>();
    let active: Rig | null = null;
    let activeUrl = "";
    let loadToken = 0;
    let lastNonce = -1;
    let lastEmotion = "";
    let lastDance: string | null = null;
    let lastPaused = false;
    let lastCamKey = "";
    let gesturePlaying = false;
    let danceAudio: HTMLAudioElement | null = null;

    // Camera animation state: tween between presets smoothly.
    const camState = {
      // current camera pose (we lerp toward `target` each frame)
      pos: new THREE.Vector3(0, 0.7, 2),
      look: new THREE.Vector3(0, 0.6, 0),
      fov: 28,
      targetPos: new THREE.Vector3(0, 0.7, 2),
      targetLook: new THREE.Vector3(0, 0.6, 0),
      targetFov: 28,
    };

    // Free camera state (spherical coords around the avatar).
    const freeCam = {
      theta: 0,           // azimuth
      phi: Math.PI / 2.6, // polar
      radius: 3.2,
      panX: 0,
      panY: 1.2,          // look-at height (so she's centered)
      // drag state
      dragging: false,
      panning: false,
      lastX: 0,
      lastY: 0,
    };

    let aaCur = 0;
    let blinkW = 0;
    let nextBlink = 2 + Math.random() * 3;
    let blinkPhase = 0;
    const sacc = { x: 0, y: 0, tx: 0, ty: 0, next: 0 };
    let autoCamIdx = 0;
    let autoCamNext = 14;

    // Smooth blend-to-idle state. When a dance or gesture ends, we don't snap
    // to the idle pose — we blend over 0.5s so the transition is natural.
    let idleBlendStart = -1;        // -1 = not blending
    let idleBlendFromDance = false;  // true = blend after dance, false = after gesture
    const IDLE_BLEND_DURATION = 0.5; // seconds

    function resize() {
      const w = container!.clientWidth || 1;
      const h = container!.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      lastCamKey = "";
    }
    const ro = new ResizeObserver(resize);
    ro.observe(container);
    resize();

    function computePresetPose(angle: CameraAngle, headY: number) {
      const p = CAM_PRESETS[angle];
      const pos = p.pos(headY);
      const look = p.look(headY);
      return { pos, look, fov: p.fov };
    }

    function applyPreset(angle: CameraAngle) {
      if (!active) return;
      const st = useStore.getState();
      const zoom = st.cameraZoom || 1;
      const head = active.vrm.humanoid?.getNormalizedBoneNode("head");
      const headY = head ? head.getWorldPosition(new THREE.Vector3()).y : 1.4;
      const pose = computePresetPose(angle, headY);
      // Zoom shrinks the radius. Pan offsets the look-at + position laterally.
      const dirVec = pose.pos.clone().sub(pose.look).multiplyScalar(1 / zoom);
      const newPos = pose.look.clone().add(dirVec);
      // Pan (Ctrl+Arrows) shifts the look-at + position together.
      const panX = st.cameraPanX * 0.6;
      const panY = st.cameraPanY * 0.4;
      newPos.x += panX;
      newPos.y += panY;
      const newLook = pose.look.clone();
      newLook.x += panX;
      newLook.y += panY;
      camState.targetPos.copy(newPos);
      camState.targetLook.copy(newLook);
      camState.targetFov = pose.fov;
      // For the corner angle, use setViewOffset to render only the bottom-right
      // quadrant of the full virtual frame. This makes the avatar (centered in
      // the full frame) appear small in the bottom-right of the actual viewport.
      // For other angles, clear any view offset.
      const w = container!.clientWidth || 1;
      const h = container!.clientHeight || 1;
      if (angle === "corner") {
        // Shift the crop window to the upper-left so the avatar (at center of
        // the full frame) appears in the bottom-right of the rendered viewport.
        // The crop is 60% of the full frame, offset by -25% horizontally and
        // -15% vertically (negative = shift crop toward upper-left).
        const cropW = w * 0.6;
        const cropH = h * 0.6;
        const offX = -w * 0.25;
        const offY = -h * 0.15;
        camera.setViewOffset(w, h, offX, offY, cropW, cropH);
      } else {
        camera.clearViewOffset();
      }
    }

    function applyFreeCam(headY: number) {
      // Spherical → Cartesian.
      const r = freeCam.radius;
      const x = r * Math.sin(freeCam.phi) * Math.sin(freeCam.theta);
      const y = r * Math.cos(freeCam.phi);
      const z = r * Math.sin(freeCam.phi) * Math.cos(freeCam.theta);
      camState.targetPos.set(x, y + 0.0, z);
      camState.targetLook.set(freeCam.panX, freeCam.panY, 0);
      camState.targetFov = 30;
      void headY;
    }

    // Free camera input handlers (mouse only — touch falls back to OrbitControls-style).
    const onPointerDown = (e: PointerEvent) => {
      if (!useStore.getState().freeCamera) return;
      if (e.button === 0) {
        freeCam.dragging = true;
      } else if (e.button === 2) {
        freeCam.panning = true;
      }
      freeCam.lastX = e.clientX;
      freeCam.lastY = e.clientY;
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    };
    const onPointerUp = (e: PointerEvent) => {
      freeCam.dragging = false;
      freeCam.panning = false;
      (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!useStore.getState().freeCamera) return;
      if (!freeCam.dragging && !freeCam.panning) return;
      const dx = e.clientX - freeCam.lastX;
      const dy = e.clientY - freeCam.lastY;
      freeCam.lastX = e.clientX;
      freeCam.lastY = e.clientY;
      if (freeCam.dragging) {
        freeCam.theta -= dx * 0.005;
        freeCam.phi = clamp(freeCam.phi - dy * 0.005, 0.2, Math.PI - 0.2);
      } else if (freeCam.panning) {
        freeCam.panX += dx * 0.005;
        freeCam.panY = clamp(freeCam.panY - dy * 0.005, 0.2, 2.5);
      }
    };
    const onWheel = (e: WheelEvent) => {
      if (!useStore.getState().freeCamera) return;
      e.preventDefault();
      freeCam.radius = clamp(freeCam.radius + e.deltaY * 0.005, 1.0, 7.0);
    };
    const onContextMenu = (e: Event) => {
      if (useStore.getState().freeCamera) e.preventDefault();
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("wheel", onWheel, { passive: false });
    renderer.domElement.addEventListener("contextmenu", onContextMenu);

    const setBone = (vrm: VRM, name: string, x: number, y: number, z: number) => {
      const n = vrm.humanoid?.getNormalizedBoneNode(name as never);
      if (n) n.quaternion.setFromEuler(_e.set(x, y, z));
    };

    // Blend a bone toward a target Euler rotation. `factor` = 0 keeps current,
    // 1 sets the target. Used for smooth transitions back to idle.
    const _blendQ = new THREE.Quaternion();
    const _targetQ = new THREE.Quaternion();
    const blendBone = (vrm: VRM, name: string, x: number, y: number, z: number, factor: number) => {
      const n = vrm.humanoid?.getNormalizedBoneNode(name as never);
      if (!n) return;
      _blendQ.copy(n.quaternion);
      _targetQ.setFromEuler(_e.set(x, y, z));
      n.quaternion.slerpQuaternions(_blendQ, _targetQ, factor);
    };

    // Apply the idle pose with a blend factor (0 = current pose, 1 = full idle).
    // Used during the smooth transition back from a dance/gesture.
    function applyIdlePoseBlended(vrm: VRM, t: number, factor: number) {
      const breath = Math.sin(t * 1.5);
      const sway = Math.sin(t * 0.6);
      blendBone(vrm, "spine", deg(2 + breath * 1.0), deg(sway * 1.4), 0, factor);
      blendBone(vrm, "chest", deg(1.2 + breath * 0.8), 0, 0, factor);
      blendBone(vrm, "upperChest", deg(1.0 + breath * 0.6), 0, 0, factor);
      blendBone(vrm, "neck", deg(-1 + breath * 0.4), deg(sway * 0.9), 0, factor);
      blendBone(vrm, "head", deg(breath * 0.5), deg(sway * 1.1), deg(sway * 0.5), factor);
      blendBone(vrm, "leftUpperArm", 0, 0, deg(70 - breath * 1.2), factor);
      blendBone(vrm, "rightUpperArm", 0, 0, deg(-70 + breath * 1.2), factor);
      blendBone(vrm, "leftLowerArm", deg(-8), deg(-4), deg(6), factor);
      blendBone(vrm, "rightLowerArm", deg(-8), deg(4), deg(-6), factor);
      blendBone(vrm, "leftHand", deg(-10), deg(0), deg(-5), factor);
      blendBone(vrm, "rightHand", deg(-10), deg(0), deg(5), factor);
      blendBone(vrm, "hips", deg(0.5 + breath * 0.3), deg(sway * 0.6), 0, factor);
      const leftWeight = Math.sin(t * 0.6 + Math.PI) * 0.5 + 0.5;
      blendBone(vrm, "leftUpperLeg", deg(-1 + leftWeight * 1.5), deg(sway * 0.5), deg(1), factor);
      blendBone(vrm, "leftLowerLeg", deg(2 + leftWeight * 3), 0, 0, factor);
      blendBone(vrm, "leftFoot", deg(-2), 0, 0, factor);
      blendBone(vrm, "rightUpperLeg", deg(-1), 0, deg(-1), factor);
      blendBone(vrm, "rightLowerLeg", deg(2), 0, 0, factor);
      blendBone(vrm, "rightFoot", deg(-2), 0, 0, factor);
      // Reset fingers + shoulders toward zero
      for (const b of ["leftShoulder", "rightShoulder", ...RESET_BONES.filter((b) => b.includes("Thumb") || b.includes("Proximal") || b.includes("Intermediate") || b.includes("Distal"))]) {
        blendBone(vrm, b, 0, 0, 0, factor);
      }
    }

    // Procedural idle — arms DOWN AT HER SIDES (not T-pose), gentle breath + sway,
    // feet planted. ONE FOOT ALWAYS ON THE GROUND: the right foot is the planted
    // anchor (no motion); the left foot does a tiny weight-shift sway so she
    // breathes naturally without ever "lifting off."
    //
    // The VRM ships in T-pose (arms straight out along ±X). To bring them down
    // to her sides (along -Y) we apply ~70° of Z-rotation on the upper arms.
    // Without this, the avatar renders in T-pose on first load.
    function applyIdlePose(vrm: VRM, t: number) {
      const breath = Math.sin(t * 1.5);
      const sway = Math.sin(t * 0.6);
      setBone(vrm, "spine", deg(2 + breath * 1.0), deg(sway * 1.4), 0);
      setBone(vrm, "chest", deg(1.2 + breath * 0.8), 0, 0);
      setBone(vrm, "upperChest", deg(1.0 + breath * 0.6), 0, 0);
      setBone(vrm, "neck", deg(-1 + breath * 0.4), deg(sway * 0.9), 0);
      setBone(vrm, "head", deg(breath * 0.5), deg(sway * 1.1), deg(sway * 0.5));
      // Arms DOWN AT SIDES — VRM ships in T-pose (arms along ±X). Rotate ~70°
      // on Z to bring them down to her sides. Subtle breath modulation.
      setBone(vrm, "leftUpperArm", 0, 0, deg(70 - breath * 1.2));
      setBone(vrm, "rightUpperArm", 0, 0, deg(-70 + breath * 1.2));
      // Elbows slightly bent forward.
      setBone(vrm, "leftLowerArm", deg(-8), deg(-4), deg(6));
      setBone(vrm, "rightLowerArm", deg(-8), deg(4), deg(-6));
      // Hands in a NATURAL RELAXED pose — fingers point DOWN with a slight
      // inward angle towards her body, palms face INWARD toward her torso.
      // After the 70° Z-rotation on the upper arm, the hand's local X axis
      // points down (fingers) and the palm already faces inward. We just add
      // a slight X pitch to curl fingers toward her body + tiny Z for a
      // natural wrist angle. Y rotation is kept at 0 — it rotates fingers
      // from down to forward (towards camera), which we don't want.
      setBone(vrm, "leftHand", deg(-10), deg(0), deg(-5));
      setBone(vrm, "rightHand", deg(-10), deg(0), deg(5));
      // Planted feet: right foot is the anchor (no motion), left does a tiny sway.
      setBone(vrm, "hips", deg(0.5 + breath * 0.3), deg(sway * 0.6), 0);
      const leftWeight = Math.sin(t * 0.6 + Math.PI) * 0.5 + 0.5; // 0..1
      setBone(vrm, "leftUpperLeg", deg(-1 + leftWeight * 1.5), deg(sway * 0.5), deg(1));
      setBone(vrm, "leftLowerLeg", deg(2 + leftWeight * 3), 0, 0);
      setBone(vrm, "leftFoot", deg(-2), 0, 0);
      // right leg is the planted anchor — barely moves
      setBone(vrm, "rightUpperLeg", deg(-1), 0, deg(-1));
      setBone(vrm, "rightLowerLeg", deg(2), 0, 0);
      setBone(vrm, "rightFoot", deg(-2), 0, 0);
      // reset shoulders + fingers (anything a clip may have moved)
      for (const b of [
        "leftShoulder", "rightShoulder",
        ...RESET_BONES.filter((b) => b.startsWith("left") && (b.includes("Thumb") || b.includes("Proximal") || b.includes("Intermediate") || b.includes("Distal"))),
        ...RESET_BONES.filter((b) => b.startsWith("right") && (b.includes("Thumb") || b.includes("Proximal") || b.includes("Intermediate") || b.includes("Distal"))),
      ]) {
        setBone(vrm, b, 0, 0, 0);
      }
    }

    // ── Idle motion loop ───────────────────────────────────────────────────
    // Every idle_interval_min_s..idle_interval_max_s, pick a random SUBTLE idle
    // motion from the configured list and play it as a short procedural
    // animation on top of the base idle pose.
    //
    // Available motions (all subtle — no arm raising, no wild head movement,
    // no forced blinks):
    //   - look_around   : head gently turns to one side and back (single
    //                     direction, ~8° max, slow)
    //   - head_tilt     : head tilts slightly to one side (~6°)
    //   - shift_weight  : weight shifts from one foot to the other
    //   - breath        : a deeper-than-usual breath cycle
    let idleMotionEnd = 0;
    let idleMotionName: string | null = null;
    let idleMotionStart = 0;
    let nextIdlePick = 8 + Math.random() * 17;
    function applyIdleMotion(vrm: VRM, t: number) {
      // Pick a new motion when the timer fires.
      if (t > nextIdlePick && idleMotionName === null) {
        const cfg = useStore.getState().backendConfig.avatar ?? {};
        // Default list: only subtle motions. Arm-raising motions (hair_tuck,
        // scratch_head, stretch) and forced blinks (blink_long) are intentionally
        // excluded — they looked unnatural per user feedback.
        const motions = (cfg.idle_motions as string[]) ?? [
          "look_around", "head_tilt", "shift_weight", "breath",
        ];
        if (motions.length > 0) {
          idleMotionName = motions[Math.floor(Math.random() * motions.length)];
          idleMotionStart = t;
          idleMotionEnd = t + 2.5 + Math.random() * 1.5;
          const minS = (cfg.idle_interval_min_s as number) ?? 8;
          const maxS = (cfg.idle_interval_max_s as number) ?? 25;
          nextIdlePick = idleMotionEnd + minS + Math.random() * (maxS - minS);
        }
      }
      if (idleMotionName === null || t > idleMotionEnd) {
        if (idleMotionName !== null) {
          idleMotionName = null;
        }
        return;
      }
      const dt = t - idleMotionStart;
      const dur = idleMotionEnd - idleMotionStart;
      const p = Math.min(1, Math.max(0, dt / dur));
      // Bell-curve envelope so the motion ramps in + out smoothly.
      const env = Math.sin(p * Math.PI);
      switch (idleMotionName) {
        case "look_around": {
          // Gentle SINGLE-DIRECTION head turn (not back-and-forth). Picks a
          // random direction at motion start, turns to ~8°, returns to center.
          // This is the natural "looking around" motion — not a wild shake.
          const dir = (Math.floor(idleMotionStart * 13) % 2 === 0) ? 1 : -1;
          const yaw = dir * 8 * env;
          setBone(vrm, "head", 0, deg(yaw), 0);
          setBone(vrm, "neck", 0, deg(yaw * 0.3), 0);
          break;
        }
        case "head_tilt": {
          // Head tilts gently to one side (~6°).
          const dir = (Math.floor(idleMotionStart * 13) % 2 === 0) ? 1 : -1;
          const roll = dir * 6 * env;
          setBone(vrm, "head", 0, 0, deg(roll));
          break;
        }
        case "shift_weight": {
          // Weight shifts from right to left foot (subtle).
          const w = Math.sin(dt * 1.2) * env;
          setBone(vrm, "hips", deg(w * 2), deg(w * 3), 0);
          setBone(vrm, "leftUpperLeg", deg(-w * 4), 0, deg(1));
          setBone(vrm, "rightUpperLeg", deg(w * 4), 0, deg(-1));
          break;
        }
        case "breath": {
          // Deep breath — chest expands more than usual.
          const deep = Math.sin(dt * 1.0) * env;
          setBone(vrm, "chest", deg(2 + deep * 3), 0, 0);
          setBone(vrm, "upperChest", deg(1.5 + deep * 2), 0, 0);
          break;
        }
      }
    }

    // Subtle grounded groove for the lower body during a dance: hip sway + small
    // alternating knee bend so the legs visibly move while the feet stay planted.
    // DANCES can override this — when the VMD retarget includes leg IK, the IK
    // solver takes over the upper/lower leg quaternions and both feet can leave
    // the floor (per user spec, dances are the exception to "always one foot down").
    function applyDanceLegs(vrm: VRM, t: number) {
      const s = Math.sin(t * 2.4);
      setBone(vrm, "hips", 0, deg(2.5 * s), deg(3 * s));
      const kL = Math.max(0, s) * 7;
      const kR = Math.max(0, -s) * 7;
      setBone(vrm, "leftUpperLeg", deg(-kL * 0.5), 0, deg(2 * s));
      setBone(vrm, "leftLowerLeg", deg(kL), 0, 0);
      setBone(vrm, "leftFoot", deg(-kL * 0.5), 0, 0);
      setBone(vrm, "rightUpperLeg", deg(-kR * 0.5), 0, deg(2 * s));
      setBone(vrm, "rightLowerLeg", deg(kR), 0, 0);
      setBone(vrm, "rightFoot", deg(-kR * 0.5), 0, 0);
    }

    function stopGestures(rig: Rig, dur = 0.25) {
      Object.values(rig.actions).forEach((a) => {
        if (a.isRunning()) a.fadeOut(dur);
      });
    }

    function playGesture(rig: Rig, clipId: string) {
      const a = rig.actions[clipId];
      if (!a) return;
      a.reset();
      a.setLoop(THREE.LoopOnce, 1);
      a.clampWhenFinished = true;
      a.fadeIn(0.25).play();
      gesturePlaying = true;
    }

    async function ensureClips(rig: Rig, token: number) {
      if (rig.clipsLoaded) return;
      rig.clipsLoaded = true;
      for (const [id, curl] of Object.entries(CLIP_URLS)) {
        if ((IDLE_CLIPS as readonly string[]).includes(id)) continue; // idle is procedural
        loadMixamoAnimation(curl, rig.vrm)
          .then((clip) => {
            if (token === loadToken && rig.mixer) rig.actions[id] = rig.mixer.clipAction(clip);
          })
          .catch(() => {});
      }
    }

    async function loadRig(url: string): Promise<Rig> {
      const existing = rigs.get(url);
      if (existing) return existing;
      const loader = new GLTFLoader();
      loader.register((parser) => new VRMLoaderPlugin(parser));
      const gltf = await loader.loadAsync(url);
      const vrm = gltf.userData.vrm as VRM;
      VRMUtils.removeUnnecessaryVertices(gltf.scene);
      VRMUtils.combineSkeletons(gltf.scene);
      VRMUtils.rotateVRM0(vrm);
      vrm.scene.traverse((o) => (o.frustumCulled = false));
      if (vrm.lookAt) vrm.lookAt.target = lookTarget;
      const rig: Rig = {
        vrm,
        mixer: new THREE.AnimationMixer(vrm.scene),
        actions: {},
        danceAction: null,
        clipsLoaded: false,
      };
      rig.mixer.addEventListener("finished", (e) => {
        if (e.action === rig.danceAction) {
          // Don't snap to idle — start a smooth blend back. The dance action
          // fades out over 0.5s while the idle pose blends in.
          e.action.fadeOut(0.5);
          idleBlendStart = clock.elapsedTime;
          idleBlendFromDance = true;
        } else {
          gesturePlaying = false;
          idleBlendStart = clock.elapsedTime;
          idleBlendFromDance = false;
        }
      });
      rigs.set(url, rig);
      return rig;
    }

    function swapTo(rig: Rig) {
      if (active && active !== rig) scene.remove(active.vrm.scene);
      if (!scene.children.includes(rig.vrm.scene)) scene.add(rig.vrm.scene);
      active = rig;
      lastCamKey = "";
    }

    async function activate(url: string) {
      const token = ++loadToken;
      const s = useStore.getState();
      const isSwap = activeUrl !== "" && activeUrl !== url;
      try {
        const rig = await loadRig(url);
        if (token !== loadToken) return;
        const doSwap = () => {
          if (token !== loadToken) return;
          activeUrl = url;
          gesturePlaying = false;
          swapTo(rig);
          // Re-apply current camera preset on first mount.
          const st = useStore.getState();
          if (st.freeCamera) {
            const head = rig.vrm.humanoid?.getNormalizedBoneNode("head");
            const headY = head ? head.getWorldPosition(new THREE.Vector3()).y : 1.4;
            applyFreeCam(headY);
          } else {
            applyPreset(st.cameraAngle);
          }
          void ensureClips(rig, token);
        };
        if (isSwap && useStore.getState().backendConfig.avatar?.sailor_moon_transform) {
          s.triggerTransform();
          setTimeout(doSwap, 360);
        } else {
          doSwap();
        }
      } catch (err) {
        console.error("VRM load failed", err);
        if (token === loadToken) setFailed(true);
      }
    }

    async function startDance(slug: string) {
      // Look up the dance in the runtime-fetched manifest. If not yet loaded,
      // fetch the manifest first, then look up.
      let entry: DanceEntry | undefined = findDance(slug);
      if (!entry) {
        await fetchDances();
        entry = findDance(slug);
      }
      if (!entry || !active) return;
      const rig = active;
      stopGestures(rig);
      gesturePlaying = false;
      try {
        const clip = await loadVmdAnimation(entry.motionUrl, rig.vrm);
        if (!active || active !== rig) return;
        rig.danceAction = rig.mixer.clipAction(clip);
        rig.danceAction.reset();
        rig.danceAction.setLoop(THREE.LoopOnce, 1); // dances play once, not looped
        rig.danceAction.clampWhenFinished = true;
        rig.danceAction.fadeIn(0.3).play();
      } catch (e) {
        console.error("dance load failed", e);
        useStore.getState().setDancing(null);
        return;
      }
      stopAudio();
      if (entry.audioUrl) {
        // Music volume is separate from TTS volume — controlled by
        // `music.volume` in the backend config. Falls back to TTS volume.
        const cfg = useStore.getState().backendConfig;
        const music = (cfg.music as Record<string, unknown> | undefined) ?? {};
        const musicVol = (music.volume as number) ?? 0.7;
        const ttsMuted = (cfg.tts?.muted as boolean) ?? false;
        danceAudio = new Audio(entry.audioUrl);
        danceAudio.volume = ttsMuted ? 0 : musicVol;
        danceAudio.loop = false; // stop with the motion
        danceAudio.onended = () => useStore.getState().setDancing(null);
        void danceAudio.play().catch(() => {});
      }
    }
    function stopAudio() {
      if (danceAudio) {
        try {
          danceAudio.pause();
        } catch {
          /* ignore */
        }
        danceAudio = null;
      }
    }
    function stopDanceLocal() {
      stopAudio();
      // Fade out the dance action for a smooth transition instead of snapping.
      if (active?.danceAction) {
        active.danceAction.fadeOut(0.5);
        idleBlendStart = clock.elapsedTime;
        idleBlendFromDance = true;
      } else {
        useStore.getState().setDancing(null);
      }
      // reset the lingering "excited" dance mood so eyes/mouth return to the idle state
      const s = useStore.getState();
      if (s.emotion === "excited") s.setEmotion("tender", 0.8);
    }

    engine.current = { activate };

    const preloadTimer = setTimeout(async () => {
      if (!useStore.getState().settings.preloadOutfits) return;
      for (const m of VRM_MODELS) {
        if (!rigs.has(m.url)) {
          try {
            await loadRig(m.url);
          } catch {
            /* ignore */
          }
        }
      }
    }, 4000);

    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const delta = clock.getDelta();
      const t = clock.elapsedTime;
      const st = useStore.getState();

      if (active) active.mixer.update(delta * clamp(st.settings.animationSpeed, 0.5, 2));

      // dance start/stop
      if (st.currentDanceName !== lastDance) {
        lastDance = st.currentDanceName;
        if (st.currentDanceName) void startDance(st.currentDanceName);
        else stopDanceLocal();
      }
      // dance pause/resume (motion + audio)
      if (st.dancePaused !== lastPaused) {
        lastPaused = st.dancePaused;
        if (active?.danceAction) active.danceAction.paused = st.dancePaused;
        if (danceAudio) {
          if (st.dancePaused) danceAudio.pause();
          else void danceAudio.play().catch(() => {});
        }
      }

      // one-shot gesture on action
      if (st.actionNonce !== lastNonce) {
        lastNonce = st.actionNonce;
        if (active && st.currentAction && !st.isDancing) {
          const clipId = ACTION_CLIP[st.currentAction];
          if (clipId) playGesture(active, clipId);
        }
      }
      // emotion body-language (only when emotion changed without a new action)
      if (st.emotion !== lastEmotion) {
        const prev = lastEmotion;
        lastEmotion = st.emotion;
        const clipId = EMOTION_CLIP[st.emotion];
        if (prev !== "" && active && clipId && !st.speaking && !st.isDancing && st.actionNonce === lastNonce) {
          playGesture(active, clipId);
        }
      }

      // ── Camera target update ──
      // Free mode: drive from spherical coords. Preset mode: drive from CAM_PRESETS.
      if (active) {
        const head = active.vrm.humanoid?.getNormalizedBoneNode("head");
        const headY = head ? head.getWorldPosition(new THREE.Vector3()).y : 1.4;
        if (st.freeCamera) {
          applyFreeCam(headY);
        } else {
          // dance forces full; auto cycles; else manual angle
          let angle: CameraAngle = st.cameraAngle;
          if (st.isDancing) angle = "full";
          else if (st.backendConfig.camera?.auto_cycle) {
            if (t > autoCamNext) {
              autoCamIdx = (autoCamIdx + 1) % 3;
              autoCamNext = t + 12 + Math.random() * 8;
            }
            angle = (["upper", "full", "corner"] as CameraAngle[])[autoCamIdx];
          }
          const camKey = `${angle}|${st.cameraZoom.toFixed(2)}|${st.cameraPanX.toFixed(2)}|${st.cameraPanY.toFixed(2)}`;
          if (camKey !== lastCamKey) {
            lastCamKey = camKey;
            applyPreset(angle);
          }
        }
      }

      // ── Camera tween (lerp toward target pose) ──
      // Smooth interpolation for both preset and free cam — feels alive.
      const lerp = 1 - Math.pow(0.001, delta); // ~0.18 at 60fps
      camState.pos.lerp(camState.targetPos, lerp);
      camState.look.lerp(camState.targetLook, lerp);
      camState.fov += (camState.targetFov - camState.fov) * lerp;
      camera.position.copy(camState.pos);
      camera.lookAt(camState.look);
      if (Math.abs(camera.fov - camState.fov) > 0.01) {
        camera.fov = camState.fov;
        camera.updateProjectionMatrix();
      }

      if (active) {
        const vrm = active.vrm;
        // Procedural idle when not gesturing / dancing (after mixer.update so it wins).
        // During a dance, the VMD animation drives ALL bones (including legs via IK) —
        // we do NOT override with procedural dance legs anymore.
        // When a dance/gesture just ended, blend smoothly back to idle over 0.5s
        // instead of snapping (which caused a visible jump).
        if (st.isDancing && !st.dancePaused) {
          // VMD animation is playing via the mixer — don't apply any procedural
          // bone overrides. The mixer's clip tracks handle everything.
        } else if (idleBlendStart >= 0) {
          // Smooth blend from the last motion's pose to the idle pose.
          const blendT = (t - idleBlendStart) / IDLE_BLEND_DURATION;
          if (blendT >= 1) {
            // Blend complete — switch to full idle.
            idleBlendStart = -1;
            if (idleBlendFromDance) {
              useStore.getState().setDancing(null);
              if (active?.danceAction) {
                active.danceAction.stop();
                active.danceAction = null;
              }
            }
            applyIdlePose(vrm, t);
            applyIdleMotion(vrm, t);
          } else {
            // Blend factor goes from 0 (current/motion pose) to 1 (full idle).
            // Use an ease-in-out curve for a natural transition.
            const factor = blendT * blendT * (3 - 2 * blendT); // smoothstep
            applyIdlePoseBlended(vrm, t, factor);
          }
        } else if (!gesturePlaying) {
          applyIdlePose(vrm, t);
          applyIdleMotion(vrm, t);
        }

        const em = vrm.expressionManager;
        if (em) {
          const w = EMOTION_EXPR[st.emotion] ?? {};
          const damp = st.speaking ? 0.45 : 1;
          em.setValue("happy", (w.happy ?? 0) * damp);
          em.setValue("angry", w.angry ?? 0);
          em.setValue("sad", w.sad ?? 0);
          em.setValue("surprised", w.surprised ?? 0);
          em.setValue("relaxed", 0);
          const aaTarget = st.speaking ? (st.viseme === 2 ? 0.9 : st.viseme === 1 ? 0.5 : 0.06) : 0;
          aaCur += (aaTarget - aaCur) * 0.4;
          em.setValue("aa", aaCur);
          em.setValue("ih", 0);
          em.setValue("ou", 0);
          em.setValue("ee", 0);
          em.setValue("oh", 0);
          const winking = st.currentAction === "wink";
          if (t > nextBlink && blinkPhase === 0 && !winking) blinkPhase = 1;
          if (blinkPhase > 0) {
            blinkPhase += delta * 9;
            blinkW = Math.sin(Math.min(Math.PI, (blinkPhase - 1) * Math.PI));
            if (blinkPhase >= 2) {
              blinkPhase = 0;
              blinkW = 0;
              nextBlink = t + 2 + Math.random() * 4;
            }
          }
          em.setValue("blink", winking ? 0 : blinkW);
          em.setValue("blinkLeft", winking ? 1 : 0);
        }

        // lifelike eyes: cursor gaze + autonomous saccades
        if (t > sacc.next) {
          sacc.tx = (Math.random() - 0.5) * 0.7;
          sacc.ty = (Math.random() - 0.5) * 0.4;
          sacc.next = t + 0.7 + Math.random() * 2.2;
        }
        sacc.x += (sacc.tx - sacc.x) * 0.12;
        sacc.y += (sacc.ty - sacc.y) * 0.12;
        const gx = clamp(st.gaze.x + sacc.x, -1.2, 1.2);
        const gy = clamp(st.gaze.y + sacc.y, -1, 1);
        lookTarget.position.set(camera.position.x + gx * 0.55, camera.position.y - gy * 0.4 + 0.05, camera.position.z);

        vrm.update(delta);
      }

      renderer.render(scene, camera);
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(preloadTimer);
      stopAudio();
      ro.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("wheel", onWheel);
      renderer.domElement.removeEventListener("contextmenu", onContextMenu);
      engine.current = null;
      rigs.forEach((r) => {
        r.mixer.stopAllAction();
        VRMUtils.deepDispose(r.vrm.scene);
      });
      rigs.clear();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
    };
  }, []);

  useEffect(() => {
    engine.current?.activate(vrmUrl);
  }, [vrmUrl]);

  if (failed) return <RikumiAvatarSVG />;
  return <div ref={containerRef} className="h-full w-full" />;
}
