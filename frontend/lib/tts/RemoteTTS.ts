import { clamp } from "@/lib/utils";
import { LipSyncAnalyser } from "./lipsync";
import { EMOTION_VOICE, type SpeakHandle, type TtsSpeakOptions } from "./types";

/**
 * Plays audio produced by the real backend (VibeVoice / Qwen3 / Kokoro) delivered
 * as base64 over the WebSocket `tts_event`/`*_response` messages, and runs TRUE
 * lip-sync via Web Audio amplitude analysis. Unused in Pass 1 (the mock makes no
 * audio) but ready the moment a backend supplies `audio_base64`.
 */
export class RemoteTTS {
  readonly id = "remote";
  readonly label = "Backend TTS (audio)";
  private audio: HTMLAudioElement | null = null;
  private analyser: LipSyncAnalyser | null = null;

  playBase64(
    base64: string,
    mime: string,
    opts: TtsSpeakOptions
  ): SpeakHandle {
    this.cancel();
    const audio = new Audio(`data:${mime};base64,${base64}`);
    const mod = EMOTION_VOICE[opts.emotion];
    audio.volume = opts.muted ? 0 : clamp(opts.volume * mod.volume, 0, 1);
    this.audio = audio;

    const analyser = new LipSyncAnalyser();
    this.analyser = analyser;

    let resolveDone!: () => void;
    const done = new Promise<void>((r) => (resolveDone = r));
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      analyser.detach();
      setTimeout(() => opts.onViseme?.(0), 50);
      opts.onEnd?.();
      resolveDone();
    };

    // Use 'playing' event (fires when audio ACTUALLY starts, after buffering)
    // instead of 'play' (fires immediately, before sound is audible).
    audio.onplaying = () => {
      opts.onStart?.();
      if (opts.onViseme) analyser.attach(audio, opts.onViseme);
    };
    audio.onended = finish;
    audio.onerror = finish;

    void audio.play().catch(finish);

    return {
      done,
      cancel: () => {
        try {
          audio.pause();
        } catch {
          /* ignore */
        }
        finish();
      },
    };
  }

  cancel(): void {
    if (this.audio) {
      try {
        this.audio.pause();
      } catch {
        /* ignore */
      }
      this.audio = null;
    }
    this.analyser?.detach();
    this.analyser = null;
  }
}
