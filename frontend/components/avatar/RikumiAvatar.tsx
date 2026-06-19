"use client";

import { useEffect, useRef } from "react";
import { motion, useAnimationControls } from "framer-motion";
import { useStore } from "@/lib/store/useStore";
import { clamp } from "@/lib/utils";

/**
 * Live2D-style layered anime avatar (SVG fallback when WebGL/VRM is unavailable).
 *
 * Structured as independent layers that each have their own transform origin
 * so they can move / parallax like a Live2D model:
 *   - back hair       (deepest layer, slight sway)
 *   - body / torso    (chest breath)
 *   - cat ears        (perk / flatten with emotion)
 *   - head            (head tilt + saccades)
 *   - face            (skin tone)
 *   - eyes            (blinks, gaze, heterochromia: green right / blue left)
 *   - eyebrows        (emotion expression)
 *   - nose + mouth    (lip-sync visemes)
 *   - front hair      (bangs sway)
 *   - choker + chest  (accessories)
 *
 * Each layer is a <motion.g> with its own spring animation. The animation
 * controller wires store state (emotion, viseme, gaze) → layer transforms.
 *
 * The visual design matches Rikumi Mita's canon:
 *   - warm brown skin
 *   - floor-length dark forest-green hair (truncated to bust for the SVG)
 *   - black cat ears with cream inner fur
 *   - heterochromia — green right eye, blue left eye
 *   - signature black choker
 */

const C = {
  skin: "#b07a52",
  skinShadow: "#8a5a39",
  skinLight: "#c8966e",
  hair: "#2f7d4f",
  hairShadow: "#1c4f33",
  hairLight: "#46a86a",
  eyeGreen: "#37c66b",
  eyeBlue: "#3a7be0",
  ear: "#171419",
  earInner: "#f2e4cf",
  choker: "#13111a",
  blush: "#e87fa0",
  sweater: "#efe7da",
  sweaterShade: "#dccbb6",
  white: "#fffaf2",
  lip: "#7a3346",
  mouthIn: "#5a2231",
};

// Emotion → expression mapping (eyebrow angle, eye shape, mouth curve)
const EMOTION_EXPR = {
  happy:     { brow: -8, eyeOpen: 1.0, mouthCurve: 6, blush: 0.4 },
  excited:   { brow: -12, eyeOpen: 1.1, mouthCurve: 10, blush: 0.6 },
  sad:       { brow: 12, eyeOpen: 0.7, mouthCurve: -5, blush: 0 },
  goth:      { brow: 4, eyeOpen: 0.85, mouthCurve: -2, blush: 0 },
  thinking:  { brow: 6, eyeOpen: 0.9, mouthCurve: 1, blush: 0 },
  tender:    { brow: -3, eyeOpen: 0.95, mouthCurve: 4, blush: 0.3 },
  shy:       { brow: -6, eyeOpen: 0.7, mouthCurve: 3, blush: 0.8 },
  playful:   { brow: -10, eyeOpen: 1.0, mouthCurve: 8, blush: 0.5 },
  surprised: { brow: -14, eyeOpen: 1.2, mouthCurve: 0, blush: 0.2 },
  grateful:  { brow: -5, eyeOpen: 0.9, mouthCurve: 6, blush: 0.4 },
} as const;

const VISEME_MOUTH = {
  0: { w: 14, h: 3, ry: 1 },   // closed
  1: { w: 12, h: 7, ry: 3 },   // half-open
  2: { w: 10, h: 12, ry: 5 },  // fully open
} as const;

export default function RikumiAvatarSVG() {
  const emotion = useStore((s) => s.emotion);
  const viseme = useStore((s) => s.viseme);
  const speaking = useStore((s) => s.speaking);
  const gaze = useStore((s) => s.gaze);
  const isDancing = useStore((s) => s.isDancing);

  const breath = useAnimationControls();
  const headCtrl = useAnimationControls();
  const hairBack = useAnimationControls();
  const hairFront = useAnimationControls();
  const earsCtrl = useAnimationControls();
  const blinkL = useAnimationControls();
  const blinkR = useAnimationControls();
  const mouth = useAnimationControls();
  const browsL = useAnimationControls();
  const browsR = useAnimationControls();
  const blushCtrl = useAnimationControls();
  const bodyCtrl = useAnimationControls();

  const lastBlink = useRef(0);
  const nextBlink = useRef(2 + Math.random() * 3);
  const saccNext = useRef(0);
  const saccTarget = useRef({ x: 0, y: 0 });
  const saccCur = useRef({ x: 0, y: 0 });

  // Breath loop + idle sway (always running)
  useEffect(() => {
    breath.start({
      scaleY: [1, 1.012, 1],
      y: [0, -1, 0],
      transition: { duration: 4, repeat: Infinity, ease: "easeInOut" },
    });
    hairBack.start({
      rotate: [-0.6, 0.6, -0.6],
      transition: { duration: 5.5, repeat: Infinity, ease: "easeInOut" },
    });
    hairFront.start({
      rotate: [0.4, -0.4, 0.4],
      transition: { duration: 4.2, repeat: Infinity, ease: "easeInOut" },
    });
    bodyCtrl.start({
      rotate: [-0.4, 0.4, -0.4],
      transition: { duration: 6, repeat: Infinity, ease: "easeInOut" },
    });
  }, [breath, hairBack, hairFront, bodyCtrl]);

  // Apply emotion expression (brows, eye-open, mouth curve, blush, ear perk)
  useEffect(() => {
    const e = EMOTION_EXPR[emotion] ?? EMOTION_EXPR.tender;
    browsL.start({ rotate: -e.brow, transition: { duration: 0.4 } });
    browsR.start({ rotate: e.brow, transition: { duration: 0.4 } });
    blushCtrl.start({ opacity: e.blush, transition: { duration: 0.4 } });
    // Ears perk up for excited/surprised, flatten for sad/goth
    const earPerk = emotion === "excited" || emotion === "surprised" ? -8
      : emotion === "sad" || emotion === "goth" ? 4 : 0;
    earsCtrl.start({ rotate: earPerk, transition: { duration: 0.4 } });
  }, [emotion, browsL, browsR, blushCtrl, earsCtrl]);

  // Head sway + saccades (idle micro-movements)
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const now = performance.now() / 1000;
      // Saccades
      if (now > saccNext.current) {
        saccTarget.current.x = (Math.random() - 0.5) * 6;
        saccTarget.current.y = (Math.random() - 0.5) * 3;
        saccNext.current = now + 0.7 + Math.random() * 2.2;
      }
      saccCur.current.x += (saccTarget.current.x - saccCur.current.x) * 0.12;
      saccCur.current.y += (saccTarget.current.y - saccCur.current.y) * 0.12;
      // Combine cursor gaze + saccade
      const gx = clamp(gaze.x * 4 + saccCur.current.x, -8, 8);
      const gy = clamp(gaze.y * 2 + saccCur.current.y, -4, 4);
      headCtrl.start({
        x: gx * 0.4,
        y: gy * 0.2,
        rotate: gx * 0.3,
        transition: { duration: 0.1 },
      });
      // Eyes track gaze (smaller motion than head)
      blinkL.start({ x: gx * 0.4, y: gy * 0.4, transition: { duration: 0.1 } });
      blinkR.start({ x: gx * 0.4, y: gy * 0.4, transition: { duration: 0.1 } });
      // Random blink
      if (now > nextBlink.current + lastBlink.current) {
        lastBlink.current = now;
        nextBlink.current = 2 + Math.random() * 4;
        // Quick close-open
        blinkL.start({ scaleY: [1, 0.05, 1], transition: { duration: 0.18, times: [0, 0.5, 1] } });
        blinkR.start({ scaleY: [1, 0.05, 1], transition: { duration: 0.18, times: [0, 0.5, 1] } });
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [gaze, headCtrl, blinkL, blinkR]);

  // Lip-sync viseme
  useEffect(() => {
    const v = VISEME_MOUTH[viseme] ?? VISEME_MOUTH[0];
    mouth.start({
      rx: v.w,
      ry: speaking ? v.h : 3,
      transition: { duration: 0.06 },
    });
  }, [viseme, speaking, mouth]);

  // Dance mode → body sway faster
  useEffect(() => {
    if (isDancing) {
      bodyCtrl.start({
        rotate: [-3, 3, -3],
        x: [-2, 2, -2],
        transition: { duration: 0.8, repeat: Infinity, ease: "easeInOut" },
      });
    } else {
      bodyCtrl.start({
        rotate: [-0.4, 0.4, -0.4],
        x: 0,
        transition: { duration: 6, repeat: Infinity, ease: "easeInOut" },
      });
    }
  }, [isDancing, bodyCtrl]);

  return (
    <div className="flex h-full w-full items-end justify-center">
      <svg
        viewBox="0 0 400 600"
        className="h-full max-h-[95vh] w-auto drop-shadow-[0_20px_30px_rgba(0,0,0,0.4)]"
        preserveAspectRatio="xMidYMax meet"
      >
        <defs>
          <linearGradient id="hairGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={C.hairLight} />
            <stop offset="50%" stopColor={C.hair} />
            <stop offset="100%" stopColor={C.hairShadow} />
          </linearGradient>
          <linearGradient id="skinGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={C.skinLight} />
            <stop offset="100%" stopColor={C.skin} />
          </linearGradient>
          <linearGradient id="sweaterGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={C.sweater} />
            <stop offset="100%" stopColor={C.sweaterShade} />
          </linearGradient>
          <radialGradient id="eyeGreenGrad" cx="0.5" cy="0.4" r="0.6">
            <stop offset="0%" stopColor="#7dffae" />
            <stop offset="60%" stopColor={C.eyeGreen} />
            <stop offset="100%" stopColor="#1d6e3d" />
          </radialGradient>
          <radialGradient id="eyeBlueGrad" cx="0.5" cy="0.4" r="0.6">
            <stop offset="0%" stopColor="#9ec6ff" />
            <stop offset="60%" stopColor={C.eyeBlue} />
            <stop offset="100%" stopColor="#1d4a8e" />
          </radialGradient>
          <radialGradient id="cheekGrad" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0%" stopColor={C.blush} stopOpacity="0.7" />
            <stop offset="100%" stopColor={C.blush} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* ── BACK HAIR (deepest layer) ──────────────────────────────── */}
        <motion.g animate={hairBack} style={{ transformOrigin: "200px 200px" }}>
          <path
            d="M 110 130 Q 90 220 95 320 Q 100 380 130 410 L 270 410 Q 300 380 305 320 Q 310 220 290 130 Q 280 90 240 80 L 160 80 Q 120 90 110 130 Z"
            fill="url(#hairGrad)"
          />
        </motion.g>

        {/* ── BODY / TORSO ───────────────────────────────────────────── */}
        <motion.g animate={bodyCtrl} style={{ transformOrigin: "200px 480px" }}>
          {/* Sweater / chest */}
          <path
            d="M 130 410 Q 110 420 95 470 L 85 600 L 315 600 L 305 470 Q 290 420 270 410 Z"
            fill="url(#sweaterGrad)"
          />
          {/* Neck */}
          <path d="M 175 380 L 175 420 L 225 420 L 225 380 Z" fill={C.skinShadow} />
          {/* Choker */}
          <rect x="170" y="395" width="60" height="10" rx="2" fill={C.choker} />
          <circle cx="200" cy="400" r="3" fill="#888" />

          {/* HEAD GROUP (head + face + ears + features) ───────────── */}
          <motion.g animate={headCtrl} style={{ transformOrigin: "200px 250px" }}>
            {/* Cat ears */}
            <motion.g animate={earsCtrl} style={{ transformOrigin: "200px 150px" }}>
              <path d="M 130 130 L 145 60 L 175 110 Z" fill={C.ear} />
              <path d="M 140 110 L 150 75 L 168 105 Z" fill={C.earInner} />
              <path d="M 270 130 L 255 60 L 225 110 Z" fill={C.ear} />
              <path d="M 260 110 L 250 75 L 232 105 Z" fill={C.earInner} />
            </motion.g>

            {/* Head (face shape) */}
            <ellipse cx="200" cy="220" rx="78" ry="92" fill="url(#skinGrad)" />
            {/* Slight face shadow on right side */}
            <path d="M 200 130 Q 240 140 275 200 Q 280 250 270 290 Q 245 310 200 310 Z" fill={C.skinShadow} opacity="0.2" />

            {/* Cheek blush */}
            <motion.g animate={blushCtrl}>
              <ellipse cx="150" cy="245" rx="22" ry="12" fill="url(#cheekGrad)" />
              <ellipse cx="250" cy="245" rx="22" ry="12" fill="url(#cheekGrad)" />
            </motion.g>

            {/* ── EYES (heterochromia: blue left, green right) ─────── */}
            {/* Eye whites */}
            <motion.g animate={blinkL} style={{ transformOrigin: "165px 215px" }}>
              <ellipse cx="165" cy="215" rx="16" ry="20" fill={C.white} />
              <ellipse cx="165" cy="215" rx="16" ry="20" fill="url(#eyeBlueGrad)" />
              <circle cx="165" cy="218" r="7" fill="#0a0a1a" />
              <circle cx="162" cy="215" r="3" fill={C.white} />
              <circle cx="168" cy="221" r="1.5" fill={C.white} />
              {/* Upper eyelid (for blink) */}
              <rect x="148" y="195" width="34" height="0" fill={C.skin} className="eyelid" />
            </motion.g>
            <motion.g animate={blinkR} style={{ transformOrigin: "235px 215px" }}>
              <ellipse cx="235" cy="215" rx="16" ry="20" fill={C.white} />
              <ellipse cx="235" cy="215" rx="16" ry="20" fill="url(#eyeGreenGrad)" />
              <circle cx="235" cy="218" r="7" fill="#0a0a1a" />
              <circle cx="232" cy="215" r="3" fill={C.white} />
              <circle cx="238" cy="221" r="1.5" fill={C.white} />
              <rect x="218" y="195" width="34" height="0" fill={C.skin} className="eyelid" />
            </motion.g>

            {/* Eyebrows */}
            <motion.g animate={browsL} style={{ transformOrigin: "165px 185px" }}>
              <path d="M 148 185 Q 165 178 182 184" stroke={C.hairShadow} strokeWidth="4" fill="none" strokeLinecap="round" />
            </motion.g>
            <motion.g animate={browsR} style={{ transformOrigin: "235px 185px" }}>
              <path d="M 218 184 Q 235 178 252 185" stroke={C.hairShadow} strokeWidth="4" fill="none" strokeLinecap="round" />
            </motion.g>

            {/* Nose */}
            <path d="M 200 240 Q 198 250 200 256 Q 202 250 200 240" stroke={C.skinShadow} strokeWidth="1.5" fill="none" strokeLinecap="round" />

            {/* Mouth (viseme-driven) */}
            <motion.ellipse
              animate={mouth}
              cx="200"
              cy="278"
              rx="14"
              ry="3"
              fill={C.lip}
              style={{ transformOrigin: "200px 278px" }}
            />
            <motion.ellipse
              animate={mouth}
              cx="200"
              cy="280"
              rx="10"
              ry="2"
              fill={C.mouthIn}
              style={{ transformOrigin: "200px 280px" }}
            />

            {/* ── FRONT HAIR (bangs) ──────────────────────────────── */}
            <motion.g animate={hairFront} style={{ transformOrigin: "200px 130px" }}>
              <path
                d="M 122 145 Q 110 100 150 80 Q 165 70 195 75 Q 220 65 245 80 Q 285 95 278 145 Q 270 130 250 130 Q 245 145 230 145 Q 215 130 200 135 Q 185 130 170 145 Q 155 145 150 130 Q 130 130 122 145 Z"
                fill="url(#hairGrad)"
              />
              {/* Side strands */}
              <path d="M 115 140 Q 105 200 115 270 Q 120 280 130 275 Q 128 220 135 165 Z" fill="url(#hairGrad)" />
              <path d="M 285 140 Q 295 200 285 270 Q 280 280 270 275 Q 272 220 265 165 Z" fill="url(#hairGrad)" />
            </motion.g>
          </motion.g>
        </motion.g>
      </svg>
    </div>
  );
}
