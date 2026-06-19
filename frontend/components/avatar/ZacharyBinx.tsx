"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useStore } from "@/lib/store/useStore";

/**
 * Zachary Binx — Rikumi's black cat & silent co-producer. Sits on the shelf,
 * flicks his tail, curls up asleep when she's sleepy/cozy, and startles (the
 * canonical "falls off the shelf") on a mass-gift CRITICAL moment.
 */
export default function ZacharyBinx({ className = "" }: { className?: string }) {
  const background = useStore((s) => s.background);
  const confettiUntil = useStore((s) => s.confettiUntil);
  const emotion = useStore((s) => s.emotion);

  const [startled, setStartled] = useState(false);
  useEffect(() => {
    if (confettiUntil > Date.now()) {
      setStartled(true);
      const t = setTimeout(() => setStartled(false), 1600);
      return () => clearTimeout(t);
    }
  }, [confettiUntil]);

  const curled = background === "cozy" && !startled;
  const eyeColor = background === "goth" || background === "neon" ? "#7CFC6A" : "#d8e85a";
  const eyesClosed = curled;

  return (
    <motion.div
      className={className}
      animate={
        startled
          ? { y: [0, -34, 6, 0], rotate: [0, -12, 8, 0] }
          : curled
          ? { y: 0, rotate: 0 }
          : { y: [0, -2, 0] }
      }
      transition={
        startled
          ? { duration: 1.5, ease: "easeOut" }
          : { duration: 4, repeat: Infinity, ease: "easeInOut" }
      }
      style={{ width: 96, height: 80 }}
      aria-label="Zachary Binx the cat"
    >
      <svg viewBox="0 0 120 100" width="100%" height="100%" style={{ overflow: "visible" }}>
        {curled ? (
          // curled asleep
          <g>
            <ellipse cx="60" cy="74" rx="48" ry="22" fill="#0e0c12" />
            <path d="M16 72 q-8 -8 0 -14 q8 -2 10 6 q-4 6 -10 8 Z" fill="#0e0c12" />
            <path d="M96 64 q22 6 18 22 q-12 6 -20 -6 q-2 -10 2 -16 Z" fill="#0e0c12" />
            {/* closed eye */}
            <path d="M40 70 q6 4 12 0" stroke="#3a3a3a" strokeWidth="2" fill="none" strokeLinecap="round" />
          </g>
        ) : (
          // sitting
          <g>
            {/* tail */}
            <motion.path
              d="M96 78 q26 -6 18 -30"
              stroke="#0e0c12"
              strokeWidth="11"
              fill="none"
              strokeLinecap="round"
              animate={{ rotate: startled ? 0 : [-6, 8, -6] }}
              style={{ transformBox: "fill-box", transformOrigin: "0% 100%" }}
              transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
            />
            {/* body */}
            <path d="M40 92 C30 60 40 44 60 44 C80 44 90 60 80 92 Z" fill="#0e0c12" />
            {/* head */}
            <circle cx="60" cy="40" r="24" fill="#0e0c12" />
            {/* ears */}
            <path d="M40 26 L34 4 L56 20 Z" fill="#0e0c12" />
            <path d="M80 26 L86 4 L64 20 Z" fill="#0e0c12" />
            {/* neon collar on neon bg */}
            {background === "neon" && <rect x="46" y="58" width="28" height="5" rx="2" fill="#5be1ff" />}
            {/* eyes */}
            {eyesClosed ? (
              <>
                <path d="M46 40 q5 4 10 0" stroke="#3a3a3a" strokeWidth="2" fill="none" strokeLinecap="round" />
                <path d="M64 40 q5 4 10 0" stroke="#3a3a3a" strokeWidth="2" fill="none" strokeLinecap="round" />
              </>
            ) : (
              <>
                <motion.ellipse
                  cx="51"
                  cy="40"
                  rx="5"
                  ry={startled || emotion === "surprised" ? 7 : 5}
                  fill={eyeColor}
                />
                <motion.ellipse
                  cx="69"
                  cy="40"
                  rx="5"
                  ry={startled || emotion === "surprised" ? 7 : 5}
                  fill={eyeColor}
                />
                <ellipse cx="51" cy="40" rx="1.4" ry="5" fill="#111" />
                <ellipse cx="69" cy="40" rx="1.4" ry="5" fill="#111" />
              </>
            )}
            {/* nose */}
            <path d="M58 47 l4 0 l-2 3 Z" fill="#e87fa0" />
          </g>
        )}
      </svg>
    </motion.div>
  );
}
