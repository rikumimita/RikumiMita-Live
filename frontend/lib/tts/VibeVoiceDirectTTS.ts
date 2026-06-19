import { clamp } from "@/lib/utils";
import { LipSyncAnalyser } from "./lipsync";
import { EMOTION_VOICE, type SpeakHandle, type TtsSpeakOptions } from "./types";

/**
 * Frontend-side VibeVoice TTS — calls the VibeVoice server directly via HTTP.
 *
 * VibeVoice (by Microsoft) supports TRUE voice cloning from a reference audio
 * file. The workflow:
 *   1. Upload Rikumi's reference audio (RikumiMita-Short.wav) once via
 *      POST /upload_audio/ with label "rikumi"
 *   2. For each TTS call, GET /synthesize_speech/?text=...&voice=rikumi
 *   3. The server returns WAV audio bytes synthesized in Rikumi's cloned voice
 *
 * VibeVoice requires a GPU (~8-20GB VRAM). If no GPU is available, it won't
 * start — the frontend falls back to Kokoro (preset voices) or Web Speech.
 */
export class VibeVoiceDirectTTS {
  readonly id = "vibevoice-direct";
  readonly label = "VibeVoice (voice cloning)";

  private audio: HTMLAudioElement | null = null;
  private analyser: LipSyncAnalyser | null = null;
  private vibevoiceUrl: string = "http://localhost:7860";
  private referenceAudio: string | null = null;
  private voiceLabel: string = "rikumi";
  private voiceUploaded: boolean = false;

  setConfig(url: string, referenceAudio: string | null) {
    const newUrl = url.replace(/\/$/, "");
    if (newUrl !== this.vibevoiceUrl) {
      this.vibevoiceUrl = newUrl;
      this.voiceUploaded = false; // reset on URL change
    }
    this.referenceAudio = referenceAudio;
  }

  isAvailable(): boolean {
    return typeof window !== "undefined" && typeof fetch !== "undefined";
  }

  /** Upload the reference audio to VibeVoice for voice cloning (one-time). */
  private async uploadReference(): Promise<boolean> {
    if (this.voiceUploaded) return true;
    if (!this.referenceAudio) return false;
    try {
      // Fetch the reference audio file
      const resp = await fetch(this.referenceAudio);
      if (!resp.ok) return false;
      const blob = await resp.blob();
      const formData = new FormData();
      formData.append("audio_file_label", this.voiceLabel);
      formData.append("file", blob, "reference.wav");
      const uploadResp = await fetch(`${this.vibevoiceUrl}/upload_audio/`, {
        method: "POST",
        body: formData,
      });
      if (!uploadResp.ok) {
        console.warn("[VibeVoice] upload failed:", uploadResp.status);
        return false;
      }
      this.voiceUploaded = true;
      console.log("[VibeVoice] reference audio uploaded, voice label:", this.voiceLabel);
      return true;
    } catch (e) {
      console.warn("[VibeVoice] upload failed:", e);
      return false;
    }
  }

  async speak(text: string, opts: TtsSpeakOptions): Promise<SpeakHandle> {
    this.cancel();
    const cleanText = text.trim();
    if (!cleanText) {
      opts.onStart?.();
      opts.onEnd?.();
      return { done: Promise.resolve(), cancel: () => {} };
    }

    // Upload reference audio first (one-time)
    const hasVoice = await this.uploadReference();
    if (!hasVoice) {
      throw new Error("VibeVoice: could not upload reference audio");
    }

    // Call VibeVoice's synth endpoint
    // GET /synthesize_speech/?text=...&voice=rikumi&speed=1.0
    const params = new URLSearchParams({
      text: cleanText,
      voice: this.voiceLabel,
      speed: "1.0",
    });

    let audioBlob: Blob;
    try {
      const resp = await fetch(`${this.vibevoiceUrl}/synthesize_speech/?${params.toString()}`);
      if (!resp.ok) throw new Error(`VibeVoice returned ${resp.status}`);
      audioBlob = await resp.blob();
    } catch (e) {
      console.warn("[VibeVoice] synth failed, falling back:", e);
      throw e;
    }

    // Play the audio with lip-sync (same timing fix as KokoroDirectTTS)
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

    // Use 'playing' event (fires when audio ACTUALLY starts, after buffering)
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

let _vibevoiceInstance: VibeVoiceDirectTTS | null = null;
export function getVibeVoiceDirect(): VibeVoiceDirectTTS {
  if (!_vibevoiceInstance) _vibevoiceInstance = new VibeVoiceDirectTTS();
  return _vibevoiceInstance;
}
