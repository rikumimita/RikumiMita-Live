import type { Viseme } from "@/lib/types";
import { amplitudeToViseme } from "./types";

/**
 * Real lip-sync via the Web Audio API: taps an <audio>/<video> element with an
 * AnalyserNode and converts live RMS amplitude into 3 visemes (closed/half/open).
 * Used by RemoteTTS when the backend returns actual audio.
 */
export class LipSyncAnalyser {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private source: MediaElementAudioSourceNode | null = null;
  private data: Uint8Array<ArrayBuffer> | null = null;
  private raf = 0;

  attach(el: HTMLMediaElement, onViseme: (v: Viseme) => void) {
    const Ctx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new Ctx();
    this.source = this.ctx.createMediaElementSource(el);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.data = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
    this.source.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);

    const tick = () => {
      if (!this.analyser || !this.data) return;
      this.analyser.getByteTimeDomainData(this.data);
      // RMS around the 128 midpoint → 0..1
      let sum = 0;
      for (let i = 0; i < this.data.length; i++) {
        const v = (this.data[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / this.data.length);
      // Apply a threshold (0.02) so silence at the start/end of audio
      // doesn't trigger mouth movement. Scale up for sensitivity.
      const adjusted = rms > 0.02 ? Math.min(1, (rms - 0.02) * 3.0) : 0;
      onViseme(amplitudeToViseme(adjusted));
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  detach() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    try {
      this.source?.disconnect();
      this.analyser?.disconnect();
      void this.ctx?.close();
    } catch {
      /* ignore */
    }
    this.ctx = this.analyser = this.source = null;
    this.data = null;
  }
}

/**
 * Web Speech gives us no audio stream to analyse, so we approximate mouth motion:
 * a fast oscillation gated to "speaking", spiked on each word boundary. Looks like
 * natural chatter and keeps the same 3-viseme output as the real analyser.
 */
export class SyntheticVisemeDriver {
  private timer: ReturnType<typeof setInterval> | null = null;
  private onViseme: (v: Viseme) => void;
  private phase = 0;
  private boost = 0;

  constructor(onViseme: (v: Viseme) => void) {
    this.onViseme = onViseme;
  }

  start() {
    this.stop();
    this.timer = setInterval(() => {
      this.phase += 0.9 + Math.random() * 0.6;
      const wave = Math.abs(Math.sin(this.phase));
      const amp = Math.min(1, wave * 0.7 + this.boost);
      this.boost *= 0.6;
      let v: Viseme = 0;
      if (amp > 0.6) v = 2;
      else if (amp > 0.25) v = 1;
      this.onViseme(v);
    }, 70);
  }

  /** Call on each word boundary to add a natural emphasis spike. */
  bump() {
    this.boost = 0.5;
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.phase = 0;
    this.boost = 0;
    this.onViseme(0);
  }
}
