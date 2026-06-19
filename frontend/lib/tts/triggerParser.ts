import type { AnimationName, Emotion, Priority, TtsTrigger } from "@/lib/types";
import { ANIMATIONS, EMOTIONS, PRIORITIES } from "@/lib/types";

/**
 * Parses Hermes-style TTS triggers out of a text blob.
 *
 *   [TTS:emotion=happy,priority=high,animation=wave,lip_sync=true,interrupt=false]
 *   Hey there~! 💖
 *   [/TTS]
 *
 * Returns every trigger found, in order. Text outside triggers is ignored for
 * speech but recoverable via `stripTriggers()` for display. If no trigger is
 * present, callers should fall back to a default (see `parseOrDefault`).
 */

const TRIGGER_RE = /\[TTS:([^\]]*)\]([\s\S]*?)\[\/TTS\]/gi;

function parseAttrs(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const pair of raw.split(",")) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim().toLowerCase();
    const value = pair.slice(idx + 1).trim().toLowerCase();
    if (key) out[key] = value;
  }
  return out;
}

function asEmotion(v: string | undefined, fallback: Emotion): Emotion {
  return (EMOTIONS as readonly string[]).includes(v ?? "") ? (v as Emotion) : fallback;
}
function asPriority(v: string | undefined, fallback: Priority): Priority {
  return (PRIORITIES as readonly string[]).includes(v ?? "") ? (v as Priority) : fallback;
}
function asAnimation(v: string | undefined): AnimationName | undefined {
  return (ANIMATIONS as readonly string[]).includes(v ?? "") ? (v as AnimationName) : undefined;
}
function asBool(v: string | undefined, fallback: boolean): boolean {
  if (v === undefined) return fallback;
  return v === "true" || v === "1" || v === "yes";
}

export function parseTtsTriggers(input: string): TtsTrigger[] {
  const triggers: TtsTrigger[] = [];
  let m: RegExpExecArray | null;
  TRIGGER_RE.lastIndex = 0;
  while ((m = TRIGGER_RE.exec(input)) !== null) {
    const attrs = parseAttrs(m[1]);
    const text = m[2].trim();
    if (!text) continue;
    triggers.push({
      emotion: asEmotion(attrs.emotion, "happy"),
      priority: asPriority(attrs.priority, "normal"),
      animation: asAnimation(attrs.animation),
      lipSync: asBool(attrs.lip_sync, true),
      interrupt: asBool(attrs.interrupt, false),
      text,
    });
  }
  return triggers;
}

/**
 * Parse, but always return at least one trigger. If the text contains no
 * `[TTS:...]` block, treat the whole string as a single normal-priority line
 * using the provided default emotion.
 */
export function parseOrDefault(input: string, defaultEmotion: Emotion = "happy"): TtsTrigger[] {
  const found = parseTtsTriggers(input);
  if (found.length) return found;
  return [
    {
      emotion: defaultEmotion,
      priority: "normal",
      lipSync: true,
      interrupt: false,
      text: input.trim(),
    },
  ];
}

/** Remove all trigger markup, leaving just the spoken/visible text. */
export function stripTriggers(input: string): string {
  return input
    .replace(TRIGGER_RE, (_full, _attrs, text) => text)
    .replace(/\[\/?TTS[^\]]*\]/gi, "")
    .trim();
}
