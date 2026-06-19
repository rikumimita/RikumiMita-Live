"use client";

import { useEffect, useState } from "react";
import { runtime } from "@/lib/runtime/runtime";
import { useStore } from "@/lib/store/useStore";
import { fetchDances, type DanceEntry } from "@/lib/vrm/dances";
import PanelShell from "./PanelShell";

export default function DancePopup({ onClose }: { onClose: () => void }) {
  const current = useStore((s) => s.currentDanceName);
  const dancing = useStore((s) => s.isDancing);
  const paused = useStore((s) => s.dancePaused);
  const [dances, setDances] = useState<DanceEntry[]>([]);

  useEffect(() => {
    void fetchDances().then(setDances);
  }, []);

  return (
    <PanelShell title="💃 Dances" onClose={onClose} className="w-[300px]">
      <div className="mb-2 flex items-center gap-2">
        <button
          onClick={() => runtime.playDance()}
          className="flex-1 rounded-lg bg-ui-pink/20 px-3 py-1.5 text-sm text-ui-pink ring-1 ring-ui-pink/40 hover:bg-ui-pink/30"
        >
          🎲 Random
        </button>
        {dancing && (
          <>
            <button
              onClick={() => runtime.togglePauseDance()}
              className="rounded-lg bg-white/10 px-3 py-1.5 text-sm text-white/80 ring-1 ring-white/15 hover:bg-white/20"
              title={paused ? "Resume" : "Pause"}
            >
              {paused ? "▶" : "⏸"}
            </button>
            <button
              onClick={() => runtime.stopDance()}
              className="rounded-lg bg-white/10 px-3 py-1.5 text-sm text-white/80 ring-1 ring-white/15 hover:bg-white/20"
              title="Stop"
            >
              ⏹
            </button>
          </>
        )}
      </div>

      {dances.length === 0 && (
        <div className="text-xs text-white/45">
          No dances found. Drop a <code className="rounded bg-black/30 px-1">.vmd</code> file in a
          subfolder of <code className="rounded bg-black/30 px-1">assets/vmd/dances/</code> and
          re-run <code className="rounded bg-black/30 px-1">python scripts/scan-assets.py</code>.
        </div>
      )}

      <div className="space-y-1">
        {dances.map((d) => {
          const isCur = current === d.slug;
          return (
            <button
              key={d.slug}
              onClick={() => (isCur ? runtime.stopDance() : runtime.playDance(d.slug))}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm ring-1 transition ${
                isCur
                  ? "bg-ui-pink/25 text-ui-pink ring-ui-pink/50"
                  : "bg-white/5 text-white/85 ring-white/10 hover:bg-white/10"
              }`}
            >
              <span className="truncate">
                {isCur ? "▶ " : ""}
                {d.name}
              </span>
              <span className="ml-2 shrink-0 text-xs text-white/40">{d.audioUrl ? "♪" : "—"}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-2 text-[0.68rem] leading-snug text-white/35">
        Dances auto-populate from <code className="rounded bg-black/30 px-1">assets/vmd/dances/</code>.
        Each subfolder needs a <code className="rounded bg-black/30 px-1">.vmd</code> + optional
        <code className="rounded bg-black/30 px-1">.mp3</code>/<code className="rounded bg-black/30 px-1">.wav</code>.
      </div>
    </PanelShell>
  );
}
