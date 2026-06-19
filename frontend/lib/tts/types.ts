import type { Emotion, Viseme } from "@/lib/types";

export interface TtsSpeakOptions {
  emotion: Emotion;
  volume: number; // 0..1 (master)
  muted: boolean;
  /** Preferred Web Speech voice name (browser). */
  voiceName?: string;
  onStart?: () => void;
  onEnd?: () => void;
  /** Lip-sync: called frequently with the current mouth viseme (0/1/2). */
  onViseme?: (v: Viseme) => void;
}

export interface SpeakHandle {
  /** Resolves when playback finishes (or is cancelled). */
  done: Promise<void>;
  /** Stop immediately. */
  cancel: () => void;
}

export interface TTSEngine {
  readonly id: string;
  readonly label: string;
  isAvailable(): boolean;
  speak(text: string, opts: TtsSpeakOptions): SpeakHandle;
  cancelAll(): void;
}

/**
 * Per-emotion voice modulation (Feature 4 table). `volume` is a multiplier on the
 * master volume. Web Speech exposes pitch/rate/volume; richer engines (VibeVoice/
 * Qwen3) will map these same intents to their own params behind RemoteTTS.
 */
export const EMOTION_VOICE: Record<Emotion, { pitch: number; rate: number; volume: number }> = {
  happy: { pitch: 1.15, rate: 1.08, volume: 1.0 },
  sad: { pitch: 0.85, rate: 0.9, volume: 0.8 },
  excited: { pitch: 1.32, rate: 1.18, volume: 1.0 },
  goth: { pitch: 0.9, rate: 0.95, volume: 1.0 },
  thinking: { pitch: 1.0, rate: 0.88, volume: 0.85 },
  tender: { pitch: 1.0, rate: 0.9, volume: 0.78 },
  shy: { pitch: 1.12, rate: 0.95, volume: 0.82 },
  playful: { pitch: 1.22, rate: 1.12, volume: 1.0 },
  surprised: { pitch: 1.35, rate: 1.15, volume: 1.0 },
  grateful: { pitch: 1.05, rate: 0.98, volume: 0.95 },
};

export function amplitudeToViseme(amp: number): Viseme {
  if (amp > 0.18) return 2;
  if (amp > 0.06) return 1;
  return 0;
}
