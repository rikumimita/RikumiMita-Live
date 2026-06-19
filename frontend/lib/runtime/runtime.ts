import { createBackend, type BackendClient } from "@/lib/backend";
import { useStore } from "@/lib/store/useStore";
import { speakItem, cancelAllTts, primeVoices } from "@/lib/tts";
import type {
  AnimationName,
  BackendToClient,
  CameraAngle,
  Emotion,
  Platform,
  Priority,
  QueueItem,
  StreamingEvent,
} from "@/lib/types";
import { uid, estimateSpeechDurationMs } from "@/lib/utils";
import { fetchDances } from "@/lib/vrm/dances";
import { generateLocalReply } from "@/lib/persona/persona";

const PRIORITY_RANK: Record<Priority, number> = { critical: 3, high: 2, normal: 1, low: 0 };

/** Map a streaming-event type to its queue priority + interrupt behaviour. */
function eventMeta(type: string): { priority: Priority; interrupt: boolean } {
  switch (type) {
    case "mass_gift_sub":
      return { priority: "critical", interrupt: true };
    case "new_subscriber":
    case "resubscriber":
    case "gift_sub":
    case "raid":
    case "donation":
    case "hype_train_start":
    case "user_return":
      return { priority: "high", interrupt: false };
    default:
      return { priority: "normal", interrupt: false };
  }
}

interface PlayItem {
  id: string;
  kind: "chat" | "tts" | "streaming_event";
  text: string;
  emotion: Emotion;
  animation?: AnimationName | string;
  audioBase64?: string;
  audioMime?: string;
  lipSync: boolean;
  priority: Priority;
  interrupt: boolean;
  durationMs: number;
  eventType?: string;
  username?: string;
  memoriesUsed?: string[];
}

const toQueueItem = (p: PlayItem, status: QueueItem["status"]): QueueItem => ({
  id: p.id,
  kind: p.kind,
  eventType: p.eventType as QueueItem["eventType"],
  username: p.username,
  priority: p.priority,
  text: p.text,
  emotion: p.emotion,
  animation: p.animation as QueueItem["animation"],
  interrupt: p.interrupt,
  durationMs: p.durationMs,
  status,
  memoriesUsed: p.memoriesUsed,
});

/**
 * The single client-side runtime. Owns the backend WebSocket connection, the
 * playback queue, and the speak→animate loop. The backend owns the autonomous
 * host loop, chat grouping, Hermes calls, OBS / Streamer.bot integration, and
 * the JSON config — this runtime just plays back whatever the backend pushes.
 */
class RikumiRuntime {
  private client: BackendClient | null = null;
  private unsub: (() => void) | null = null;
  private queue: PlayItem[] = [];
  private processing = false;
  private currentHandle: { cancel: () => void } | null = null;
  private initialized = false;

  async init() {
    if (this.initialized) return;
    this.initialized = true;
    primeVoices();

    const client = await createBackend();
    this.client = client;
    this.unsub = client.on((msg) => this.onMessage(msg));

    useStore.getState().setConnection({
      connected: client.isConnected(),
      aiBackendLabel: "hermes",
      ttsEngineLabel: "edge",
    });
    useStore.getState().pushWsLog({ dir: "out", type: `connect:websocket`, t: Date.now() });
  }

  teardown() {
    this.unsub?.();
    this.client?.disconnect();
    this.queue = [];
    this.processing = false;
    this.currentHandle = null;
    this.initialized = false;
    cancelAllTts();
  }

  // ── message handling ──
  private onMessage(msg: BackendToClient) {
    const s = useStore.getState();
    s.pushWsLog({ dir: "in", type: msg.type, t: Date.now() });

    switch (msg.type) {
      case "status": {
        s.setConnection({
          connected: msg.connected,
          aiBackendLabel: msg.ai_backend,
          ttsEngineLabel: msg.tts_engine,
        });
        s.setHermes({ backend: msg.ai_backend, memorySystem: msg.memory_system });
        if (msg.config) {
          // Apply the backend's full config snapshot to the local store.
          s.applyBackendConfig(msg.config as Record<string, unknown>);
        }
        if (typeof msg.autonomous_host_enabled === "boolean") {
          s.setAutonomousHost(msg.autonomous_host_enabled);
        }
        break;
      }

      case "config_update": {
        // Backend updated its JSON config (e.g. via REST API or WS overlay_update).
        if (msg.config) s.applyBackendConfig(msg.config as Record<string, unknown>);
        break;
      }

      case "outfit_swap": {
        // Backend swapped the VRM outfit — reload the avatar from the new path.
        // Convert the backend path to a URL the browser can fetch. The assets
        // are served from the backend's /assets mount (or the local /assets dir).
        s.setVrmUrl(_assetUrl(msg.vrm_path));
        break;
      }

      case "chat_incoming": {
        // A chat message arrived via the REST API or another source. Display it
        // in the built-in chat panel — do NOT trigger TTS (the backend handles
        // the response and will push a chat_response separately).
        s.addMessage({
          id: uid("msg"),
          role: "user",
          text: msg.text,
          username: msg.username,
          platform: msg.platform,
          timestamp: Date.now(),
        });
        break;
      }

      case "chat_response":
        s.setRikumiTyping(false);
        s.setEmotion(msg.emotion, 0.8);
        s.addMessage({
          id: uid("msg"),
          role: "rikumi",
          text: msg.text,
          emotion: msg.emotion,
          timestamp: Date.now(),
          memoriesRetrieved: msg.memories_retrieved,
          skillsUsed: msg.skills_used,
        });
        s.setHermes({ latencyMs: 400 + Math.round(Math.random() * 500), tokens: msg.text.length });
        break;

      case "tts_event":
        s.setTtsInfo({ status: "playing", inferenceMs: msg.audio_base64 ? 280 : 0 });
        this.enqueue({
          id: uid("play"),
          kind: "tts",
          text: msg.text,
          emotion: msg.emotion,
          animation: msg.animation,
          audioBase64: msg.audio_base64,
          lipSync: true,
          priority: "normal",
          interrupt: false,
          durationMs: msg.duration_ms,
        });
        break;

      case "streaming_event_response": {
        const meta = eventMeta(msg.event_type);
        if (meta.priority === "critical") s.triggerConfetti(4500);
        s.setEmotion(msg.emotion, 0.9);
        s.addMessage({
          id: uid("msg"),
          role: "rikumi",
          text: msg.text,
          emotion: msg.emotion,
          username: msg.username,
          timestamp: Date.now(),
          memoriesRetrieved: msg.memories_used?.length,
        });
        this.enqueue({
          id: uid("play"),
          kind: "streaming_event",
          text: msg.text,
          emotion: msg.emotion,
          animation: msg.animation,
          audioBase64: msg.audio_base64,
          lipSync: true,
          priority: meta.priority,
          interrupt: meta.interrupt,
          durationMs: msg.duration_ms,
          eventType: msg.event_type,
          username: msg.username,
          memoriesUsed: msg.memories_used,
        });
        break;
      }

      case "action_trigger": {
        // Backend pushed a motion trigger (e.g. a random motion picked from the
        // alerts list for a streaming event). Play it as a one-shot action.
        s.playAction(msg.action as AnimationName);
        break;
      }

      case "autonomous_tick": {
        s.noteAutonomousTick();
        if (msg.topic) s.setAutonomousTopic(msg.topic);
        s.setEmotion(msg.emotion, 0.8);
        s.addMessage({
          id: uid("msg"),
          role: "rikumi",
          text: msg.text,
          emotion: msg.emotion,
          timestamp: Date.now(),
        });
        this.enqueue({
          id: uid("play"),
          kind: "tts",
          text: msg.text,
          emotion: msg.emotion,
          animation: msg.animation,
          audioBase64: msg.audio_base64,
          lipSync: true,
          priority: "normal",
          interrupt: false,
          durationMs: msg.duration_ms,
        });
        break;
      }

      case "overlay_update": {
        // Backend updated an overlay element (e.g. alert popup, hide/show).
        // The store handles applying the partial overlay config.
        if (msg.overlays) s.applyOverlayUpdate(msg.overlays);
        if (msg.overlay === "alert_popup") s.triggerAlertPopup(msg);
        break;
      }

      case "play_dance":
        s.setDancing(msg.dance);
        break;

      case "stop_dance":
        s.setDancing(null);
        break;

      case "emotion_change":
        s.setEmotion(msg.emotion, msg.intensity);
        break;

      case "memory_event":
        s.pushMemoryLog({
          event: msg.event,
          summary: msg.summary,
          filePath: msg.file_path,
          relevance: 0.6 + Math.random() * 0.4,
          t: Date.now(),
        });
        break;

      case "skill_event":
        s.pushSkillLog({ event: msg.event, skillName: msg.skill_name, description: msg.description, t: Date.now() });
        break;

      case "action_complete":
      case "queue_status":
        break;
    }
  }

  // ── playback queue ──
  private syncQueueToStore() {
    const s = useStore.getState();
    s.setQueue(this.queue.map((p) => toQueueItem(p, "queued")));
  }

  private enqueue(item: PlayItem) {
    if (item.interrupt && item.priority === "critical" && this.processing) {
      this.queue.unshift(item);
      this.currentHandle?.cancel();
    } else {
      this.queue.push(item);
      this.queue.sort((a, b) => PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority]);
    }
    this.syncQueueToStore();
    void this.process();
  }

  private async process() {
    if (this.processing) return;
    const s = () => useStore.getState();
    while (this.queue.length) {
      if (s().queuePaused) return;
      const item = this.queue.shift()!;
      this.processing = true;
      s().setCurrentlyPlaying(toQueueItem(item, "playing"));
      this.syncQueueToStore();
      s().setEmotion(item.emotion, 0.9);
      if (item.animation) s().playAction(item.animation as AnimationName);

      const tts = (s().backendConfig.tts ?? {}) as Record<string, unknown>;
      const volume = (tts.volume as number) ?? 1;
      const muted = (tts.muted as boolean) ?? false;
      const ttsVoiceName = s().settings.ttsVoiceName;
      s().setSpeaking(true);
      await new Promise<void>((resolve) => {
        const handle = speakItem(
          {
            text: item.text,
            emotion: item.emotion,
            audioBase64: item.audioBase64,
            audioMime: item.audioMime,
            lipSync: item.lipSync,
          },
          {
            volume,
            muted,
            voiceName: ttsVoiceName,
            onViseme: (v) => s().setViseme(v),
            onEnd: () => resolve(),
          }
        );
        this.currentHandle = handle;
        const fallback = setTimeout(resolve, item.durationMs + 4000);
        void handle.done.finally(() => clearTimeout(fallback));
      });

      this.currentHandle = null;
      s().setSpeaking(false);
      s().setViseme(0);
      s().setTtsInfo({ status: "idle" });
    }
    this.processing = false;
    useStore.getState().setCurrentlyPlaying(null);
    this.syncQueueToStore();
  }

  // ── public API ──

  sendChat(text: string, username = "You", platform: Platform = "custom") {
    const s = useStore.getState();
    s.addMessage({ id: uid("msg"), role: "user", text, username, platform, timestamp: Date.now() });
    s.setRikumiTyping(true);
    s.noteActivity();

    // If the backend is connected, send via WS. The backend will respond with
    // chat_response + tts_event messages that drive the avatar.
    if (s.connected) {
      const ts = new Date().toLocaleTimeString("en-US", { hour12: false });
      const line = `[${ts}] [${platform}] [${username}]: ${text}`;
      this.client?.send({ type: "chat", message: line, platform, username });
      return;
    }

    // No backend — generate a local canned response + speak it directly.
    // This keeps the stream alive even without Hermes/Kokoro running.
    const thinkTime = 600 + Math.random() * 600;
    setTimeout(() => {
      const reply = generateLocalReply(text);
      const st = useStore.getState();
      st.setRikumiTyping(false);
      st.setEmotion(reply.emotion, 0.8);
      st.addMessage({
        id: uid("msg"),
        role: "rikumi",
        text: reply.text,
        emotion: reply.emotion,
        timestamp: Date.now(),
      });
      // Enqueue for TTS playback (Kokoro direct / Web Speech / silent)
      this.enqueue({
        id: uid("play"),
        kind: "tts",
        text: reply.text,
        emotion: reply.emotion,
        animation: reply.animation,
        lipSync: true,
        priority: "normal",
        interrupt: false,
        durationMs: estimateSpeechDurationMs(reply.text),
      });
    }, thinkTime);
  }

  fireEvent(evt: StreamingEvent) {
    useStore.getState().noteActivity();
    this.client?.send({
      type: "streaming_event",
      event_type: evt.event_type,
      data: evt.data,
      platform: evt.platform,
      username: evt.username,
    });
  }

  directTts(text: string, emotion: Emotion = "happy", animation?: AnimationName, priority: Priority = "normal") {
    // If backend connected, send via WS
    if (useStore.getState().connected) {
      this.client?.send({ type: "tts", text, emotion, animation, priority });
      return;
    }
    // No backend — enqueue locally for Kokoro direct / Web Speech playback
    this.enqueue({
      id: uid("play"),
      kind: "tts",
      text,
      emotion,
      animation,
      lipSync: true,
      priority,
      interrupt: false,
      durationMs: estimateSpeechDurationMs(text),
    });
  }

  doAction(action: AnimationName) {
    const s = useStore.getState();
    if (action === "dance") {
      this.playDance();
      return;
    }
    s.playAction(action);
    const mood: Partial<Record<AnimationName, Emotion>> = {
      goth_stance: "goth",
      heart_hands: "tender",
      laugh: "playful",
      play_music: "excited",
      bow: "grateful",
      surprise: "surprised",
    };
    if (mood[action]) s.setEmotion(mood[action]!, 0.85);
    this.client?.send({ type: "action", action });
  }

  setEmotion(emotion: Emotion, intensity = 0.85) {
    useStore.getState().setEmotion(emotion, intensity);
    this.client?.send({ type: "set_emotion", emotion, intensity });
  }

  setCamera(angle: CameraAngle) {
    useStore.getState().setCameraAngle(angle);
    // Persist via the backend JSON config so the choice survives reloads.
    fetch("/api/config/camera.angle", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(angle),
    }).catch(() => {});
    useStore.getState().applyBackendConfig({ camera: { angle } });
    this.client?.send({ type: "set_camera", angle });
  }

  setFreeCamera(enabled: boolean) {
    useStore.getState().setFreeCamera(enabled);
    fetch("/api/config/camera.free_camera", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(enabled),
    }).catch(() => {});
    useStore.getState().applyBackendConfig({ camera: { free_camera: enabled } });
    this.client?.send({ type: "set_free_camera", enabled });
  }

  setAutonomousHost(enabled: boolean) {
    useStore.getState().setAutonomousHost(enabled);
    this.client?.send({ type: "autonomous_host", enabled });
  }

  setBackground(theme: string) {
    useStore.getState().setBackground(theme as never);
    this.client?.send({ type: "set_background", theme: theme as never });
  }

  playDance(slug?: string) {
    if (!slug) {
      // Random dance — pick from the runtime-fetched manifest.
      void fetchDances().then((dances) => {
        if (dances.length === 0) return;
        const pick = dances[Math.floor(Math.random() * dances.length)].slug;
        const s = useStore.getState();
        s.noteActivity();
        s.setEmotion("excited", 0.9);
        s.setDancing(pick);
        this.client?.send({ type: "play_dance", dance: pick });
      });
      return;
    }
    // Specific dance — set dancing state locally + notify backend.
    const s = useStore.getState();
    s.noteActivity();
    s.setEmotion("excited", 0.9);
    s.setDancing(slug);
    this.client?.send({ type: "play_dance", dance: slug });
  }

  stopDance() {
    useStore.getState().setDancing(null);
    this.client?.send({ type: "stop_dance" });
  }

  togglePauseDance() {
    const s = useStore.getState();
    if (s.isDancing) s.setDancePaused(!s.dancePaused);
  }

  skipCurrent() {
    this.currentHandle?.cancel();
    this.client?.send({ type: "queue_action", command: "skip_current" });
  }

  clearQueue() {
    this.queue = [];
    this.currentHandle?.cancel();
    useStore.getState().clearQueue();
    this.client?.send({ type: "queue_action", command: "clear_queue" });
  }

  setPaused(paused: boolean) {
    useStore.getState().setQueuePaused(paused);
    this.client?.send({ type: "queue_action", command: paused ? "pause_queue" : "resume_queue" });
    if (!paused) void this.process();
  }
}

/** Map a backend asset path (/assets/...) to a browser-fetchable URL.
 * In dev, /assets/ is served by Next.js's public/ folder. In Docker, the
 * backend serves it (or the asset is baked into the frontend image). */
function _assetUrl(path: string): string {
  if (!path) return "";
  if (path.startsWith("http")) return path;
  // Strip /assets/ prefix — the frontend has its own /assets/ route.
  if (path.startsWith("/assets/")) return path;
  if (path.startsWith("assets/")) return "/" + path;
  return path;
}

export const runtime = new RikumiRuntime();
