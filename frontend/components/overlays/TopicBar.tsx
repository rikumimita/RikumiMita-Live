"use client";

import { useStore } from "@/lib/store/useStore";

/**
 * Topic bar — a small bottom-centered pill showing the current autonomous host
 * topic. Sits just above the main bar. Only shown when the autonomous host is
 * active AND has a current topic.
 */
export default function TopicBar() {
  const topic = useStore((s) => s.autonomousTopic);
  const enabled = useStore((s) => s.autonomousHost);
  if (!enabled || !topic) return null;
  return (
    <div className="pointer-events-none absolute bottom-16 left-1/2 z-30 -translate-x-1/2">
      <div className="glass rounded-full px-3 py-1 text-xs text-white/70">
        <span className="text-ui-pink/80">●</span> <span className="uppercase tracking-wide">{topic}</span>
      </div>
    </div>
  );
}
