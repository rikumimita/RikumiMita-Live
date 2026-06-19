import { clamp } from "@/lib/utils";
import { SyntheticVisemeDriver } from "./lipsync";
import { EMOTION_VOICE, type SpeakHandle, type TTSEngine, type TtsSpeakOptions } from "./types";

/**
 * Browser-native TTS (the zero-setup default). Maps emotion → pitch/rate/volume
 * per the Feature 4 modulation table, and approximates lip-sync with a synthetic
 * viseme driver (Web Speech exposes no audio stream to analyse). When the real
 * backend provides audio, RemoteTTS replaces this with true amplitude analysis.
 */
export class WebSpeechTTS implements TTSEngine {
  readonly id = "webspeech";
  readonly label = "Web Speech (browser)";
  private preferred: SpeechSynthesisVoice | null = null;

  isAvailable(): boolean {
    return typeof window !== "undefined" && "speechSynthesis" in window;
  }

  private pickVoice(voiceName?: string): SpeechSynthesisVoice | undefined {
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return undefined;
    if (voiceName) {
      const chosen = voices.find((v) => v.name === voiceName);
      if (chosen) return chosen;
    }
    if (this.preferred) return this.preferred;
    const prefer = [
      "Google US English",
      "Samantha",
      "Microsoft Aria",
      "Microsoft Jenny",
      "Microsoft Michelle",
      "Microsoft Zira",
      "Karen",
      "Tessa",
    ];
    for (const name of prefer) {
      const v = voices.find((x) => x.name.includes(name));
      if (v) return (this.preferred = v);
    }
    const female = voices.find((v) => /female/i.test(v.name) && v.lang.startsWith("en"));
    const en = voices.find((v) => v.lang.startsWith("en"));
    return (this.preferred = female ?? en ?? voices[0]);
  }

  speak(text: string, opts: TtsSpeakOptions): SpeakHandle {
    if (!this.isAvailable()) {
      // Should be guarded by the orchestrator, but stay safe.
      opts.onStart?.();
      const done = Promise.resolve().then(() => opts.onEnd?.());
      return { done, cancel: () => {} };
    }

    const synth = window.speechSynthesis;
    synth.cancel(); // clear anything queued/stuck

    const u = new SpeechSynthesisUtterance(text);
    const voice = this.pickVoice(opts.voiceName);
    if (voice) u.voice = voice;
    const mod = EMOTION_VOICE[opts.emotion];
    u.pitch = clamp(mod.pitch, 0, 2);
    u.rate = clamp(mod.rate, 0.1, 3);
    u.volume = opts.muted ? 0 : clamp(opts.volume * mod.volume, 0, 1);

    const driver = new SyntheticVisemeDriver((v) => opts.onViseme?.(v));

    let resolveDone!: () => void;
    const done = new Promise<void>((r) => (resolveDone = r));
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      driver.stop();
      opts.onEnd?.();
      resolveDone();
    };

    u.onstart = () => {
      opts.onStart?.();
      driver.start();
    };
    u.onboundary = () => driver.bump();
    u.onend = finish;
    u.onerror = finish;

    synth.speak(u);

    // Some engines never fire onstart for very short utterances — nudge the driver.
    const startFallback = setTimeout(() => {
      if (!finished) driver.start();
    }, 250);

    return {
      done: done.finally(() => clearTimeout(startFallback)),
      cancel: () => {
        try {
          synth.cancel();
        } catch {
          /* ignore */
        }
        finish();
      },
    };
  }

  cancelAll(): void {
    if (this.isAvailable()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* ignore */
      }
    }
  }
}
