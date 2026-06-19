"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { useStore } from "@/lib/store/useStore";

/** Confetti burst for CRITICAL moments (mass gift bombs). Driven by store.confettiUntil. */
export default function Confetti() {
  const confettiUntil = useStore((s) => s.confettiUntil);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const remain = confettiUntil - Date.now();
    if (remain > 0) {
      setActive(true);
      const t = setTimeout(() => setActive(false), remain);
      return () => clearTimeout(t);
    }
  }, [confettiUntil]);

  const fallTo = (typeof window !== "undefined" ? window.innerHeight : 900) + 80;

  const pieces = useMemo(
    () =>
      Array.from({ length: 80 }).map((_, i) => ({
        id: i,
        left: Math.random() * 100,
        delay: Math.random() * 0.5,
        dur: 2.2 + Math.random() * 1.8,
        rot: 360 + Math.random() * 540,
        color: ["#ff7eb6", "#3fd9d0", "#a06bff", "#5be1ff", "#ffd166", "#fff"][i % 6],
        w: 7 + Math.random() * 8,
      })),
    []
  );

  if (!active) return null;

  return (
    <div className="pointer-events-none absolute inset-0 z-40 overflow-hidden">
      {pieces.map((p) => (
        <motion.span
          key={`${confettiUntil}-${p.id}`}
          className="absolute rounded-[2px]"
          style={{ left: `${p.left}%`, top: 0, width: p.w, height: p.w * 0.6, background: p.color }}
          initial={{ y: -60, rotate: 0, opacity: 1 }}
          animate={{ y: fallTo, rotate: p.rot, opacity: 0.9 }}
          transition={{ duration: p.dur, delay: p.delay, ease: "easeIn" }}
        />
      ))}
    </div>
  );
}
