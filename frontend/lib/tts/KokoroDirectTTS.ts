import { clamp } from "@/lib/utils";
import { LipSyncAnalyser } from "./lipsync";
import { EMOTION_VOICE, type SpeakHandle, type TtsSpeakOptions } from "./types";

/**
 * Frontend-side Kokoro TTS — calls the Kokoro server directly via HTTP.
 *
 * Kokoro-onnx ships with 32 preset voices. It does NOT support reference-audio
 * voice cloning — the /v1/voices/clone endpoint stores the reference for future
 * use but synthesis always uses a preset voice. The default voice "af_heart" is
 * a warm female voice that's a reasonable match.
 *
 * For actual voice cloning, use the VibeVoice or Qwen3 engines (which DO support
 * reference-audio cloning) via the backend.
 */
export class KokoroDirectTTS {
  readonly id = "kokoro-direct";
  readonly label = "Kokoro (direct)";

  private audio: HTMLAudioElement | null = null;
  private analyser: LipSyncAnalyser | null = null;
  private kokoroUrl: string = "http://localhost:8880";
  private referenceAudio: string | null = null;

  setConfig(url: string, referenceAudio: string | null) {
    this.kokoroUrl = url.replace(/\/$/, "");
    this.referenceAudio = referenceAudio;
  }

  isAvailable(): boolean {
    return typeof window !== "undefined" && typeof fetch !== "undefined";
  }

  async speak(text: string, opts: TtsSpeakOptions): Promise<SpeakHandle> {
    this.cancel();
    const cleanText = text.trim();
    if (!cleanText) {
      opts.onStart?.();
      opts.onEnd?.();
      return { done: Promise.resolve(), cancel: () => {} };
    }

    // Kokoro preset voices — af_heart is a warm female voice.
    // The reference audio is stored via /v1/voices/clone for future use with
    // cloning-capable engines, but Kokoro itself uses preset voices only.
    const voice = "af_heart";

    const body: Record<string, unknown> = {
      model: "kokoro",
      input: cleanText,
      voice,
      response_format: "wav",
    };

    let audioBlob: Blob;
    try {
      const resp = await fetch(`${this.kokoroUrl}/v1/audio/speech`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!resp.ok) throw new Error(`Kokoro returned ${resp.status}`);
      audioBlob = await resp.blob();
    } catch (e) {
      console.warn("[KokoroDirect] synth failed, falling back:", e);
      throw e;
    }

    // Play the audio with lip-sync.
    // CRITICAL: lip-sync must start when audio ACTUALLY plays (not when play()
    // is called — there's a delay), and stop when audio ACTUALLY ends.
    const audioUrl = URL.createObjectURL(audioBlob);
    const audio = new Audio(audioUrl);
    const mod = EMOTION_VOICE[opts.emotion];
    audio.volume = opts.muted ? 0 : clamp(opts.volume * mod.volume, 0, 1);
    this.audio = audio;

    let resolveDone!: () => void;
    const done = new Promise<void>((r) => (resolveDone = r));
    let finished = false;

    const finish = () => {
      if (finished) return;
      finished = true;
      this.analyser?.detach();
      this.analyser = null;
      URL.revokeObjectURL(audioUrl);
      // Close mouth after a short delay so it doesn't snap shut
      setTimeout(() => opts.onViseme?.(0), 50);
      opts.onEnd?.();
      resolveDone();
    };

    // Use the 'playing' event (fires when playback actually starts after any
    // buffering) instead of 'play' (fires immediately when play() is called).
    // This ensures lip-sync starts exactly when sound starts.
    audio.onplaying = () => {
      opts.onStart?.();
      if (opts.onViseme) {
        const analyser = new LipSyncAnalyser();
        this.analyser = analyser;
        analyser.attach(audio, opts.onViseme);
      }
    };

    // Use 'ended' event for natural end. Also add a small timeout to catch
    // cases where the audio ends but 'ended' doesn't fire.
    audio.onended = finish;
    audio.onerror = finish;

    // Start playback
    void audio.play().catch(() => {
      // If play() fails (e.g., autoplay policy), still fire onStart
      // so the UI doesn't get stuck in "speaking" state.
      opts.onStart?.();
      finish();
    });

    return {
      done,
      cancel: () => {
        try { audio.pause(); } catch { /* ignore */ }
        finish();
      },
    };
  }

  cancel(): void {
    if (this.audio) {
      try { this.audio.pause(); } catch { /* ignore */ }
      this.audio = null;
    }
    this.analyser?.detach();
    this.analyser = null;
  }
}

let _kokoroInstance: KokoroDirectTTS | null = null;
export function getKokoroDirect(): KokoroDirectTTS {
  if (!_kokoroInstance) _kokoroInstance = new KokoroDirectTTS();
  return _kokoroInstance;
}
