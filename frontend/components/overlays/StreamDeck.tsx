"use client";

import { runtime } from "@/lib/runtime/runtime";
import { useStore } from "@/lib/store/useStore";
import type { AnimationName } from "@/lib/types";
import PanelShell from "./PanelShell";

interface DeckButton {
  label: string;
  icon: string;
  run: () => void;
}

export default function StreamDeck({ onClose }: { onClose: () => void }) {
  const toggleOverlays = useStore((s) => s.toggleOverlays);
  const cycleBackground = useStore((s) => s.cycleBackground);

  const act = (a: AnimationName) => () => runtime.doAction(a);

  const buttons: DeckButton[] = [
    { label: "Wave", icon: "👋", run: act("wave") },
    { label: "Dance", icon: "💃", run: act("dance") },
    { label: "Laugh", icon: "😄", run: act("laugh") },
    { label: "Goth Mode", icon: "🖤", run: act("goth_stance") },
    { label: "Tender Moment", icon: "💗", run: act("heart_hands") },
    { label: "Play Music", icon: "🎵", run: act("play_music") },
    { label: "Greet", icon: "🙇", run: act("bow") },
    { label: "Surprise", icon: "❗", run: act("surprise") },
    { label: "Stop Dance", icon: "⏹", run: () => runtime.stopDance() },
    { label: "Toggle Overlays", icon: "👁", run: toggleOverlays },
    { label: "Cycle BG", icon: "🖼", run: cycleBackground },
  ];

  return (
    <PanelShell title="🎛 Stream Deck" onClose={onClose} className="w-[320px]">
      <div className="grid grid-cols-2 gap-2">
        {buttons.map((b) => (
          <button
            key={b.label}
            onClick={b.run}
            className="flex flex-col items-center gap-1 rounded-xl bg-white/5 px-3 py-3 text-center ring-1 ring-white/10 transition hover:bg-ui-pink/20 hover:ring-ui-pink/40 active:scale-95"
          >
            <span className="text-2xl">{b.icon}</span>
            <span className="text-xs font-medium text-white/85">{b.label}</span>
          </button>
        ))}
      </div>
    </PanelShell>
  );
}
