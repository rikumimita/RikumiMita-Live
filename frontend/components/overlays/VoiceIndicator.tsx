"use client";

import { useStore } from "@/lib/store/useStore";

/** Small status pill: "Generating voice…" during inference, or a speaking pulse. */
export default function VoiceIndicator() {
  const generating = useStore((s) => s.generatingVoice);
  const speaking = useStore((s) => s.speaking);
  if (!generating && !speaking) return null;
  return (
    <div className="glass flex items-center gap-2 rounded-full px-3 py-1 text-xs text-white/90">
      <span className="h-2 w-2 animate-ping rounded-full bg-ui-teal" />
      {generating ? "Generating voice…" : "Rikumi is speaking…"}
    </div>
  );
}
