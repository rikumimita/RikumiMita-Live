import type { Emotion } from "@/lib/types";

/**
 * Maps each emotion to a facial/body "expression". The avatar rig reads these to
 * pose eyes, brows, mouth, blush, head tilt and body lean. Lip-sync overrides the
 * mouth opening while speaking; otherwise the expression's mouth shape is used.
 */

export type MouthShape =
  | "smile"
  | "smallSmile"
  | "grin"
  | "frown"
  | "pout"
  | "smirk"
  | "cat"
  | "open"
  | "flat";

export interface Expression {
  /** Vertical eye scale, 1 = wide open. */
  eyeOpen: number;
  /** Brow vertical offset (px); positive = raised. */
  browRaise: number;
  /** Inner-brow angle (deg); positive = inner ends up (worried/tender). */
  browAngle: number;
  mouth: MouthShape;
  /** 0..1 cheek blush opacity. */
  blush: number;
  /** Head tilt (deg). */
  headTilt: number;
  /** Body lean (px on y); negative leans forward/up. */
  lean: number;
  /** Resting mouth openness 0..1 (used when not speaking). */
  mouthOpen: number;
}

export const EXPRESSIONS: Record<Emotion, Expression> = {
  happy: { eyeOpen: 1, browRaise: 2, browAngle: 0, mouth: "smile", blush: 0.28, headTilt: 0, lean: 0, mouthOpen: 0 },
  sad: { eyeOpen: 0.72, browRaise: -1, browAngle: 10, mouth: "frown", blush: 0.12, headTilt: -4, lean: 3, mouthOpen: 0 },
  excited: { eyeOpen: 1.15, browRaise: 4, browAngle: 0, mouth: "grin", blush: 0.36, headTilt: 0, lean: -4, mouthOpen: 0.25 },
  goth: { eyeOpen: 0.82, browRaise: -1, browAngle: -7, mouth: "smirk", blush: 0.05, headTilt: 4, lean: 0, mouthOpen: 0 },
  thinking: { eyeOpen: 0.88, browRaise: 1, browAngle: 3, mouth: "flat", blush: 0.1, headTilt: 7, lean: 0, mouthOpen: 0 },
  tender: { eyeOpen: 0.8, browRaise: 1, browAngle: 7, mouth: "smallSmile", blush: 0.32, headTilt: -3, lean: 0, mouthOpen: 0 },
  shy: { eyeOpen: 0.92, browRaise: 2, browAngle: 8, mouth: "pout", blush: 0.62, headTilt: -3, lean: 1, mouthOpen: 0 },
  playful: { eyeOpen: 1, browRaise: 2, browAngle: -2, mouth: "cat", blush: 0.3, headTilt: 5, lean: 0, mouthOpen: 0 },
  surprised: { eyeOpen: 1.45, browRaise: 7, browAngle: 0, mouth: "open", blush: 0.2, headTilt: 0, lean: -5, mouthOpen: 0.6 },
  grateful: { eyeOpen: 0.85, browRaise: 1, browAngle: 6, mouth: "smile", blush: 0.3, headTilt: -2, lean: 0, mouthOpen: 0 },
};

/** Mouth lip-line paths, centred at (0,0); the mouth group is translated into place. */
export const MOUTH_PATHS: Record<MouthShape, string> = {
  smile: "M -17 -2 Q 0 14 17 -2",
  smallSmile: "M -11 -1 Q 0 8 11 -1",
  grin: "M -19 -3 Q 0 18 19 -3",
  frown: "M -15 6 Q 0 -8 15 6",
  pout: "M -8 1 Q 0 7 8 1",
  smirk: "M -15 3 Q 4 12 18 -4",
  cat: "M -14 -1 Q -7 8 0 -1 Q 7 8 14 -1",
  open: "M -12 -2 Q 0 6 12 -2",
  flat: "M -12 1 L 12 1",
};

/** Emoji shown in chat bubbles per emotion (Feature 5). */
export const EMOTION_EMOJI: Record<Emotion, string> = {
  happy: "💖",
  sad: "🌙",
  excited: "✨",
  goth: "🖤",
  thinking: "💭",
  tender: "💗",
  shy: "🌸",
  playful: "😼",
  surprised: "❗",
  grateful: "🙏",
};

export function visemeToOpen(viseme: 0 | 1 | 2): number {
  return viseme === 2 ? 1 : viseme === 1 ? 0.45 : 0;
}
