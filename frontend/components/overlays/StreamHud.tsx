"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useStore } from "@/lib/store/useStore";

/**
 * Streamer-style HUD — the bits every streamer overlay has:
 *   - LIVE / REC indicator (top-left, red dot pulse)
 *   - Backend connection status
 *   - Clock + uptime (top-right)
 *
 * The autonomous host toggle has been REMOVED from this HUD per the spec —
 * it now lives in Settings → Hermes. The current topic shows in the
 * TopicBar at the bottom of the screen (above the main bar).
 */
export default function StreamHud() {
  const connected = useStore((s) => s.connected);
  const [now, setNow] = useState<Date | null>(null);
  const [uptimeSec, setUptimeSec] = useState(0);

  useEffect(() => {
    setNow(new Date());
    const start = Date.now();
    const id = setInterval(() => {
      setNow(new Date());
      setUptimeSec(Math.floor((Date.now() - start) / 1000));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const fmtTime = (d: Date) =>
    d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
  const fmtUptime = (s: number) => {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${sec.toString().padStart(2, "0")}`;
  };

  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-start justify-between p-3">
      {/* LEFT: LIVE + connection status */}
      <div className="glass pointer-events-auto flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm">
        <motion.span
          animate={{ opacity: [1, 0.3, 1] }}
          transition={{ duration: 1.6, repeat: Infinity }}
          className="inline-block h-2.5 w-2.5 rounded-full bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.8)]"
        />
        <span className="font-bold uppercase tracking-wider text-red-400">LIVE</span>
        <span className="mx-1 h-3 w-px bg-white/15" />
        <span className="text-white/70" title="Backend connection">
          {connected ? (
            <span className="text-ui-teal">●</span>
          ) : (
            <span className="text-amber-400">●</span>
          )}{" "}
          {connected ? "live" : "connecting"}
        </span>
      </div>

      {/* RIGHT: clock + uptime */}
      <div className="glass pointer-events-auto flex items-center gap-3 rounded-xl px-3 py-1.5 text-sm">
        <div className="text-right">
          <div className="font-mono text-white/90">{now ? fmtTime(now) : "--:--:--"}</div>
          <div className="text-[0.6rem] uppercase tracking-wide text-white/40">uptime {fmtUptime(uptimeSec)}</div>
        </div>
        <span className="mx-1 h-3 w-px bg-white/15" />
        <span className="text-ui-teal" title="Rikumi Mita">💖</span>
      </div>
    </div>
  );
}
