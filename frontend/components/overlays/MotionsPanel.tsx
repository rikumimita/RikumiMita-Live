"use client";

import { useEffect, useState } from "react";
import { runtime } from "@/lib/runtime/runtime";
import { useStore } from "@/lib/store/useStore";
import { fetchMotions, type MotionEntry } from "@/lib/vrm/dances";
import PanelShell from "./PanelShell";

export default function MotionsPanel({ onClose }: { onClose: () => void }) {
  const [motions, setMotions] = useState<MotionEntry[]>([]);

  useEffect(() => {
    void fetchMotions().then(setMotions);
  }, []);

  return (
    <PanelShell title="🎛 Motions" onClose={onClose} className="w-[300px]">
      {motions.length === 0 && (
        <div className="text-xs text-white/45">
          No motions found. Drop <code className="rounded bg-black/30 px-1">.vmd</code> or
          <code className="rounded bg-black/30 px-1">.fbx</code> files directly in
          <code className="rounded bg-black/30 px-1">assets/mmd/motions/</code> and
          re-run <code className="rounded bg-black/30 px-1">python scripts/scan-assets.py</code>.
        </div>
      )}

      <div className="space-y-1">
        {motions.map((m) => (
          <button
            key={m.slug}
            onClick={() => runtime.directTts("", "happy" as never, undefined as never)}
            className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm ring-1 transition bg-white/5 text-white/85 ring-white/10 hover:bg-white/10"
          >
            <span className="truncate">{m.name}</span>
            <span className="ml-2 shrink-0 text-xs text-white/40">{m.type}</span>
          </button>
        ))}
      </div>

      <div className="mt-2 text-[0.68rem] leading-snug text-white/35">
        Motions auto-populate from <code className="rounded bg-black/30 px-1">assets/mmd/motions/</code>.
        File names are converted to display names (capital case, underscores → spaces).
      </div>
    </PanelShell>
  );
}
