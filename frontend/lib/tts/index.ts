import type { Emotion } from "@/lib/types";
import { estimateSpeechDurationMs, stripEmotes } from "@/lib/utils";
import { SyntheticVisemeDriver } from "./lipsync";
import { RemoteTTS } from "./RemoteTTS";
import { WebSpeechTTS } from "./WebSpeechTTS";
import { getKokoroDirect } from "./KokoroDirectTTS";
import { getDotTTS } from "./DotTTSDirectTTS";
import type { SpeakHandle, TtsSpeakOptions } from "./types";

export * from "./types";
export { WebSpeechTTS } from "./WebSpeechTTS";
export { RemoteTTS } from "./RemoteTTS";
export { KokoroDirectTTS, getKokoroDirect } from "./KokoroDirectTTS";
export { DotTTSDirectTTS, getDotTTS } from "./DotTTSDirectTTS";
export { parseTtsTriggers, parseOrDefault, stripTriggers } from "./triggerParser";

let _webspeech: WebSpeechTTS | null = null;
let _remote: RemoteTTS | null = null;

export function getWebSpeech(): WebSpeechTTS {
  if (!_webspeech) _webspeech = new WebSpeechTTS();
  return _webspeech;
}
export function getRemote(): RemoteTTS {
  if (!_remote) _remote = new RemoteTTS();
  return _remote;
}

export interface SpeakItem {
  text: string;
  emotion: Emotion;
  audioBase64?: string;
  audioMime?: string;
  lipSync?: boolean;
}

function silentTimed(text: string, opts: TtsSpeakOptions): SpeakHandle {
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
  opts.onStart?.();
  driver.start();
  const t = setTimeout(finish, estimateSpeechDurationMs(text));
  return { done, cancel: () => { clearTimeout(t); finish(); } };
}

function getTtsConfig(): { engine?: string; dot_tts_url?: string; kokoro_url?: string; reference_audio?: string; volume?: number; muted?: boolean } {
  try {
    if (typeof window !== "undefined") {
      const store = (window as any).rikumi?.store;
      if (store) return { ...(store.getState().backendConfig.tts || {}) };
    }
  } catch { /* ignore */ }
  return {};
}

function makeAsyncHandle(synthFn: () => Promise<SpeakHandle>, spoken: string, full: TtsSpeakOptions): SpeakHandle {
  let cancelled = false;
  let innerHandle: SpeakHandle | null = null;
  let resolveDone!: () => void;
  const done = new Promise<void>((r) => (resolveDone = r));
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    full.onViseme?.(0);
    full.onEnd?.();
    resolveDone();
  };
  synthFn()
    .then((handle) => {
      if (cancelled) { handle.cancel(); return; }
      innerHandle = handle;
      void handle.done.then(finish);
    })
    .catch(() => {
      if (finished) return;
      const ws = getWebSpeech();
      if (ws.isAvailable()) {
        innerHandle = ws.speak(spoken, full);
        void innerHandle.done.then(finish);
      } else {
        silentTimed(spoken, full);
        finish();
      }
    });
  return {
    done,
    cancel: () => { cancelled = true; innerHandle?.cancel(); finish(); },
  };
}

/**
 * Speak one item. Tries in order:
 * 1. RemoteTTS (backend-supplied audio_base64)
 * 2. Dot-TTS direct (voice cloning — calls Dot-TTS server via HTTP)
 * 3. Kokoro direct (preset voices — calls Kokoro server via HTTP)
 * 4. WebSpeechTTS (browser built-in)
 * 5. Silent timed fallback
 */
export function speakItem(item: SpeakItem, opts: Omit<TtsSpeakOptions, "emotion">): SpeakHandle {
  const onViseme = item.lipSync === false ? undefined : opts.onViseme;
  const full: TtsSpeakOptions = { ...opts, emotion: item.emotion, onViseme };

  if (item.audioBase64) {
    return getRemote().playBase64(item.audioBase64, item.audioMime ?? "audio/wav", full);
  }

  const spoken = stripEmotes(item.text);
  const cfg = getTtsConfig();

  console.log("[TTS] engine:", cfg.engine, "dot_tts_url:", cfg.dot_tts_url, "ref:", cfg.reference_audio);

  // 2. Dot-TTS (voice cloning)
  if (cfg.engine === "dot-tts" && cfg.dot_tts_url) {
    const tts = getDotTTS();
    tts.setConfig(cfg.dot_tts_url, cfg.reference_audio || null);
    return makeAsyncHandle(() => tts.speak(spoken, full), spoken, full);
  }

  // 3. Kokoro (preset voices)
  if (cfg.engine === "kokoro" && cfg.kokoro_url) {
    const kokoro = getKokoroDirect();
    kokoro.setConfig(cfg.kokoro_url, cfg.reference_audio || null);
    return makeAsyncHandle(() => kokoro.speak(spoken, full), spoken, full);
  }

  // 4. Web Speech
  const ws = getWebSpeech();
  if (ws.isAvailable()) return ws.speak(spoken, full);

  // 5. Silent
  return silentTimed(spoken, full);
}

export function cancelAllTts(): void {
  _webspeech?.cancelAll();
  _remote?.cancel();
  getKokoroDirect().cancel();
  getDotTTS().cancel();
}

export function primeVoices(): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try { window.speechSynthesis.getVoices(); } catch { /* ignore */ }
}
