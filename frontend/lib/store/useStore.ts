"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type {
  AnimationName,
  BackgroundTheme,
  CameraAngle,
  ChatMessage,
  Emotion,
  Platform,
  Priority,
  QueueItem,
  Viseme,
} from "@/lib/types";
import { BACKGROUND_THEMES } from "@/lib/types";

// ────────────────────────────────────────────────────────────────────────────
// Settings — UI-only prefs. All the substantive config (TTS engine, voice,
// camera, overlays, alerts, OBS, Streamer.bot, autonomous, LLM) is owned by
// the backend's JSON config and synced here via applyBackendConfig().
// ────────────────────────────────────────────────────────────────────────────

export interface Settings {
  // Avatar
  animationSpeed: number;        // 0.5..2
  preloadOutfits: boolean;
  // Browser Web Speech fallback voice (used only when backend isn't connected)
  ttsVoiceName: string;
  // UI element visibility — every overlay can be hidden individually
  showControlsBar: boolean;      // main bar — always visible by default
  showChatPanel: boolean;
  showTopHud: boolean;
  showVoiceIndicator: boolean;
  showCornerCam: boolean;
  showEventPopups: boolean;
  showDebug: boolean;
  showZachary: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  animationSpeed: 1,
  preloadOutfits: true,
  ttsVoiceName: "",
  // Overlays OFF by default — the user has their own OBS scene set up.
  // Stream Deck is always available (no toggle).
  showControlsBar: true,
  showChatPanel: false,
  showTopHud: false,
  showVoiceIndicator: false,
  showCornerCam: false,
  showEventPopups: false,
  showDebug: false,
  showZachary: false,
};

// ────────────────────────────────────────────────────────────────────────────
// Backend JSON config snapshot — synced from the backend via WS config_update.
// The frontend reads this for its settings panels + applies camera / overlay /
// background changes through it.
// ────────────────────────────────────────────────────────────────────────────

export interface BackendConfig {
  version?: number;
  tts?: Record<string, unknown>;
  avatar?: Record<string, unknown>;
  camera?: { angle?: CameraAngle; free_camera?: boolean; auto_cycle?: boolean; zoom?: number; pan_x?: number; pan_y?: number };
  overlays?: {
    enabled?: boolean;
    theme?: string;
    show_top_hud?: boolean;
    show_chat?: boolean;
    show_corner_cam?: boolean;
    show_voice_indicator?: boolean;
    show_event_popups?: boolean;
    show_stream_deck?: boolean;
    show_controls_bar?: boolean;
    alert_popup_duration_ms?: number;
    alert_popup_position?: string;
  };
  background?: { theme?: BackgroundTheme; chroma_color?: string; custom_url?: string; custom_type?: string };
  autonomous?: { enabled?: boolean; min_interval_s?: number; max_interval_s?: number; topics?: string[] };
  alerts?: Record<string, string[]>;
  obs?: Record<string, unknown>;
  streamerbot?: Record<string, unknown>;
  llm?: Record<string, unknown>;
  chat_grouping?: Record<string, unknown>;
  [k: string]: unknown;
}

// ────────────────────────────────────────────────────────────────────────────
// Debug telemetry
// ────────────────────────────────────────────────────────────────────────────

export interface MemoryLog {
  event: "stored" | "retrieved" | "forgotten";
  summary: string;
  filePath: string;
  relevance?: number;
  t: number;
}
export interface SkillLog {
  event: "created" | "used" | "improved" | "considered";
  skillName: string;
  description: string;
  t: number;
}
export interface WsLog { dir: "in" | "out"; type: string; t: number }

export interface DebugTelemetry {
  hermes: { backend: string; model: string; latencyMs: number; tokens: number; learningLoop: boolean; memorySystem: string };
  memories: MemoryLog[];
  skills: SkillLog[];
  tts: { engine: string; inferenceMs: number; referenceFile: string; status: string };
  ws: WsLog[];
  totals: { memories: number; skills: number };
}

export type DebugPanelId = "hermes" | "memory" | "skills" | "emotion" | "tts" | "queue" | "websocket" | "performance";

// ────────────────────────────────────────────────────────────────────────────
// Alert popup (transient — set when a streaming event arrives)
// ────────────────────────────────────────────────────────────────────────────

export interface AlertPopup {
  id: string;
  eventType: string;
  username: string;
  motion?: string;
  until: number;
}

// ────────────────────────────────────────────────────────────────────────────
// Store shape
// ────────────────────────────────────────────────────────────────────────────

interface AppState {
  // Connection
  connected: boolean;
  aiBackendLabel: string;
  ttsEngineLabel: string;

  // Avatar live state
  emotion: Emotion;
  emotionIntensity: number;
  currentAction: AnimationName | null;
  actionNonce: number;
  speaking: boolean;
  viseme: Viseme;
  generatingVoice: boolean;
  avatarState: "idle" | "active";
  gaze: { x: number; y: number };
  lastActivity: number;
  confettiUntil: number;

  // VRM avatar
  vrmUrl: string;

  // Camera + dance
  cameraAngle: CameraAngle;
  cameraZoom: number;
  cameraPanX: number;
  cameraPanY: number;
  freeCamera: boolean;
  freeCameraTarget: { theta: number; phi: number; radius: number; panX: number; panY: number };
  isDancing: boolean;
  dancePaused: boolean;
  currentDanceName: string | null;
  transformingUntil: number;

  // Autonomous host state
  autonomousHost: boolean;
  autonomousTopic: string | null;
  autonomousLastTick: number;

  // Scene
  background: BackgroundTheme;
  previousBackground: BackgroundTheme | null;
  chromaColor: string;
  customBackgroundUrl: string | null;
  customBackgroundType: "image" | "video" | null;

  // UI
  overlaysVisible: boolean;
  debugEnabled: boolean;
  debugPanels: Record<DebugPanelId, boolean>;
  alertPopup: AlertPopup | null;

  // Queue
  queue: QueueItem[];
  currentlyPlaying: QueueItem | null;
  queuePaused: boolean;

  // Chat
  messages: ChatMessage[];
  rikumiTyping: boolean;

  // Settings + backend config + telemetry
  settings: Settings;
  backendConfig: BackendConfig;
  telemetry: DebugTelemetry;

  // ── actions ──
  setConnection: (p: Partial<Pick<AppState, "connected" | "aiBackendLabel" | "ttsEngineLabel">>) => void;
  setEmotion: (emotion: Emotion, intensity?: number) => void;
  playAction: (name: AnimationName | string) => void;
  clearAction: () => void;
  setSpeaking: (v: boolean) => void;
  setViseme: (v: Viseme) => void;
  setGeneratingVoice: (v: boolean) => void;
  setAvatarState: (s: AppState["avatarState"]) => void;
  setGaze: (x: number, y: number) => void;
  noteActivity: () => void;
  triggerConfetti: (ms?: number) => void;
  setVrmUrl: (url: string) => void;
  setCameraAngle: (a: CameraAngle) => void;
  cycleCamera: () => void;
  adjustZoom: (delta: number) => void;
  adjustPan: (dx: number, dy: number) => void;
  resetCameraAdjust: () => void;
  setFreeCamera: (on: boolean) => void;
  setDancing: (name: string | null) => void;
  setDancePaused: (v: boolean) => void;
  triggerTransform: (ms?: number) => void;
  setAutonomousHost: (on: boolean) => void;
  setAutonomousTopic: (topic: string | null) => void;
  noteAutonomousTick: () => void;

  setBackground: (t: BackgroundTheme) => void;
  cycleBackground: () => void;
  setChroma: (c: string) => void;
  setCustomBackground: (url: string | null, type?: "image" | "video" | null) => void;

  setOverlays: (v: boolean) => void;
  toggleOverlays: () => void;
  setDebug: (v: boolean) => void;
  toggleDebug: () => void;
  togglePanel: (id: DebugPanelId) => void;
  triggerAlertPopup: (a: { event_type?: string; username?: string; motion?: string; duration_ms?: number }) => void;
  clearAlertPopup: () => void;

  setQueue: (q: QueueItem[]) => void;
  setCurrentlyPlaying: (q: QueueItem | null) => void;
  clearQueue: () => void;
  setQueuePaused: (v: boolean) => void;

  addMessage: (m: ChatMessage) => void;
  clearMessages: () => void;
  setRikumiTyping: (v: boolean) => void;

  updateSettings: (p: Partial<Settings>) => void;

  // Backend config sync — applies a snapshot from the backend (deep-merge).
  applyBackendConfig: (cfg: Record<string, unknown>) => void;
  applyOverlayUpdate: (overlays: Record<string, unknown>) => void;

  // Telemetry helpers
  pushMemoryLog: (m: MemoryLog) => void;
  pushSkillLog: (s: SkillLog) => void;
  pushWsLog: (w: WsLog) => void;
  setHermes: (p: Partial<DebugTelemetry["hermes"]>) => void;
  setTtsInfo: (p: Partial<DebugTelemetry["tts"]>) => void;
}

const DEFAULT_TELEMETRY: DebugTelemetry = {
  hermes: {
    backend: "hermes",
    model: "Hermes-3-Llama-3.1-8B",
    latencyMs: 0,
    tokens: 0,
    learningLoop: true,
    memorySystem: "active",
  },
  memories: [],
  skills: [],
  tts: { engine: "dot-tts", inferenceMs: 0, referenceFile: "/assets/voices/RikumiMita-Short.wav", status: "idle" },
  ws: [],
  totals: { memories: 0, skills: 0 },
};

const DEFAULT_BACKEND_CONFIG: BackendConfig = {
  version: 9,
  tts: {
    engine: "dot-tts",
    edge_voice: "en-US-AnaNeural",
    kokoro_url: "http://localhost:8880",
    kokoro_voice: "af_heart",
    kokoro_speed: 1.0,
    dot_tts_url: "http://localhost:8810",
    reference_audio: "/assets/voices/RikumiMita-Short.wav",
    volume: 1.0,
    muted: false,
  },
  avatar: { current_outfit: "default" },
  camera: { angle: "full", free_camera: false, auto_cycle: false },
  overlays: {
    enabled: false,
    theme: "off",
    show_top_hud: false,
    show_chat: false,
    show_corner_cam: false,
    show_voice_indicator: false,
    show_event_popups: false,
    show_controls_bar: true,
  },
  background: { theme: "transparent" },
  autonomous: { enabled: true, min_interval_s: 45, max_interval_s: 90, topics: [] },
  alerts: {},
  obs: { enabled: false, whitelist: [] },
  streamerbot: { enabled: false, whitelist: [] },
  llm: { backend: "hermes" },
  music: { volume: 0.7, muted: false },
  dances: { enabled: true },
  motions: { enabled: true },
  chat_grouping: { window_ms: 1200, max_group_size: 6 },
};

const cap = <T,>(arr: T[], n: number) => (arr.length > n ? arr.slice(arr.length - n) : arr);

function deepMerge<T extends Record<string, unknown>>(base: T, override: Record<string, unknown>): T {
  const out: Record<string, unknown> = { ...base };
  for (const k of Object.keys(override)) {
    if (out[k] && typeof out[k] === "object" && !Array.isArray(out[k]) && typeof override[k] === "object" && !Array.isArray(override[k])) {
      out[k] = deepMerge(out[k] as Record<string, unknown>, override[k] as Record<string, unknown>);
    } else {
      out[k] = override[k];
    }
  }
  return out as T;
}

export const useStore = create<AppState>()(
  persist(
    (set, get) => ({
      // Connection
      connected: false,
      aiBackendLabel: "hermes",
      ttsEngineLabel: "dot-tts",

      // Avatar — default resting expression keeps her eyes open (shows heterochromia)
      emotion: "tender",
      emotionIntensity: 0.8,
      currentAction: null,
      actionNonce: 0,
      speaking: false,
      viseme: 0,
      generatingVoice: false,
      avatarState: "idle",
      gaze: { x: 0, y: 0 },
      lastActivity: Date.now(),
      confettiUntil: 0,
      vrmUrl: "/assets/models/RikumiMita-O5-H1-N1-S1.vrm",
      cameraAngle: "full",
      cameraZoom: 1,
      cameraPanX: 0,
      cameraPanY: 0,
      freeCamera: false,
      freeCameraTarget: { theta: 0, phi: Math.PI / 2.6, radius: 3.2, panX: 0, panY: 0 },
      isDancing: false,
      dancePaused: false,
      currentDanceName: null,
      transformingUntil: 0,
      autonomousHost: true,
      autonomousTopic: null,
      autonomousLastTick: Date.now(),

      // Scene — default to transparent so the avatar composites cleanly inside OBS.
      background: "transparent",
      previousBackground: null,
      chromaColor: "#00FF00",
      customBackgroundUrl: null,
      customBackgroundType: null,

      // UI
      overlaysVisible: true,
      debugEnabled: false,
      debugPanels: {
        hermes: true,
        memory: true,
        skills: true,
        emotion: true,
        tts: true,
        queue: true,
        websocket: false,
        performance: false,
      },
      alertPopup: null,

      // Queue
      queue: [],
      currentlyPlaying: null,
      queuePaused: false,

      // Chat
      messages: [],
      rikumiTyping: false,

      // Settings + config + telemetry
      settings: DEFAULT_SETTINGS,
      backendConfig: DEFAULT_BACKEND_CONFIG,
      telemetry: DEFAULT_TELEMETRY,

      // ── actions ──
      setConnection: (p) => set((s) => ({ ...s, ...p })),

      setEmotion: (emotion, intensity = 0.8) =>
        set({ emotion, emotionIntensity: intensity, lastActivity: Date.now(), avatarState: "active" }),

      playAction: (name) =>
        set((s) => ({
          currentAction: name as AnimationName,
          actionNonce: s.actionNonce + 1,
          lastActivity: Date.now(),
          avatarState: "active",
        })),

      clearAction: () => set({ currentAction: null }),
      setSpeaking: (v) => set({ speaking: v, lastActivity: v ? Date.now() : get().lastActivity }),
      setViseme: (v) => set({ viseme: v }),
      setGeneratingVoice: (v) => set({ generatingVoice: v }),
      setAvatarState: (avatarState) => set({ avatarState }),
      setGaze: (x, y) => set({ gaze: { x, y } }),
      noteActivity: () => set({ lastActivity: Date.now(), avatarState: "active" }),
      triggerConfetti: (ms = 4000) => set({ confettiUntil: Date.now() + ms }),
      setVrmUrl: (vrmUrl) => set({ vrmUrl }),
      // Changing the camera angle should ONLY change the angle — not reset
      // zoom/pan/freeCamera (which would surprise the user mid-stream). The
      // `resetCameraAdjust` action handles explicit resets.
      setCameraAngle: (cameraAngle) => set({ cameraAngle }),
      cycleCamera: () =>
        set((s) => {
          const order: CameraAngle[] = ["full", "upper", "corner"];
          return { cameraAngle: order[(order.indexOf(s.cameraAngle) + 1) % order.length] };
        }),
      adjustZoom: (delta) => set((s) => ({ cameraZoom: Math.min(2.5, Math.max(0.4, s.cameraZoom + delta)) })),
      adjustPan: (dx, dy) =>
        set((s) => ({
          cameraPanX: Math.min(1, Math.max(-1, s.cameraPanX + dx)),
          cameraPanY: Math.min(1, Math.max(-1, s.cameraPanY + dy)),
        })),
      resetCameraAdjust: () => set({ cameraZoom: 1, cameraPanX: 0, cameraPanY: 0 }),
      setFreeCamera: (on) => set({ freeCamera: on }),
      setDancing: (name) => set({ isDancing: !!name, currentDanceName: name, dancePaused: false }),
      setDancePaused: (dancePaused) => set({ dancePaused }),
      triggerTransform: (ms = 2200) => set({ transformingUntil: Date.now() + ms }),
      setAutonomousHost: (on) => set({ autonomousHost: on }),
      setAutonomousTopic: (autonomousTopic) => set({ autonomousTopic }),
      noteAutonomousTick: () => set({ autonomousLastTick: Date.now() }),

      setBackground: (t) =>
        set((s) => (t === s.background ? s : { previousBackground: s.background, background: t })),
      cycleBackground: () => {
        const s = get();
        const list = BACKGROUND_THEMES.filter((t) => t !== "custom" || s.customBackgroundUrl);
        const idx = list.indexOf(s.background);
        const next = list[(idx + 1) % list.length];
        set({ previousBackground: s.background, background: next });
      },
      setChroma: (c) => set({ chromaColor: c }),
      setCustomBackground: (url, type = "image") =>
        set({ customBackgroundUrl: url, customBackgroundType: url ? type : null }),

      setOverlays: (v) => set({ overlaysVisible: v }),
      toggleOverlays: () => set((s) => ({ overlaysVisible: !s.overlaysVisible })),
      setDebug: (v) => set({ debugEnabled: v }),
      toggleDebug: () => set((s) => ({ debugEnabled: !s.debugEnabled })),
      togglePanel: (id) =>
        set((s) => ({ debugPanels: { ...s.debugPanels, [id]: !s.debugPanels[id] } })),
      triggerAlertPopup: (a) =>
        set({
          alertPopup: {
            id: `alert_${Date.now()}`,
            eventType: a.event_type ?? "event",
            username: a.username ?? "",
            motion: a.motion,
            until: Date.now() + (a.duration_ms ?? 4500),
          },
        }),
      clearAlertPopup: () => set({ alertPopup: null }),

      setQueue: (q) => set({ queue: q }),
      setCurrentlyPlaying: (q) => set({ currentlyPlaying: q }),
      clearQueue: () => set({ queue: [], currentlyPlaying: null }),
      setQueuePaused: (v) => set({ queuePaused: v }),

      addMessage: (m) => set((s) => ({ messages: cap([...s.messages, m], 80) })),
      clearMessages: () => set({ messages: [] }),
      setRikumiTyping: (v) => set({ rikumiTyping: v }),

      updateSettings: (p) => set((s) => ({ settings: { ...s.settings, ...p } })),

      applyBackendConfig: (cfg) =>
        set((s) => {
          const merged = deepMerge(s.backendConfig, cfg);
          // Side-effects: apply camera / background / overlay changes that come
          // down from the backend so the UI reflects them immediately.
          const side: Partial<AppState> = {};
          if (merged.camera?.angle) side.cameraAngle = merged.camera.angle;
          if (typeof merged.camera?.free_camera === "boolean") side.freeCamera = merged.camera.free_camera;
          if (merged.background?.theme) side.background = merged.background.theme;
          if (merged.background?.chroma_color) side.chromaColor = merged.background.chroma_color;
          if (typeof merged.autonomous?.enabled === "boolean") side.autonomousHost = merged.autonomous.enabled;
          return { backendConfig: merged, ...side };
        }),

      applyOverlayUpdate: (overlays) =>
        set((s) => ({
          backendConfig: deepMerge(s.backendConfig, { overlays }),
        })),

      pushMemoryLog: (m) =>
        set((s) => ({ telemetry: { ...s.telemetry, memories: cap([...s.telemetry.memories, m], 5) } })),
      pushSkillLog: (sk) =>
        set((s) => ({ telemetry: { ...s.telemetry, skills: cap([...s.telemetry.skills, sk], 6) } })),
      pushWsLog: (w) =>
        set((s) => ({ telemetry: { ...s.telemetry, ws: cap([...s.telemetry.ws, w], 40) } })),
      setHermes: (p) =>
        set((s) => ({ telemetry: { ...s.telemetry, hermes: { ...s.telemetry.hermes, ...p } } })),
      setTtsInfo: (p) =>
        set((s) => ({ telemetry: { ...s.telemetry, tts: { ...s.telemetry.tts, ...p } } })),
    }),
    {
      name: "rikumimita-state-v3",
      storage: createJSONStorage(() => localStorage),
      // Persist only durable UI prefs. The backend owns all the substantive
      // config; we just persist what the user picked locally.
      partialize: (s) => ({
        settings: s.settings,
        backendConfig: s.backendConfig, // persist TTS/camera/overlay/etc config
        chromaColor: s.chromaColor,
        debugPanels: s.debugPanels,
        cameraAngle: s.cameraAngle,
        cameraZoom: s.cameraZoom,
        cameraPanX: s.cameraPanX,
        cameraPanY: s.cameraPanY,
        freeCamera: s.freeCamera,
        background: s.background,
        messages: cap(s.messages, 50),
      }),
      version: 5,
      migrate: (persisted: any, _version: number) => {
        if (!persisted || typeof persisted !== "object") return persisted;
        if (persisted.settings) {
          delete persisted.settings.showStreamDeck;
          delete persisted.settings.sailorMoonTransform;
          delete persisted.settings.cameraMode;
        }
        return persisted;
      },
    }
  )
);
