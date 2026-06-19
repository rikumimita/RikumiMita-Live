"use client";

import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useStore } from "@/lib/store/useStore";

/** Sailor-Moon-style transformation flash for outfit swaps (driven by store.transformingUntil). */
export default function TransformFX() {
  const until = useStore((s) => s.transformingUntil);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const remain = until - Date.now();
    if (remain > 0) {
      setActive(true);
      const t = setTimeout(() => setActive(false), remain);
      return () => clearTimeout(t);
    }
  }, [until]);

  const sparkles = useMemo(
    () =>
      Array.from({ length: 26 }).map((_, i) => ({
        id: i,
        left: Math.random() * 100,
        top: Math.random() * 100,
        delay: Math.random() * 0.6,
        size: 8 + Math.random() * 16,
      })),
    []
  );

  return (
    <AnimatePresence>
      {active && (
        <motion.div
          className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center overflow-hidden"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          {/* central flash */}
          <motion.div
            className="absolute h-40 w-40 rounded-full"
            style={{ background: "radial-gradient(circle, #ffffff 0%, #ff9ed6 40%, rgba(160,107,255,0) 72%)" }}
            initial={{ scale: 0.2, opacity: 0.9 }}
            animate={{ scale: [0.2, 9, 12], opacity: [0.9, 0.8, 0] }}
            transition={{ duration: 1.6, times: [0, 0.55, 1], ease: "easeOut" }}
          />
          {/* rotating light rays */}
          <motion.div
            className="absolute h-[160vmax] w-[160vmax]"
            style={{
              background:
                "repeating-conic-gradient(from 0deg, rgba(255,210,240,0.55) 0deg 6deg, transparent 6deg 18deg)",
              maskImage: "radial-gradient(circle, black 0%, transparent 60%)",
              WebkitMaskImage: "radial-gradient(circle, black 0%, transparent 60%)",
            }}
            initial={{ rotate: 0, opacity: 0 }}
            animate={{ rotate: 90, opacity: [0, 0.8, 0] }}
            transition={{ duration: 1.8, ease: "easeOut" }}
          />
          {/* sparkles */}
          {sparkles.map((s) => (
            <motion.div
              key={s.id}
              className="absolute"
              style={{ left: `${s.left}%`, top: `${s.top}%`, width: s.size, height: s.size }}
              initial={{ scale: 0, rotate: 0, opacity: 0 }}
              animate={{ scale: [0, 1.2, 0], rotate: 180, opacity: [0, 1, 0] }}
              transition={{ duration: 1.2, delay: s.delay, ease: "easeOut" }}
            >
              <div
                className="h-full w-full"
                style={{
                  background: "#fff",
                  clipPath:
                    "polygon(50% 0,58% 42%,100% 50%,58% 58%,50% 100%,42% 58%,0 50%,42% 42%)",
                  filter: "drop-shadow(0 0 6px #ff9ed6)",
                }}
              />
            </motion.div>
          ))}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
