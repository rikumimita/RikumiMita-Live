/** Small shared helpers. */

let _idCounter = 0;
/** Stable-ish unique id (good enough for client-side keys/queue ids). */
export function uid(prefix = "id"): string {
  _idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${_idCounter.toString(36)}`;
}

export const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));

/**
 * Estimate how long a line will take to speak, in ms.
 * ~165 wpm conversational, with a floor so very short lines still register.
 */
export function estimateSpeechDurationMs(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const ms = (words / 165) * 60_000;
  return Math.round(clamp(ms, 900, 18_000));
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Remove emoji / emotes (and leftover whitespace) so TTS doesn't read them aloud.
 * Also strips tildes (~), asterisks (*), underscores used for emphasis,
 * and other non-speech characters that TTS engines try to pronounce. */
const EMOTE_RE =
  /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u{FE0F}\u{20E3}\u{200D}]/gu;
// Non-speech characters that TTS engines read aloud or stumble on
const NON_SPEECH_RE = /[#*~_`|>]/g;
export function stripEmotes(text: string): string {
  return text
    .replace(EMOTE_RE, "")
    .replace(NON_SPEECH_RE, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}
