import type { AnimationName, Emotion } from "@/lib/types";

/** Optional one-shot body language played when an emotion is set (else expression-only). */
export const EMOTION_CLIP: Partial<Record<Emotion, string>> = {
  excited: "powerup",
  goth: "pose",
  shy: "shy",
  playful: "yay",
  surprised: "shout",
  grateful: "greet",
};

/** VRM model variants. The default model lives in /assets/models/ (the bundled
 * VRM). Additional outfits live in /assets/outfits/<name>/.vrm. Outfits can
 * be swapped at runtime via the API or the settings panel. */
export interface VrmModel {
  file: string;
  url: string;
  label: string;
  outfit: string;
  necklace: boolean;
}

function parseModel(file: string): VrmModel {
  const o = /O(\d)/.exec(file)?.[1] ?? "?";
  const necklace = !/N0/.test(file);
  return {
    file,
    url: `/assets/models/${file}`,
    label: `Outfit ${o}${necklace ? "" : " · no necklace"}`,
    outfit: `O${o}`,
    necklace,
  };
}

export const VRM_MODELS: VrmModel[] = [
  "RikumiMita-O5-H1-N1-S1.vrm",
].map(parseModel);

export const DEFAULT_VRM_URL = VRM_MODELS[0].url;

/** Animation clips (Mixamo FBX in /public/anim, retargeted to the VRM at load). */
export const CLIP_URLS: Record<string, string> = {
  idle_breath: "/anim/idle_breath.fbx",
  idle_look: "/anim/idle_look.fbx",
  idle_lean: "/anim/idle_lean.fbx",
  wave: "/anim/wave.fbx",
  greet: "/anim/greet.fbx",
  nod: "/anim/nod.fbx",
  yay: "/anim/yay.fbx",
  powerup: "/anim/powerup.fbx",
  shout: "/anim/shout.fbx",
  singing: "/anim/singing.fbx",
  pose: "/anim/pose.fbx",
  shy: "/anim/shy.fbx",
  yawn: "/anim/yawn.fbx",
};

/** Loop these as ambient idle (cycled for natural variety). */
export const IDLE_CLIPS = ["idle_breath", "idle_look", "idle_lean"] as const;

/** Map a one-shot action to a gesture clip id (null = no body clip, facial only). */
export const ACTION_CLIP: Record<AnimationName, string | null> = {
  wave: "wave",
  dance: "yay",
  clap: "yay",
  bounce: "powerup",
  nod: "nod",
  wink: null,
  bow: "greet",
  goth_stance: "pose",
  heart_hands: "greet",
  surprise: "shout",
  laugh: "yay",
  play_music: "singing",
  sleep: null,
  wake: "yawn",
  custom: null,
};

/** Map our 10 emotions onto VRM expression presets (weights). */
export type VrmExprWeights = Partial<Record<"happy" | "angry" | "sad" | "relaxed" | "surprised", number>>;
// NB: on this VRoid model `relaxed` (fun) is a wide OPEN-mouth smile, so resting
// emotions avoid it — keeps her mouth closed when not talking while eyes stay open.
export const EMOTION_EXPR: Record<Emotion, VrmExprWeights> = {
  happy: { happy: 1 },
  excited: { happy: 1, surprised: 0.15 },
  grateful: { happy: 0.45 },
  tender: {}, // neutral resting face — mouth fully closed, eyes fully open
  shy: { happy: 0.25 },
  thinking: {},
  sad: { sad: 0.9 },
  goth: { angry: 0.35 },
  surprised: { surprised: 1 },
  playful: { happy: 0.8 },
};

/** Catalog of all motions the avatar can play. Used by the AlertsPanel dropdown
 * and the motions_catalog_skill. Must match the backend's motions_catalog_skill.md. */
export const ALL_MOTIONS = [
  "wave", "nod", "bow", "wink", "yay", "bounce", "clap", "laugh",
  "dance", "goth_stance", "heart_hands", "surprise", "shy", "pose",
  "play_music", "singing", "powerup",
] as const;

/** Idle motions the system cycles through when no one is talking. Each is a
 * procedural animation (defined in VRMAvatar.tsx) that plays for ~2-3s. */
export const IDLE_MOTIONS = [
  "breath", "look_around", "shift_weight", "head_tilt",
  "blink_long", "hair_tuck", "scratch_head", "stretch",
] as const;
