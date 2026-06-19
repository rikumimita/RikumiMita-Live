/**
 * Shared types for Rikumi Mita's frontend.
 *
 * The WebSocket message shapes here mirror Feature 6 of app_specs.md exactly, so the
 * future Python backend can be dropped in with no frontend changes. In Pass 1 these same
 * types are produced/consumed by the in-process MockBackend (see lib/backend).
 */

// ────────────────────────────────────────────────────────────────────────────
// Core enums (kept as const arrays so UIs can iterate them)
// ────────────────────────────────────────────────────────────────────────────

export const EMOTIONS = [
  "happy",
  "sad",
  "excited",
  "goth",
  "thinking",
  "tender",
  "shy",
  "playful",
  "surprised",
  "grateful",
] as const;
export type Emotion = (typeof EMOTIONS)[number];

export const PRIORITIES = ["low", "normal", "high", "critical"] as const;
export type Priority = (typeof PRIORITIES)[number];

/** Named one-shot animations (TTS `animation=` + Stream-Deck actions). */
export const ANIMATIONS = [
  "wave",
  "dance",
  "clap",
  "bounce",
  "nod",
  "wink",
  "bow",
  "goth_stance",
  "heart_hands",
  "surprise",
  "sleep",
  "wake",
  "laugh",
  "play_music",
  "custom",
] as const;
export type AnimationName = (typeof ANIMATIONS)[number];

export const PLATFORMS = ["twitch", "discord", "youtube", "kick", "tiktok", "custom"] as const;
export type Platform = (typeof PLATFORMS)[number];

export const BACKGROUND_THEMES = [
  "transparent",
  "bedroom",
  "studio",
  "goth",
  "cozy",
  "neon",
  "greenscreen",
  "custom",
] as const;
export type BackgroundTheme = (typeof BACKGROUND_THEMES)[number];

/** Overlay themes — 'off' means overlays disabled (default for OBS). */
export const OVERLAY_THEMES = ["off", "cute", "goth", "cozy", "neon"] as const;
export type OverlayTheme = (typeof OVERLAY_THEMES)[number];

export const STREAMING_EVENT_TYPES = [
  "new_subscriber",
  "resubscriber",
  "gift_sub",
  "mass_gift_sub",
  "new_follower",
  "raid",
  "donation",
  "hype_train_start",
  "hype_train_level_up",
  "channel_point_redemption",
  "first_chatter",
  "user_return",
] as const;
export type StreamingEventType = (typeof STREAMING_EVENT_TYPES)[number];

/** Visemes for lip-sync: 0 = closed, 1 = half-open, 2 = fully open. */
export type Viseme = 0 | 1 | 2;

/**
 * Camera framings.
 * - `full`    → entire body visible (default streamer shot)
 * - `upper`   → mid-section to head closeup (the "talking head" cam)
 * - `corner`  → small bottom-right inset cam (facecam style — note: the Stage
 *               actually composites this as an inset over the main cam, see Stage.tsx)
 */
export const CAMERA_ANGLES = ["full", "upper", "corner"] as const;
export type CameraAngle = (typeof CAMERA_ANGLES)[number];

// ────────────────────────────────────────────────────────────────────────────
// TTS trigger — the contract between "Hermes" output and the avatar/voice
// Format: [TTS:emotion=,priority=,animation=,lip_sync=,interrupt=]text[/TTS]
// ────────────────────────────────────────────────────────────────────────────

export interface TtsTrigger {
  emotion: Emotion;
  priority: Priority;
  animation?: AnimationName;
  lipSync: boolean;
  interrupt: boolean;
  text: string;
}

// ────────────────────────────────────────────────────────────────────────────
// Chat
// ────────────────────────────────────────────────────────────────────────────

export interface ChatMessage {
  id: string;
  role: "user" | "rikumi";
  text: string;
  emotion?: Emotion;
  animation?: AnimationName;
  username?: string;
  platform?: Platform;
  timestamp: number;
  /** Debug-only metadata surfaced from the backend response. */
  memoriesRetrieved?: number;
  skillsUsed?: string[];
}

// ────────────────────────────────────────────────────────────────────────────
// Streaming events
// ────────────────────────────────────────────────────────────────────────────

export interface StreamingEvent {
  event_type: StreamingEventType;
  platform: Platform;
  username: string;
  data: Record<string, unknown>;
}

export interface QueueItem {
  id: string;
  kind: "streaming_event" | "tts" | "chat";
  eventType?: StreamingEventType;
  username?: string;
  platform?: Platform;
  priority: Priority;
  text: string;
  emotion: Emotion;
  animation?: AnimationName;
  interrupt: boolean;
  durationMs: number;
  status: "queued" | "playing" | "complete";
  memoriesUsed?: string[];
}

// ────────────────────────────────────────────────────────────────────────────
// WebSocket API — Client → Backend (Feature 6 "Incoming Messages")
// ────────────────────────────────────────────────────────────────────────────

export type ClientToBackend =
  | { type: "chat"; message: string; session_id?: string; platform?: Platform; username?: string }
  | { type: "action"; action: AnimationName | string; duration_ms?: number }
  | { type: "set_emotion"; emotion: Emotion; intensity?: number }
  | { type: "set_background"; theme: BackgroundTheme }
  | { type: "set_camera"; angle: CameraAngle }
  | { type: "set_free_camera"; enabled: boolean }
  | { type: "play_dance"; dance: string }
  | { type: "stop_dance" }
  | { type: "autonomous_host"; enabled: boolean }
  | { type: "overlay_update"; config: Record<string, unknown> }
  | { type: "debug"; command: "toggle" | "status" | "dump_memories" | "dump_skills" | "trigger_learning" }
  | { type: "toggle_overlays" }
  | {
      type: "tts";
      text: string;
      emotion?: Emotion;
      priority?: Priority;
      animation?: AnimationName;
      lip_sync?: boolean;
      interrupt?: boolean;
    }
  | {
      type: "streaming_event";
      event_type: StreamingEventType;
      data: Record<string, unknown>;
      platform?: Platform;
      username?: string;
    }
  | {
      type: "queue_action";
      command: "skip_current" | "clear_queue" | "pause_queue" | "resume_queue";
      params?: Record<string, unknown>;
    };

// ────────────────────────────────────────────────────────────────────────────
// WebSocket API — Backend → Client (Feature 6 "Outgoing Messages")
// ────────────────────────────────────────────────────────────────────────────

export type BackendToClient =
  | {
      type: "chat_response";
      text: string;
      emotion: Emotion;
      audio_base64?: string;
      session_id?: string;
      platform?: Platform;
      username?: string;
      memories_retrieved?: number;
      skills_used?: string[];
    }
  | {
      type: "tts_event";
      text: string;
      emotion: Emotion;
      audio_base64?: string;
      animation?: AnimationName;
      duration_ms: number;
      status: "playing" | "queued" | "complete";
    }
  | {
      type: "streaming_event_response";
      event_type: StreamingEventType;
      username: string;
      text: string;
      emotion: Emotion;
      audio_base64?: string;
      animation?: AnimationName;
      duration_ms: number;
      queue_position: number;
      memories_used?: string[];
    }
  | {
      /** Autonomous host heartbeat — backend pushes this when she should speak
       *  on her own (e.g. fill chat silence, react to no activity, start a topic).
       *  Carries a Hermes-generated line that the runtime enqueues like a normal TTS.
       *  The `topic` field is metadata for the UI / debug panel. */
      type: "autonomous_tick";
      text: string;
      emotion: Emotion;
      animation?: AnimationName;
      topic?: string;
      audio_base64?: string;
      duration_ms: number;
    }
  | { type: "emotion_change"; emotion: Emotion; intensity: number }
  | { type: "action_complete"; action: AnimationName | string }
  | {
      /** Backend pushed an action trigger (e.g. a random motion picked from
       *  the alerts list for a streaming event). The avatar should play it. */
      type: "action_trigger";
      action: string;
      event_type?: string;
    }
  | {
      /** A new chat message arrived via the REST API or another source.
       *  Display it in the built-in chat panel (with platform icon + username). */
      type: "chat_incoming";
      timestamp: string;
      platform: Platform;
      username: string;
      text: string;
    }
  | {
      /** Backend updated the overlays (e.g. alert popup, hide/show element).
       *  The frontend applies the partial overlay config update. */
      type: "overlay_update";
      overlay?: string;
      overlays?: Record<string, unknown>;
      event_type?: string;
      username?: string;
      motion?: string;
      duration_ms?: number;
    }
  | {
      /** Backend updated the JSON config — frontend should re-read settings. */
      type: "config_update";
      path?: string;
      value?: unknown;
      config?: Record<string, unknown>;
    }
  | {
      /** Backend swapped the VRM outfit — reload the avatar from vrm_path. */
      type: "outfit_swap";
      outfit: string;
      vrm_path: string;
    }
  | { type: "play_dance"; dance: string }
  | { type: "stop_dance" }
  | {
      type: "memory_event";
      event: "stored" | "retrieved" | "forgotten";
      memory_id: string;
      summary: string;
      file_path: string;
    }
  | { type: "skill_event"; event: "created" | "used" | "improved"; skill_name: string; description: string }
  | {
      type: "queue_status";
      pending: number;
      currently_playing: string | null;
      next_up: string | null;
      queue: QueueItem[];
    }
  | {
      type: "status";
      connected: boolean;
      ai_backend: string;
      tts_engine: string;
      current_emotion: Emotion;
      debug_mode: boolean;
      overlay_visible: boolean;
      output_mode: string;
      queue_depth: number;
      streaming_mode: boolean;
      memory_system: string;
      total_memories: number;
      total_skills: number;
      active_platforms: Platform[];
      autonomous_host_enabled?: boolean;
      config?: Record<string, unknown>;
    };
