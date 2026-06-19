"use client";

import { useEffect, useState } from "react";

interface Dot {
  id: number;
  left: number;
  bottom: number;
  s: number;
  dur: number;
  delay: number;
  op: number;
}

/** Lightweight floating ambient particles (CSS-driven, client-only to avoid SSR mismatch). */
export default function Particles({
  count = 18,
  color = "rgba(255,126,182,0.6)",
  size = 6,
}: {
  count?: number;
  color?: string;
  size?: number;
}) {
  const [dots, setDots] = useState<Dot[]>([]);

  // Generate on the client only — random values must not run during SSR (hydration).
  useEffect(() => {
    setDots(
      Array.from({ length: count }).map((_, i) => ({
        id: i,
        left: Math.random() * 100,
        bottom: -10 - Math.random() * 20,
        s: size * (0.5 + Math.random()),
        dur: 9 + Math.random() * 10,
        delay: Math.random() * 10,
        op: 0.3 + Math.random() * 0.5,
      }))
    );
  }, [count, size]);

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {dots.map((d) => (
        <span
          key={d.id}
          className="absolute rounded-full animate-float-up"
          style={{
            left: `${d.left}%`,
            bottom: `${d.bottom}%`,
            width: d.s,
            height: d.s,
            background: color,
            opacity: d.op,
            animationDuration: `${d.dur}s`,
            animationDelay: `${d.delay}s`,
            filter: "blur(0.5px)",
          }}
        />
      ))}
    </div>
  );
}
