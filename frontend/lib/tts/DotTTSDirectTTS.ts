import { clamp } from "@/lib/utils";
import { LipSyncAnalyser } from "./lipsync";
import { EMOTION_VOICE, type SpeakHandle, type TtsSpeakOptions } from "./types";

/**
 * Frontend-side Dot-TTS — calls the Dot-TTS server directly via HTTP.
 *
 * Dot-TTS uses the dots.tts-soar model for TRUE voice cloning from a reference
 * audio file. The reference audio is already mounted in the Dot-TTS Docker
 * container at /data/reference/ (from ./assets/voices). The server auto-loads
 * it on first synth call — no upload needed from the frontend.
 *
 * API:
 *   POST /v1/audio/speech  — OpenAI-compatible TTS with voice cloning
 *   GET  /health           — liveness probe
 *
 * Requires GPU. Falls back to Web Speech if the server is unreachable.
 */
export class DotTTSDirectTTS {
  readonly id = "dot-tts-direct";
  readonly label = "Dot-TTS (voice cloning)";

  private audio: HTMLAudioElement | null = null;
  private analyser: LipSyncAnalyser | null = null;
  private ttsUrl: string = "http://localhost:8810";
  private referenceAudio: string | null = null;
  private serverChecked: boolean = false;
  private serverAvailable: boolean = false;

  setConfig(url: string, referenceAudio: string | null) {
    const newUrl = url.replace(/\/$/, "");
    if (newUrl !== this.ttsUrl) {
      this.ttsUrl = newUrl;
      this.serverChecked = false;
      this.serverAvailable = false;
    }
    this.referenceAudio = referenceAudio;
  }

  isAvailable(): boolean {
    return typeof window !== "undefined" && typeof fetch !== "undefined";
  }

  /** Quick health check to see if the Dot-TTS server is reachable. */
  private async checkServer(): Promise<boolean> {
    if (this.serverChecked) return this.serverAvailable;
    try {
      const resp = await fetch(`${this.ttsUrl}/health`, { signal: AbortSignal.timeout(3000) });
      this.serverAvailable = resp.ok;
      if (resp.ok) {
        const data = await resp.json();
        console.log("[DotTTS] server healthy:", data);
      }
    } catch {
      this.serverAvailable = false;
      console.warn("[DotTTS] server not reachable at", this.ttsUrl);
    }
    this.serverChecked = true;
    return this.serverAvailable;
  }

  async speak(text: string, opts: TtsSpeakOptions): Promise<SpeakHandle> {
    this.cancel();
    const cleanText = text.trim();
    if (!cleanText) {
      opts.onStart?.();
      opts.onEnd?.();
      return { done: Promise.resolve(), cancel: () => {} };
    }

    // Check server health first (cached after first check)
    const available = await this.checkServer();
    if (!available) {
      throw new Error(`Dot-TTS server not reachable at ${this.ttsUrl}`);
    }

    // The Dot-TTS server already has the reference audio mounted at
    // /data/reference/ (from ./assets/voices in docker-compose). It auto-loads
    // the reference on first synth call. No upload needed from the frontend.
    //
    // Call the OpenAI-compatible synth endpoint.
    const body: Record<string, unknown> = {
      model: "dot-tts",
      input: cleanText,
      voice: "rikumi",
      response_format: "wav",
    };

    let audioBlob: Blob;
    try {
      const resp = await fetch(`${this.ttsUrl}/v1/audio/speech`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!resp.ok) {
        const errText = await resp.text().catch(() => "");
        throw new Error(`Dot-TTS returned ${resp.status}: ${errText}`);
      }
      audioBlob = await resp.blob();
      console.log("[DotTTS] synth OK, audio size:", audioBlob.size, "bytes");
    } catch (e) {
      console.warn("[DotTTS] synth failed:", e);
      throw e;
    }

    // Play the audio with lip-sync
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
      setTimeout(() => opts.onViseme?.(0), 50);
      opts.onEnd?.();
      resolveDone();
    };

    audio.onplaying = () => {
      opts.onStart?.();
      if (opts.onViseme) {
        const analyser = new LipSyncAnalyser();
        this.analyser = analyser;
        analyser.attach(audio, opts.onViseme);
      }
    };
    audio.onended = finish;
    audio.onerror = finish;

    void audio.play().catch(() => {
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

let _dotTtsInstance: DotTTSDirectTTS | null = null;
export function getDotTTS(): DotTTSDirectTTS {
  if (!_dotTtsInstance) _dotTtsInstance = new DotTTSDirectTTS();
  return _dotTtsInstance;
}
